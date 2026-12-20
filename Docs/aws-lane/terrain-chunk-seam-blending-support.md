# Terrain Chunk Seam Blending Support

Transfer-ready reference for the primary (terrain-engine) lane.
All citations refer to `web/src/game/world/mining.ts` unless noted otherwise.

---

## 1. Current Architecture Snapshot

| Aspect | Detail (from source) |
|---|---|
| Geometry origin | `rockGeo()` imported from `engine/kit` — two seed variants per zone (seed `963` for face deposits, `337` for loose rocks) |
| Instancing | `THREE.InstancedMesh` with `DynamicDrawUsage` on both `instanceMatrix` and the custom `aCrack` attribute |
| Per-instance damage | `aCrack` (`InstancedBufferAttribute`, float) drives crack-line intensity in a custom `onBeforeCompile` shader |
| Zone offset | Position uses `ZONES[zone].ox + s.x` — each seam is placed relative to a zone origin |
| Collision | `col?.circle(x, z, radius, predicate)` registers a circular collider whose active state depends on `shown > 0` |
| Destruction visual | `showDamage(left)` rescales the instance (near-flat when `left === 0`) and writes `1 - left / data.hits` into `aCrack` |

---

## 2. Identified Seam & Boundary Issues

### 2.1 Visual seams between instanced chunks

- Each zone builds its own `InstancedMesh` pair (`"mining-rocks"` / `"mining-rock-faces"`). Where two zones share a border, there is no shared edge geometry; deposits near `ZONES[zone].ox` boundaries can visually pop or gap.
- The `ground(x, z)` callback is zone-local; height discontinuities at chunk edges will lift or sink instances.

### 2.2 Texture / normal blending at dig boundaries

- The fragment shader computes `ore`, `fissure`, and `crack` procedurally from object-space `vRock` and the per-instance `vCrack` varying. When a seam is destroyed (`left === 0`) the instance is squashed (`scale.y → 0.32`, `scale.x *= 0.54`) but the surrounding terrain receives no blend mask — the transition from intact rock to flat rubble is abrupt.
- `diffuseColor.rgb` mixes `base` and a near-black crack colour; there is no terrain-colour sample to feather into.

### 2.3 Collision boundary mismatch

- `col?.circle()` uses a fixed radius (`1.35` for face, `1.0` for loose) regardless of the dynamic scale written by `showDamage`. After destruction the visual footprint shrinks but the collider predicate only checks `shown > 0`, so the mismatch is benign post-destruction — but during partial damage the visual grows no smaller while the collider stays constant.

### 2.4 LOD transitions

- `InstancedMesh` has no built-in LOD; all seams in a zone render at full detail. `computeBoundingSphere()` is called once after setup, but no frustum or distance culling beyond Three.js defaults is applied.

---

## 3. PROPOSAL — Chunk Border Height Stitching

> **PROPOSAL** — Expose a `ground(x, z)` implementation that samples *both* neighbouring zone heightmaps within a configurable border band (e.g. the width already implied by the largest collider radius `1.35`). The `seamNodes` function already receives `ground` as a parameter; the primary lane can supply a stitched variant without changing `mining.ts`.

---

## 4. PROPOSAL — Terrain Blend Mask at Dig Sites

> **PROPOSAL** — After `showDamage(0)` flattens an instance, write a blend-mask entry (position `x, z`, radius matching the collider) into a shared `DataTexture` or uniform array that the terrain shader can read. This lets the terrain fade its own surface colour/normal into the rubble colour (`vec3(0.22, 0.19, 0.18)` — the `base` value in the fragment shader) over the dig footprint.

---

## 5. PROPOSAL — Crack Shader Border Fade

> **PROPOSAL** — Add a `vEdgeDist` varying driven by a new per-instance attribute encoding distance-to-chunk-edge. In the fragment shader, attenuate `crack` and `ore` stripe intensity as `vEdgeDist → 0` so that deposits near zone borders do not exhibit hard procedural-pattern discontinuities against the neighbouring zone's instances.

---

## 6. PROPOSAL — LOD Ring for Instanced Seams

> **PROPOSAL** — Wrap each zone's `InstancedMesh` pair in a `THREE.LOD` node. Provide a simplified geometry (lower-seed `rockGeo` or billboard impostor) for a second distance ring. `computeBoundingSphere()` (already called) supplies the switch-distance reference. The `aCrack` attribute can be omitted at the far level since cracks are not visible.

---

## 7. PROPOSAL — Dynamic Collider Radius

> **PROPOSAL** — Scale the `col?.circle` radius proportionally when `showDamage` changes `transform.scale`. Currently the radius is constant (`1.35` / `1.0`); passing a mutable radius reference (or re-registering) would keep collision aligned with the visual during partial-damage states.

---

## 8. Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| 1 | **Height continuity** | Seam instances within 2 units of a zone border sit flush with both zones' terrain; vertical gap < 0.02 world units. |
| 2 | **Blend mask coverage** | After destruction, terrain colour within the collider radius transitions to rubble tint over ≥ 3 texels; no hard circle edge visible. |
| 3 | **Crack pattern continuity** | `ore` stripe and `fissure` lines on border-adjacent deposits show no visible discontinuity when viewed from the neighbouring zone. |
| 4 | **LOD pop** | Switching between LOD rings produces no frame with > 1 px silhouette shift at the chosen switch distance. |
| 5 | **Collider-visual agreement** | At every `showDamage` state, the walkable exclusion zone matches the visible rock footprint within 0.15 units. |
| 6 | **Performance** | Adding LOD and blend-mask writes does not increase per-frame GPU time by more than 0.3 ms on the target hardware profile. |
| 7 | **Regression — aCrack** | Existing crack animation (`damage.setX(i, …); damage.needsUpdate = true`) still renders identically on non-border seams. |
| 8 | **Regression — instanceColor** | `mesh.setColorAt(i, …)` ore tints unchanged; `vOre` mixing in fragment shader unaffected. |

---

## 9. Open Questions for Primary Lane

1. Is `ground(x, z)` already aware of adjacent zone heightmaps, or is a stitching wrapper needed?
2. Should the blend-mask texture be per-zone or global (affects VRAM budget)?
3. Preferred LOD switch distance — camera-to-boundingSphere or per-instance?
4. Any existing `Colliders` API for radius mutation, or must we extend the interface?

---

*Document grounded in `web/src/game/world/mining.ts`. All proposals marked PROPOSAL. No game-code edits included.*
