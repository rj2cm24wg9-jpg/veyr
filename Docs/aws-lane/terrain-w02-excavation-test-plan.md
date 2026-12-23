# W02 — Destructible-Chunks Excavation: Acceptance Test Plan

> **Audience:** primary terrain-engine lane.
> **Scope:** proposed excavation prototype only. Current-state references cite read-only source; everything else is marked **PROPOSED**.

---

## 1  Current-State Baseline (grounded in source)

| Claim | Evidence |
|---|---|
| Terrain is a heightfield grid with bilinear lookup | `buildTerrain()` and `buildFieldTerrain()` in `web/src/game/engine/terrain.ts` — `grid()` closure, `heightAt`/`pathAt`/`waterAt` |
| Grid step is 2 m (`const STEP = 2`) | `web/src/game/engine/terrain.ts` — `STEP` constant |
| Mining operates on instanced seam meshes, not on the terrain geometry | `seamNodes()` in `web/src/game/world/mining.ts` — `THREE.InstancedMesh` per zone; damage is a per-instance `aCrack` attribute, not a terrain modification |
| Seam damage is visual only (scale/crack shader); terrain height is unchanged when a seam is mined | `showDamage()` in `web/src/game/world/mining.ts` mutates `transform.scale` and the `aCrack` buffer; no call to any terrain height writer |
| Collision for seams is a simple circle test | `col?.circle(x, z, …)` call inside `seamNodes()` |
| Seam respawn is time-based (`SEAM_RESPAWN_SECONDS = 150`) | `web/src/game/data/mining.ts` |
| Ore tiers range 2–7; pick tier gates damage | `ORES` table and `seamDamage()` in `web/src/game/data/mining.ts` |

**Key gap the prototype must close:** the current system never modifies terrain geometry or collision volumes. Excavation requires both.

---

## 2  Proposed Test Patch

Use a single starter patch for all tests:

- **Zone:** `"over"` (Overworld). Rationale: it already has stone and copper seams (see `SEAMS` array, `seamField("over", "stone", …)` and `seamField("over", "copper", …)` in `web/src/game/data/mining.ts`), so the patch can sit near existing mining content.
- **PROPOSED patch location:** a ≤ 16 × 16 m region near the quarry cluster (seam positions around x 59–78, z 22–34 in `"over"` local coords). Exact coordinates to be chosen by the primary lane; tests reference the patch generically as **ExcPatch**.
- **PROPOSED chunk size:** 1 m³ (half the current `STEP`). Justifies sub-grid resolution without exploding chunk count.

---

## 3  Functional Tests

### 3.1  Smooth Block Excavation — Any Direction

| # | Test | Steps | Pass | Fail |
|---|---|---|---|---|
| F-1 | **Horizontal excavation** | Stand at ExcPatch edge, swing pick toward centre at chest height. | ≥ 1 chunk removed; resulting cavity has smooth (chamfered or marching-cubes-style) inner faces, no T-junctions visible. | Chunks remain; sharp seam artefacts or holes to void. |
| F-2 | **Vertical (straight-down) excavation** | Stand on ExcPatch surface, swing pick at feet. | Floor chunk removed; player drops into cavity or stands on next layer. Camera does not clip through terrain. | No chunk removed; player falls through world. |
| F-3 | **Upward excavation** | Enter a cavity from F-2, swing pick at ceiling. | Ceiling chunk removed; sky/surface visible from below. | Ceiling immutable or graphical corruption. |
| F-4 | **Diagonal excavation** | Swing pick at ~45° into a slope face. | Chunk removed consistent with aim direction; adjacent chunks retain geometry. | Wrong chunk removed or neighbour corruption. |
| F-5 | **Multi-hit gating** | Use a pick whose tier matches `ORES["stone"].tier` (tier 2, 3 hits — `web/src/game/data/mining.ts`). | Chunk requires exactly the configured hit count before removal; partial-damage visual feedback shown each hit. | One-hit removal or no feedback. |
| F-6 | **Tier gating** | Attempt excavation with a pick below the chunk's ore tier. | `seamDamage()` returns 0 → no chunk removed; refusal feedback shown (cf. `veinRefusal()` pattern). | Chunk removed despite insufficient tier. |

### 3.2  Chunk Seams

