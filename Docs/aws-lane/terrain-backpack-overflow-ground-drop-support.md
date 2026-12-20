# Backpack Overflow Ground-Drop Support for Excavation Loot

## Purpose

When a player mines a seam or breaks a vein wall and the resulting loot exceeds
remaining backpack capacity, the overflow items must drop on the ground as
pick-uppable entities rather than silently discarding items or blocking the
mining action. This document specifies behaviour, pickup prompts, despawn rules,
co-op fairness, save safety, and acceptance checks — all grounded in the
existing mining data in `web/src/game/data/mining.ts`.

---

## 1. Loot Sources and Yield Sizes

### 1a. Seam mining

`seamDrops()` returns one or two stacks per strike:

- **Ore stack** — `ORES[ore].yield` units of `ORES[ore].item` (1–3 items).
- **Bonus stone** — every non-`"stone"` ore also yields `["mat_stone", 1]`.

The maximum single-strike output is therefore **4 items** (yield 3 + 1 stone).

### 1b. Vein walls

Each entry in `VEINS` carries a `loot` array of `[string, number]` pairs.
Totals range from 8 items (`v_over_quarry`: 5 + 3 + 30 coins) up to 307
(`v_waste_ossuary`). Coins are stackable but material and consumable slots may
overflow easily.

---

## 2. Overflow Detection

After the final hit on a seam (tracked via `SeamState.left` reaching zero) or
after a vein wall is broken, the caller should attempt to insert each
`[item, count]` pair into the backpack.

**PROPOSAL** — For every pair returned by `seamDrops()` or listed in
`Vein.loot`, perform an insertion attempt. Any remainder that cannot fit becomes
an overflow entry: `{ item: string; count: number }`.

---

## 3. Ground-Drop Entity Spawning

**PROPOSAL** — Spawn a ground-drop entity at the seam or vein world position
(`Seam.x / Seam.z` or `Vein.x / Vein.z`) for each overflow entry.

- Position the drop slightly toward the player so it does not clip into the
  wall. For seams with `Seam.face === true` the offset should be along the
  face normal; for floor seams, offset upward on the Y axis.
- Mine seams use `mineCenter()` / `mineWidth()` for X placement; drops inside
  the mine must stay within the walkable corridor.
- Each ground-drop entity stores `item`, `count`, `zoneId`, and a spawn
  timestamp.

---

## 4. Pickup Prompt

**PROPOSAL** — When the player is within `SEAM_REACH` (3 m, defined in
`mining.ts`) of a ground-drop entity, display an interaction prompt showing the
item name and quantity. Accepting the prompt attempts backpack insertion; if the
backpack is still full the drop remains on the ground and the prompt updates to
indicate insufficient space.

---

## 5. Despawn Rules

**PROPOSAL** — Ground-drop entities despawn after a timer equal to
`SEAM_RESPAWN_SECONDS` (150 s). This reuses the existing respawn constant so
that by the time the seam reappears, uncollected loot is gone and the area is
clean.

- A visual fade or pulsing effect should begin at 75 % of the timer (≈ 112 s).
- Despawn must be authoritative (server-side in networked sessions, local clock
  in single-player).

---

## 6. Co-op Ownership Fairness

`VEINS` are documented as single-player (`"Single-player worlds only"` per the
module comment), but seams are not restricted.

**PROPOSAL** — In co-op sessions:

- The player who dealt the final hit (reducing `SeamState.left` to zero) is the
  **owner** of the resulting ground-drops for a grace window of 30 s.
- During the grace window only the owner may pick up the drops.
- After the grace window, drops become available to any player.
- `Vein` loot is always owner-locked to the breaker because veins are
  one-time finds tracked per codex (`broken()` helper).

---

## 7. Save Safety

### 7a. Persistence across save/load

**PROPOSAL** — Active ground-drops are serialised into the same save structure
that holds `SeamState` records. Each entry stores item, count, position, zone,
owner id, and remaining despawn time. On load, entities are re-spawned with
their residual timers.

### 7b. Crash / disconnect

- If the client crashes before picking up overflow, the next load restores
  drops from the save file.
- Drops that were never persisted (between auto-saves) are lost; this is
  acceptable because seam ore is renewable (`SEAM_RESPAWN_SECONDS`).

### 7c. Vein safety

Because `VEINS` loot is non-renewable (guarded by `broken()`), the vein should
**not** be marked as broken until every loot pair is either in the backpack or
persisted as a ground-drop. This prevents item loss on crash.

---

## 8. Acceptance Checks

| # | Check | Pass criteria |
|---|-------|---------------|
| 1 | Mine a seam with a full backpack | Overflow items appear on the ground at the seam position |
| 2 | Pick up a ground-drop | Items move to backpack; entity removed |
| 3 | Attempt pickup with full backpack | Prompt shows "no space"; drop remains |
| 4 | Wait 150 s without pickup | Drop despawns; fade begins around 112 s |
| 5 | Break a vein with limited space | All `Vein.loot` pairs either in backpack or on ground |
| 6 | Save and reload with active drops | Drops restored with correct residual timers |
| 7 | Vein crash safety | Vein not in `broken()` list until loot fully persisted |
| 8 | Co-op grace window | Only the mining player can pick up drops for 30 s |
| 9 | `seamDamage()` returns 0 (pick too weak) | No loot generated, no overflow possible — no drop spawned |
| 10 | Mine seam inside Lanternvein (`zone === "mine"`) | Drop X stays within `mineCenter(z) ± mineWidth(z)` corridor |

---

## 9. Out of Scope

- Backpack UI / slot layout changes (primary-lane owned).
- New item ids, zone ids, or coordinate additions.
- Terrain mesh deformation on seam depletion.
- Networking transport layer.

---

*This document is transfer-ready for the primary lane. All proposals are marked
PROPOSAL and must be approved before implementation.*
