# W02 – Destructible Chunk Collision & Persistence Test Scaffold

## 1. Current Collision Mechanisms (evidence from code)

### 1.1 Outdoor terrain – grid-based bilinear lookup
`terrain.ts` stores per-vertex `heights`, `paths`, and `waters` in flat `Float32Array`s.
`heightAt` resolves world position to a grid cell and interpolates with a triangle-split
rule (`if (u + v <= 1)` branch) matching the index buffer winding (`a,d,b / b,d,e`).
The same `grid()` helper backs `pathAt` and `waterAt`. There is no physics body; gameplay
systems call `heightAt` directly.

**Evidence:** `buildTerrain()` returns `{ mesh, heightAt, pathAt, waterAt }`.
`buildFieldTerrain()` mirrors this for zone-local grids with an `ox` world-offset.

### 1.2 Cave shell – distance-field + bilinear sample
`cave.ts` builds a signed distance field via `wallDistanceField` and exposes `wallDist`
(bilinear over the distance grid via `sampleD`) and `roofAt` (floor + vault + fbm lumps).
Collision is implicit: any system can query `wallDist(x,z)` (positive = inside cave,
negative = rock) and `roofAt(x,z)` to clamp vertical position.

**Evidence:** `CaveShell.wallDist`, `CaveShell.roofAt` returned from `buildCaveShell`.

### 1.3 Persistence / save
Neither `terrain.ts` nor `cave.ts` contain any serialisation, delta storage, or chunk
versioning. Terrain is regenerated deterministically from noise seeds and layout constants
each session. No mechanism exists today to persist excavation deltas.

## 2. Definitions the New Terrain Engine Can Consume

These are **type-level contracts only**; the primary terrain lane owns implementation.

| Symbol | Purpose |
|---|---|
| `ChunkCoord { cx, cy, cz }` | PROPOSAL – integer chunk address |
| `ChunkDelta { coord, removed: Uint16Array }` | PROPOSAL – voxel indices removed from a chunk |
| `TerrainQuery.heightAt(x,z)` | Exists today (grid lookup). Must survive chunk swap. |
| `TerrainQuery.wallDist(x,z)` | Exists today (cave distance field). |
| `AnchorFlag` | PROPOSAL – per-voxel bit marking structure-protected cells |

## 3. Test Cases

Legend: **TODAY** = testable against current code; **ENGINE** = requires new destructible terrain.

---

### 3.1 Digging Straight Down

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| D1 | `dig_single_column_removes_voxels` | Remove voxels at (cx,0,cz) from surface to y-4 | `heightAt` at that xz returns original − 4 m (±step) | ENGINE |
| D2 | `dig_below_bedrock_refused` | Attempt removal at y = 0 (bedrock layer) | Removal returns false; voxel count unchanged | ENGINE |
| D3 | `dig_updates_collision_immediately` | Remove one surface voxel, query `heightAt` same frame | Returned height reflects removal without waiting for rebuild | ENGINE |

### 3.2 Seam Crossing

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| S1 | `seam_height_continuous` | Sample `heightAt` at chunk boundary ± 0.01 | Difference < 0.05 m | ENGINE |
| S2 | `cave_wall_dist_across_chunks` | Query `wallDist` across two adjacent cave chunks | Values differ by < step × 0.5 at boundary | ENGINE |
| S3 | `field_terrain_ox_offset_consistent` | Build two `buildFieldTerrain` grids with abutting bounds | `heightAt` at shared edge agrees within 0.01 m | TODAY |

### 3.3 Collision After Excavation

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| C1 | `walk_into_excavated_hole` | Dig 3×3 pit 2 m deep, move entity across edge | Entity y follows new `heightAt`; no floor pop | ENGINE |
| C2 | `roof_collision_after_dig_up` | Remove roof voxels in cave chunk | `roofAt` increases by ≥ 1 voxel height | ENGINE |
| C3 | `bilinear_grid_interp_triangle_split` | Query `heightAt` at (u+v > 1) cell diagonal | Returns `e + (d-e)*(1-u) + (b-e)*(1-v)` path | TODAY |

### 3.4 Reload Persistence

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| P1 | `delta_round_trip` | Serialise `ChunkDelta`, deserialise, apply to fresh chunk | `heightAt` matches pre-save value at every sampled point | ENGINE |
| P2 | `empty_delta_no_op` | Apply zero-length delta | Chunk identical to freshly generated; byte-equal | ENGINE |
| P3 | `deterministic_regen_without_delta` | Generate terrain twice with same seed | `heights` arrays are identical (`Float32Array.every`) | TODAY |

### 3.5 Protected-Anchor Refusal

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| A1 | `anchor_blocks_removal` | Flag voxel with `AnchorFlag`, attempt dig | Dig returns false; voxel persists | ENGINE |
| A2 | `anchor_cleared_allows_removal` | Set then clear `AnchorFlag`, dig | Dig succeeds; `heightAt` updated | ENGINE |
| A3 | `plot_region_protected` | Query `pointInPlot` for homestead area, attempt dig inside | Dig refused while plot active | ENGINE |

### 3.6 Mobile / Desktop Perf Measurement

| # | Name | Setup | Assertion | Needs |
|---|---|---|---|---|
| M1 | `heightAt_lookup_under_budget` | Call `heightAt` 10 000× random positions, measure wall time | < 2 ms total (desktop), < 6 ms (mobile proxy: 4× slower) | TODAY |
| M2 | `chunk_rebuild_under_budget` | Excavate one chunk, time full geometry rebuild | < 8 ms (desktop), < 24 ms (mobile proxy) | ENGINE |
| M3 | `cave_shell_build_under_budget` | `buildCaveShell` with 80×80 grid, time call | < 30 ms (desktop) | TODAY |
| M4 | `delta_serialise_size` | Dig 200 voxels, serialise delta | Payload < 2 KB | ENGINE |

## 4. Implementation Notes

- **TODAY** tests can run as unit tests against `buildTerrain`, `buildFieldTerrain`, and
  `buildCaveShell` by importing them directly; they need no renderer.
- **ENGINE** tests should be written now as skipped/placeholder stubs so the primary
  terrain lane can unskip them as chunk systems land.
- Perf tests (M-series) should use `performance.now()` and assert hard budgets; CI can
  run them on a baseline machine and flag regressions.
- All seed-dependent tests must pin `spec.seed` / noise offsets to avoid flaky results.
