# Boss Arena Excavation Support

Support document for the primary terrain lane.
Covers rules for mining/digging interactions in and around boss arenas,
floor protection, cheese prevention, post-fight reset, and acceptance checks.

Source: `web/src/game/data/mining.ts`

---

## 1. Relevant Mining Primitives

The excavation system already defines several concepts that intersect with boss arenas:

| Symbol / Constant | Location | Relevance |
|---|---|---|
| `ORES` | `mining.ts` | Each ore has a `tier`; tier gates what a pick can break. |
| `seamDamage(ore, pickTier)` | `mining.ts` | Returns `0` when `pickTier < ORES[ore].tier` — the wall is immune. |
| `VEINS` (type `Vein`) | `mining.ts` | One-time breakable walls gated by `tier` and a named pick (`needs`). |
| `veinRefusal(v, pickTier)` | `mining.ts` | Returns a refusal string when the pick cannot break the wall, `null` when it can. |
| `broken(mg, id)` | `mining.ts` | Checks the player's codex array for a broken wall id. |
| `SEAM_REACH` | `mining.ts` | `3` — interaction radius for seams. |
| `SEAM_RESPAWN_SECONDS` | `mining.ts` | `150` — respawn timer for depleted seams. |
| `SeamState` | `mining.ts` | Tracks `left` (remaining hits) and `resetAt` (respawn epoch). |

---

## 2. Protected Arena Floors

**Rule:** The terrain inside a boss arena boundary must be immune to all
excavation — seam mining, vein breaking, and any future dig mechanic.

### Grounding

- `seamDamage` already returns `0` when the pick tier is below the ore tier.
  **PROPOSAL:** Introduce an *arena-floor* check that forces `seamDamage` to
  return `0` regardless of pick tier when the target position falls inside an
  arena boundary. The same guard should cause `veinRefusal` to return a
  dedicated refusal string (e.g. *"The ground here is warded; your pick finds
  no purchase."*) for any `Vein` whose coordinates lie within an arena.

- `SEAM_REACH` (`3`) defines how close a player must be to interact.
  **PROPOSAL:** No seam or vein whose centre is within `SEAM_REACH` of an
  arena boundary edge should be placed by content authors. The primary lane
  should enforce this as a build-time validation on `SEAMS` and `VEINS`.

---

## 3. Escape / Cheese Prevention

Players must not tunnel out of a boss encounter or create terrain cover that
trivialises the fight.

### 3a. Seam Interaction Lock

- `SeamState.left` tracks remaining hits on a seam.
  **PROPOSAL:** While a boss encounter is active, all `SeamState` mutation
  (hit decrement, loot grant) must be suspended for seams within or adjacent
  to the arena. The check mirrors the tier-gate pattern: just as
  `seamDamage` returns `0` for an under-tiered pick, it should return `0`
  for any seam inside an active arena regardless of tier.

### 3b. Vein Interaction Lock

- `broken(mg, id)` records permanently opened walls.
  **PROPOSAL:** `veinRefusal` should return a non-null string for any vein
  inside an active arena, even if the player's pick tier meets `v.tier`.
  The wall must not transition to `broken` state during a fight.

### 3c. Boundary Digging

- Arenas that share a wall with the Lanternvein Mine tunnel (shaped by
  `mineCenter(z)` / `mineWidth(z)` in `mining.ts`) are especially exposed.
  **PROPOSAL:** For mine-adjacent arenas, clamp the excavation boundary to
  exclude any block whose position satisfies
  `|x - mineCenter(z)| < mineWidth(z)` AND falls inside the arena footprint.

---

## 4. Arena Reset After Fights

Once a boss encounter ends (victory or wipe), terrain must return to its
pre-fight state.

### 4a. Seam Respawn

- `SEAM_RESPAWN_SECONDS` (`150`) governs normal respawn.
  **PROPOSAL:** On arena reset, force-reset every `SeamState` for seams
  inside the arena: set `left` back to `ORES[ore].hits` and clear
  `resetAt`. This is independent of the `150`-second timer and happens
  immediately.

### 4b. Vein Integrity

- `broken(mg, id)` is a permanent codex entry.
  **PROPOSAL:** Veins inside arenas should NOT be added to the `mg` codex
  array until the encounter is flagged as *completed-victory*. If the player
  wipes, the vein reverts to unbroken so the arena geometry is intact for
  the next attempt.

### 4c. Terrain Geometry

- **PROPOSAL:** Any terrain deformation caused by future dig mechanics
  inside the arena must be journaled on encounter start and reverted on
  encounter end, restoring the floor to its protected baseline.

---

## 5. Acceptance Checks

The following checks confirm correct behaviour. Each references existing
symbols so the primary lane can wire them into the test harness.

| # | Check | Pass condition |
|---|---|---|
| A1 | Call `seamDamage(ore, pickTier)` for a seam inside an arena with a pick that normally succeeds. | Returns `0` while arena is protected. |
| A2 | Call `veinRefusal(v, pickTier)` for an arena vein with adequate pick. | Returns non-null refusal string while encounter is active. |
| A3 | Deplete a seam inside an arena before the fight, start encounter, verify `SeamState` after reset. | `left === ORES[ore].hits`, `resetAt` cleared. |
| A4 | Break a vein during a fight that ends in a wipe. | `broken(mg, id)` returns `false`; vein geometry restored. |
| A5 | Break a vein during a fight that ends in victory. | `broken(mg, id)` returns `true`; loot granted per `Vein.loot`. |
| A6 | Validate all entries in `SEAMS` and `VEINS` against arena boundaries. | No seam/vein centre within `SEAM_REACH` of any arena edge. |
| A7 | Mine-adjacent arena: attempt excavation at `mineCenter(z) ± mineWidth(z)` inside arena. | Excavation blocked; `seamDamage` returns `0`. |

---

## 6. Summary for Primary Lane

- All proposals are marked **PROPOSAL** and require terrain-engine implementation.
- No new coordinates, ids, or APIs are invented; every rule references
  existing symbols in `web/src/game/data/mining.ts`.
- The tier-gating pattern (`seamDamage → 0`, `veinRefusal → string`) is the
  recommended extension point for arena protection.
- Permanent state (`broken` / codex `mg` array) must be deferred until
  victory confirmation to keep arena geometry resettable.
