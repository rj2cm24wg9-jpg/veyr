# Terrain Build / Render Cost — Static Investigation

> **Audience:** primary terrain-engine lane.
> **Source files:** `web/src/game/engine/terrain.ts`, `web/src/game/engine/ground.ts` (read-only references).
> All symbol names, constants and line-level citations refer to those two files only.

---

## 1. Geometry Size Estimates

### `buildTerrain` (terrain.ts)

| Item | Derivation | Estimate |
|---|---|---|
| Grid resolution | `STEP = 2`; grid is `nx × nz` where `nx = ceil((BOUNDS.maxX - BOUNDS.minX) / STEP) + 1` | Depends on `BOUNDS`; for a 400 × 400 world region ≈ 201 × 201 = **~40 k vertices** |
| Index count | `(nx-1)*(nz-1)*6` | ~240 k indices for the same region |
| Vertex attributes | `position` (3f), `color` (3f), `uv` (2f), `splat` (3f) = **11 floats / vert** | ~1.7 MB vertex buffer at 40 k verts |
| Typed-array intermediates | `heights`, `paths`, `waters` (Float32×nx×nz each), `samples[]` (object per vertex) | `samples` array is the largest transient allocation — one JS object per vertex with 7 numeric fields |

### `buildFieldTerrain` (terrain.ts)

Same structure, same attribute set. Step is configurable (`o.step ?? STEP`). Each outdoor zone that calls this creates an independent mesh with its own buffers.

### Key observation — single mesh, no chunking

Both builders emit **one `THREE.Mesh`** covering the entire zone. There is no spatial subdivision, no LOD, and no frustum-culled chunks. The GPU draws every triangle every frame regardless of camera.

---

## 2. Build-Time vs Per-Frame Work

### Build-time only (called once per zone load)

| Work | Location |
|---|---|
| `sample()` called per grid vertex (noise, polyline distances, clearings loop, plot test) | `terrain.ts → sample()` |
| Slope computation + colour blending (two nested loops over `nx × nz`) | `buildTerrain`, colour loop |
| `splatOf()` per vertex — trig-free but branches on colour channels and slope | `ground.ts → splatOf()` |
| `geo.computeVertexNormals()` — iterates every triangle | THREE.js internals |
| `groundLayer()` / `groundHeights()` — procedural texture generation (`GROUND_SIZE²` = 256² per layer, three layers: turf, soil, rock) | `ground.ts → groundLayer()` |
| Texture gen includes inner loops for tufts (`~n²/150` tufts, each with blade strokes) and stones (`~n²/420`) | `ground.ts → groundHeights()` |

**`groundLayer` textures are cached** in the module-level `layers` Map (`ground.ts → layerTex()`), so they are built once across all zones. `userData.owner = "shared"` prevents zone-dispose from freeing them.

### Per-frame (every draw call)

| Work | Location |
|---|---|
| Vertex shader: passes `splat` and world-pos to fragment | `groundy()` patched vertex shader |
| Fragment shader: **3 texture reads** (turf, soil, rock) at close range; **6 texture reads** on non-`lowTier` devices (second wider-scale read per layer gated by `far` flag and `smoothstep(14, 60, gDist)`) | `groundy()` patched fragment shader |
| Height-blend (`gw = gw * gw; gw /= …`) + colour modulate + warm-cool drift | same fragment patch |
| Normal perturbation from `grN` in `normal_fragment_maps` replacement | same fragment patch |
| `heightAt` / `pathAt` / `waterAt` — bilinear grid lookups, called by gameplay systems each frame per entity | `buildTerrain` return object, `grid()` closure |

**Shader cost signal:** six dependent texture fetches on medium/high is the most expensive per-fragment operation. The `smoothstep` distance fade means full cost is paid for every fragment closer than 60 units — typically the majority of screen pixels on ground.

---

## 3. Splat / Ground Shader Cost Signals

- `splatOf()` (`ground.ts`) runs at build time only; no per-frame cost.
- The `groundy()` material wrapper (`ground.ts`) patches `onBeforeCompile`. The custom `customProgramCacheKey` (`ground${far ? 2 : 1}`) means **two shader variants** can exist (low-tier vs normal). Changing the patch invalidates the program cache for every terrain material.
- `uGrBump` uniform scales normal perturbation; setting it to 0 would eliminate the `normal_fragment_maps` replacement cost but not the texture reads.
- Anisotropic filtering is set to 4 on all three layer textures (`ground.ts → layerTex()`). On mobile GPUs this multiplies texture bandwidth.

