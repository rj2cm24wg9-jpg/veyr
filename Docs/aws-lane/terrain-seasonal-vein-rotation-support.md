# Seasonal Vein Rotation — Supporting Spec

> **PROPOSAL** — Not approved for implementation. Pending review by Charlie.

---

## Purpose

Define how exposed and hidden ore veins in Veyrmarch refresh or rotate when
in-game seasons and weather events change, without breaking world persistence,
save integrity, or player-protected anchors. This document supports Devin's
ongoing terrain/mining work and aligns with the master storyline progression.

---

## Terminology

| Term | Meaning |
|---|---|
| **Vein** | A mineable ore deposit placed in the world. Each vein has a unique `vein_id` (UUID). |
| **Anchor** | A player-placed marker that protects a vein from rotation or despawn. |
| **Rotation Slot** | A pre-authored world position where a vein *may* appear depending on season. |
| **Season** | One of four in-game seasons: Ashfall, Gloom, Thaw, Wither. Each lasts 48 real-time minutes by default. |
| **Weather Event** | A transient overlay (storm, fog, quake) that can temporarily reveal or hide bonus veins. |

---

## Design Rules

### 1. Vein Identity and Persistence

- Every vein instance receives a globally unique `vein_id` at creation time.
- **Never reuse a `vein_id`**, even if a new vein spawns in the same rotation slot.
- When a vein is removed by rotation, its `vein_id` is retired permanently.
- Partially-mined state is stored per `vein_id`. If the vein reappears in a
  future season, it retains its remaining yield (see Rule 5).

### 2. Rotation Slots and Season Map

Each region defines a pool of rotation slots. A slot is either **active**
(vein visible and mineable) or **dormant** (empty ground) for a given season.

| Season | Slot Activation Rate | Bias |
|---|---|---|
| Ashfall | 40 % of region slots |Ite,ite-adjacent ores favoured |
| Gloom | 55 % of region slots | Shadow-attuned ores favoured |
| Thaw | 70 % of region slots | Broadest variety; common ores peak |
| Wither | 30 % of region slots | Rare ores only; lowest total count |

Activation is deterministic per region seed + season index so the same world
seed always produces the same layout for a given season number.

### 3. Weather-Triggered Bonus Veins

- A qualifying weather event may reveal up to **3 bonus veins** per region.
- Bonus veins use temporary rotation slots that exist only for the event
  duration (default: 6 real-time minutes).
- Bonus veins receive their own unique `vein_id` and are retired on despawn.
- Bonus veins **cannot** be anchored.

### 4. Protected Anchors

- A player may anchor up to **5 veins** per region at any time.
- An anchored vein is **exempt from seasonal rotation**: it remains active
  regardless of season and does not count against the activation rate.
- Anchoring costs a consumable item (design TBD — see Open Decisions).
- Destroying an anchor returns the vein to the rotation pool at the next
  season transition. The vein keeps its `vein_id` and remaining yield.

### 5. Yield Carry-Over

- When a vein rotates from active → dormant, its mined percentage is saved.
- When the same rotation slot reactivates in a later season, the system
  creates a **new `vein_id`** with a fresh full yield — the old partial vein
  is gone. Exception: if the old `vein_id` was anchored, it persists as-is.
- This prevents exploits where players partially mine, wait, and get a reset.

### 6. Save / Load Contract

- The save file stores: `vein_id`, slot coordinates, region, ore type,
  remaining yield, anchor flag, season of creation, and retired flag.
- On load, the engine reconciles saved veins against the expected rotation
  state for the current season. Conflicts resolve in favour of the save data.
- **No filler items or placeholder veins** are ever written to the save file.

### 7. Boss Progression Gate (if applicable)

Certain rare ore types are gated behind boss defeats in the strict 15-boss
order. The rotation system must respect these gates:

| Boss # | Gate Unlocked |
|---|---|
| 1–3 | Tier-1 ores (iron, copper,ite shard) |
| 4–7 | Tier-2 ores (shadow ore, deep iron) |
| 8–11 | Tier-3 ores (void crystal, wither bone ore) |
| 12–14 | Tier-4 ores (sovereign alloy precursor) |
| 15 — Stevie (final, hardest) | Tier-5 legendary ore; post-game veins |

A rotation slot whose ore type exceeds the player's current gate simply
remains dormant until the gate is met. It does **not** substitute a lower ore.

---

## Transition Sequence (Season Change)

1. Freeze player mining input.
2. Snapshot all active non-anchored veins; write retired entries to save.
3. Evaluate new season's activation map from region seed.
4. Spawn new veins with fresh `vein_id` values for each newly active slot.
5. Restore anchored veins in-place (no change).
6. Resume player input. Total target: ≤ 1 frame of visible hitch.

---

## Acceptance Criteria

- [ ] No `vein_id` is ever reused across the lifetime of a save file.
- [ ] Anchored veins survive season transitions with yield intact.
- [ ] Bonus weather veins despawn cleanly and cannot be anchored.
- [ ] Deterministic rotation: same seed + season index = same vein layout.
- [ ] Save files contain zero filler/placeholder entries.
- [ ] Boss-gated ores never appear before their gate boss is defeated.
- [ ] Stevie (Boss 15) is always final and hardest; Tier-5 ore locked behind it.
- [ ] Season transition completes within one frame on target hardware.
- [ ] Partially-mined non-anchored veins do not carry yield to new veins.

---

## Open Decisions for Charlie

1. **Anchor consumable design** — What item should anchoring cost? Craftable
   or loot-only?
2. **Anchor cap scaling** — Should the 5-per-region limit increase post-Stevie?
3. **Wither season scarcity** — Is 30 % activation too punishing, or is the
   scarcity intentional for difficulty pacing?
4. **Weather event frequency** — How often should bonus-vein weather trigger?
   Current placeholder: 15 % chance per season per region.
5. **Visual telegraph** — Should dormant slots show subtle ground cracks so
   players can anticipate next-season veins, or stay fully hidden?
6. **Multiplayer anchor conflicts** — If co-op is added later, who owns an
   anchor when both players are in the same region?
