# W05 — Procedural Interconnected Caves & Ore Veins

Support spec for the primary terrain lane. All references are to read-only
source; no game code is modified by this document.

---

## 1 Current State

### 1.1 Cave Field Generation
`web/src/game/world/caveField.ts` provides two pure-math primitives:

| Symbol | Purpose |
|---|---|
| `wallDistanceField(nx, nz, step, inside)` | Two-pass chamfer producing a signed-distance field (positive = interior, negative = outside). Grid size `nx × nz`, cell size `step`. |
| `vault(d, cap)` | Maps wall distance `d` to headroom. At `d ≤ 0` headroom is `1.7 + d * 1.55` (collapses into wall). Interior headroom asymptotes to `cap` via `1.7 + (cap - 1.7) * (1 - exp(-d / max(0.6, cap * 0.32)))`. |

### 1.2 Mine Topology
`web/src/game/data/mining.ts` defines the Lanternvein Mine as a sinusoidal
corridor:

* Centre line: `mineCenter(z) = 3 sin(z·0.089) + 2 sin(z·0.047)`
* Half-width: `mineWidth(z) = 5.2 + 2(0.5 + 0.5 sin(z·0.151))`
* Entrance at `MINE_ENTRANCE = { x: 111, z: 60 }`.

Seams are placed along the corridor walls via the `lode()` helper, which
offsets each seam by `±(mineWidth(z) − 1.65)` from centre.

### 1.3 Ore & Vein Data
* `ORES` — 12 ore types, each with `tier`, `hits`, `item`, `yield`, `color`.
* `SEAMS` — static array of `Seam` records across zones `over`, `kingdom`,
  `hunt`, `mire`, `mine`.
* `VEINS` — 5 hand-placed `Vein` finds gated by pick tier (`veinRefusal`).
* Seam respawn: `SEAM_RESPAWN_SECONDS = 150`; reach: `SEAM_REACH = 3`.

---

## 2 Inputs to Cave Generation

| Input | Source | Notes |
|---|---|---|
| `inside(i, j)` mask | Primary lane (per-zone noise or hand-painted) | Boolean; fed to `wallDistanceField`. |
| `nx`, `nz`, `step` | Primary lane | Grid resolution and world-space cell size. |
| `cap` | Primary lane per-cave | Maximum vault height passed to `vault()`. |
| Zone id (`ZoneId`) | `mining.ts` | Determines which `SEAMS` / `VEINS` belong to the cave. |

**PROPOSAL** — The primary lane should expose a `CaveSpec` record per cave
containing `{ zoneId, nx, nz, step, cap, insideFn }` so downstream systems
(lighting, nav-mesh, vein placement) can query the same field.

---

## 3 Connectivity Guarantees

1. **Single connected component** — every cell with `wallDistanceField > 0`
   must be flood-fill reachable from the cave entrance cell.
2. **Minimum passage width** — no bottleneck where the distance field dips
   below `step * 2` between two interior regions (ensures the player capsule
   fits).
3. **Mine corridor continuity** — for the `mine` zone, `mineWidth(z) > 0` for
   all z between the entrance and the deepest seam (`z ≈ 86`, the ruby lode).
   The sinusoidal centre/width functions already satisfy this analytically.

**PROPOSAL** — After `wallDistanceField` is computed, run a flood-fill
validation pass from the entrance cell. Any disconnected positive-distance
island should be zeroed out (set to wall) before mesh generation.

---

## 4 Vein & Seam Placement Rules

### 4.1 Seams (respawning ore nodes)
* Placed where `wallDistanceField ≈ 0` (wall surface), respecting existing
  coordinates in `SEAMS`.
* `face` flag (`Seam.face`) orients the interaction prompt toward the corridor.
* `seamDamage` returns 0 when `pickTier < ORES[ore].tier`; the seam is visible
  but unbreakable until the player upgrades.
* Tier progression along the mine z-axis is queryable via `mineTierAt(z, span)`.

### 4.2 Veins (one-time breakable walls)
* Each `Vein` is a `Find` with a `tier` gate checked by `veinRefusal`.
* Broken state is tracked per-codex via `broken(mg, id)`.
* Loot tables are static (`Vein.loot`); no procedural drops.

### 4.3 Placement Constraints
| Constraint | Rationale |
|---|---|
| Seam `x,z` must satisfy `wallDistanceField(x,z) ∈ [−step, step]` | Node sits on or just inside the wall surface. |
| No two seams within `SEAM_REACH * 2` metres of each other | Prevents interaction overlap. |
| Vein `x,z` must have `wallDistanceField < 0` (solid rock) | Wall must exist to be broken. |
| Adjacent cell on corridor side must have `wallDistanceField > step` | Ensures the player can stand in front of the vein. |

**PROPOSAL** — Add a `validateSeamPlacement(field, seams, step)` utility in
`caveField.ts` that asserts the above constraints and returns violations. This
keeps validation in the pure-math module and runnable under the test runner.

---

## 5 Acceptance Tests

All tests run without three.js (pure-math module, per `caveField.ts` header).

| # | Test | Assertion |
|---|---|---|
| T1 | `wallDistanceField` on a 32×32 grid with a circular `inside` mask | Positive values form a single connected component; boundary values ∈ `[−step, step]`. |
| T2 | `vault(0, cap)` for caps 3–8 | Returns exactly `1.7` (wall-edge headroom). |
| T3 | `vault(d, cap)` for large `d` | Approaches `cap` monotonically; never exceeds `cap`. |
| T4 | Mine corridor width for `z ∈ [0, 90]` | `mineWidth(z) ≥ 5.2` (minimum half-width from formula). |
| T5 | Every `Seam` in `SEAMS` with `zone === "mine"` | `|seam.x − mineCenter(seam.z)| < mineWidth(seam.z)` (seam is inside corridor). |
| T6 | No two `SEAMS` entries share the same `id` | Unique ids across the full array. |
| T7 | `seamDamage(ore, tier)` for `tier < ORES[ore].tier` | Returns `0`. |
| T8 | `seamDamage(ore, tier)` for `tier ≥ ORES[ore].tier` | Returns `min(2, 1 + tier − oreTier)`. |
| T9 | `veinRefusal(v, pickTier)` with `pickTier ≥ v.tier` | Returns `null`. |
| T10 | `veinRefusal(v, 0)` | Returns string mentioning `v.needs`. |
| T11 | `zoneBand(zone)` for each zone with seams | `lo ≤ hi`; `ores` sorted by ascending tier. |
| T12 | `mineTierAt(z)` at ruby lode depth (~86) | Returns `6` (ruby tier). |
| T13 | **PROPOSAL** `validateSeamPlacement` on test field | All existing `SEAMS` pass; a seam placed in open air fails. |

---

## 6 Open Questions for Primary Lane

1. Will `inside` masks be noise-generated or hand-painted per zone?
2. Should the flood-fill connectivity pass discard islands silently or log
   warnings?
3. Is `CaveSpec` the right integration surface, or does the primary lane prefer
   a callback/event model?

---

*Document generated for W05 support handoff. All coordinates, ids, and symbols
reference `web/src/game/world/caveField.ts` and `web/src/game/data/mining.ts`
exclusively.*