---

## 4. Risks for Destructible Chunks

If the terrain is split into chunks for per-tile destruction / excavation:

| Risk | Detail |
|---|---|
| **Draw-call explosion** | Currently 1 draw call per zone. Splitting a 200×200 grid into e.g. 16×16-vertex chunks → ~150+ meshes. Each shares the same `groundy` material (same program), but each is a separate `THREE.Mesh` and a separate WebGL draw. Mobile budgets are typically 100–300 draws total. |
| **Seam normals** | `computeVertexNormals()` averages face normals per vertex. Chunk-edge vertices will not share faces with the neighbouring chunk, producing visible lighting seams. Requires manual normal stitching or shared edge vertices. |
| **`heightAt` / `pathAt` / `waterAt` lookup breakage** | The `grid()` closure captures a single flat `Float32Array`. Chunking must either keep the monolithic arrays for lookups (memory duplication) or replace `grid()` with a chunk-aware lookup that finds the right chunk. |
| **Splat attribute continuity** | `splatOf()` uses slope derived from neighbour heights. Chunk-edge vertices need access to the adjacent chunk's heights at build time, or slope must be computed on the full grid before chunking. |
| **Texture layer sharing** | Safe — `layerTex()` is already a shared singleton. No per-chunk cost. |
| **Rebuild cost on excavation** | Rebuilding one 16×16 chunk ≈ 256 verts: `sample()` + colour + splat + `computeVertexNormals()` + buffer upload. Estimate: sub-millisecond on desktop, 1–3 ms on low-end mobile (label: **estimate**). Doing this for many chunks in one frame (e.g. explosion radius) could spike. |
| **Index buffer re-upload** | If a chunk's triangles are removed (hole in terrain), the index buffer must be rebuilt and re-uploaded. `geo.setIndex()` triggers a full buffer upload in THREE.js unless `BufferAttribute.needsUpdate` is used on a pre-allocated buffer. |

---

## 5. Measurement Plan

### What to time

| Label | What | How |
|---|---|---|
| **T-build** | `buildTerrain()` wall time | `performance.now()` before/after the call |
| **T-field** | `buildFieldTerrain()` wall time (per zone) | Same |
| **T-tex** | `groundLayer()` × 3 (first call only, cached after) | Wrap `layerTex()` first-creation path |
| **T-sample** | Cumulative time inside `sample()` during build | Accumulator around the inner loop |
| **T-normals** | `computeVertexNormals()` | Wrap call |
| **F-terrain** | Per-frame GPU time for terrain draw | `EXT_disjoint_timer_query_webgl2` or renderer.info.render before/after |
| **F-lookup** | Per-frame cost of `heightAt` calls (count × avg) | Sample 1000 calls with `performance.now()` |
| **M-verts** | `renderer.info.memory.geometries`, vertex count | Log after build |
| **M-draws** | `renderer.info.render.calls` delta for terrain pass | Log per frame |

### Devices

| Tier | Representative | Key constraint |
|---|---|---|
| Desktop | Any discrete GPU, Chrome | Baseline; GPU time should be < 2 ms for terrain (estimate) |
| Mid mobile | Android phone, Adreno 6xx / Mali-G77 | Texture bandwidth, draw-call budget |
| Low mobile | `lowTier() === true` device | Only 3 texture reads (no far blend); measure whether this path is actually faster or still bound |

### Before / After Excavation

1. **Before (current):** Measure T-build, F-terrain, M-draws on each device tier.
2. **After (chunked prototype):** Same metrics, plus:
   - M-draws (expect increase proportional to visible chunk count).
   - T-rebuild-chunk: time to rebuild one chunk after excavation.
   - F-terrain delta: GPU cost change from extra draws.
   - Visual check for seam normals at chunk edges.

All numbers should be collected as distributions (p50 / p95) over ≥ 60 frames for per-frame metrics and ≥ 5 zone loads for build metrics.

---

*End of investigation. No game code was modified.*