| # | Test | Steps | Pass | Fail |
|---|---|---|---|---|
| S-1 | **Seam alignment** | Remove two adjacent chunks. | Shared face disappears cleanly; no floating edges or Z-fighting on the new cavity wall. | Visible seam line or flicker between neighbours. |
| S-2 | **Patch boundary** | Remove a chunk at the ExcPatch border adjacent to normal heightfield terrain. | Transition from chunked geometry to `buildTerrain()` / `buildFieldTerrain()` heightfield is seamless (≤ 0.05 m vertical gap). | Visible cliff, gap, or overlap at boundary. |
| S-3 | **Non-excavable boundary** | Swing pick at a chunk outside ExcPatch. | No removal; behaves like current terrain (height from `heightAt()`). | Chunk removed outside designated region. |

### 3.3  Collision

| # | Test | Steps | Pass | Fail |
|---|---|---|---|---|
| C-1 | **Surface collision** | Walk over intact ExcPatch. | `heightAt()` returns correct value; player does not sink. Collision consistent with current `Colliders` circle-test pattern (`col?.circle()` in `web/src/game/world/mining.ts`). | Player sinks or floats. |
| C-2 | **Cavity collision** | Remove chunks to form a pit ≥ 2 m deep; walk to edge. | Player falls into pit; stands on pit floor; cannot walk through pit walls. | Player walks over void or clips through walls. |
| C-3 | **Collision update latency** | Remove a chunk and immediately walk into the space. | Collision volume updated within the same frame or next frame (≤ 1 frame lag). | Old collision persists > 1 frame; player bounces off removed chunk. |

### 3.4  Persistence

| # | Test | Steps | Pass | Fail |
|---|---|---|---|---|
| P-1 | **Save on excavation** | Remove 5 chunks, note positions. Reload page. | All 5 cavities restored; chunk state round-trips through storage (analogous to `SeamState` / codex pattern in `web/src/game/data/mining.ts`). | Any cavity lost or position shifted. |
| P-2 | **Respawn (if applicable)** | If chunks respawn: remove a chunk, wait `SEAM_RESPAWN_SECONDS` (150 s). | Chunk reappears; collision restored. | Chunk stays removed past timer, or respawns with wrong geometry. |
| P-3 | **Storage size** | Excavate every chunk in ExcPatch (16 × 16 × depth). | Serialised state ≤ 4 KB for the patch. | State exceeds budget. |

---

## 4  Performance Budgets

All measurements on **two targets**: desktop (Chrome, discrete GPU) and mobile (Android Chrome, mid-range SoC).

| # | Metric | Desktop Pass | Mobile Pass | How to Measure |
|---|---|---|---|---|
| Perf-1 | **Chunk mesh rebuild time** (single chunk removal) | ≤ 2 ms | ≤ 5 ms | `performance.now()` around rebuild call |
| Perf-2 | **Frame time with full ExcPatch loaded** (no excavation in progress) | ≤ 8 ms (≥ 120 fps) | ≤ 16.6 ms (≥ 60 fps) | DevTools frame timeline, 95th percentile over 10 s |
| Perf-3 | **Frame time during active excavation** (hit + rebuild + collision update) | ≤ 12 ms | ≤ 20 ms | Same; spike frame only |
| Perf-4 | **Draw calls added by ExcPatch** vs current `seamNodes()` instanced-mesh approach | ≤ +2 draw calls | ≤ +2 draw calls | `renderer.info.render.calls` delta |
| Perf-5 | **GPU memory for ExcPatch geometry** | ≤ 2 MB | ≤ 2 MB | `renderer.info.memory.geometries` + buffer byte count |
| Perf-6 | **Collision query time** (`heightAt` inside ExcPatch) | ≤ 0.05 ms per call | ≤ 0.1 ms per call | Micro-benchmark, 1000-call average |
| Perf-7 | **Persistence write time** (full patch serialise) | ≤ 5 ms | ≤ 10 ms | `performance.now()` around serialise |

---

## 5  Out of Scope

- Multiplayer sync of excavation state (current seam system is single-player; see `mining.ts` doc comment: *"Single-player worlds only"*).
- Zones other than `"over"` for the prototype.
- Underground/mine-tunnel excavation (`"mine"` zone uses `mineCenter()` / `mineWidth()` for a procedural tube — separate problem).
- Loot drops from excavated chunks (existing `seamDrops()` covers seam loot; chunk loot is a design question).

---

## 6  Sign-Off Checklist

- [ ] All F-* tests pass on desktop and mobile.
- [ ] All S-* tests pass.
- [ ] All C-* tests pass.
- [ ] All P-* tests pass.
- [ ] All Perf-* budgets met on both targets.
- [ ] No regressions to existing `seamNodes()` rendering or `buildTerrain()` heightfield outside ExcPatch.
