# Quest Material Turn-In Support

> **PROPOSAL** — This document is a design proposal, not an approved spec.
> It requires review and sign-off from Charlie before any implementation begins.

---

## Purpose

Define how mined-material turn-in quests integrate with Veyrmarch's
storyline chapters. This spec covers quantity curves, repeatable vs one-time
designations, item-ID discipline, and the rule that material turn-ins must
never allow a player to bypass the strict 15-boss progression order.

This document supports Devin's terrain/mining work and aligns with the
master storyline arc.

---

## Design Rules

1. **Boss-gate integrity** — No combination of material turn-ins may unlock,
   weaken, or skip any boss encounter. Boss access is gated solely by
   defeating the previous boss in the fixed 15-boss order (Stevie is always
   boss 15, the final and hardest encounter).
2. **Chapter binding** — Every turn-in quest is bound to exactly one
   storyline chapter. A quest cannot be accepted before its chapter begins.
3. **Material sourcing** — Required materials must be obtainable within the
   terrain zones available at or before the quest's chapter.
4. **No filler items** — Every item that exists in the turn-in system must
   serve a clear gameplay or narrative purpose. Do not create items solely
   to pad a list.
5. **Item-ID preservation** — Once an item ID is assigned it is permanent.
   IDs must never be reused, even if the item is later removed from the
   game. Deleted IDs are marked `RETIRED` in the registry.
6. **Save compatibility** — Completed and in-progress turn-in states are
   saved per-character. Changing quest definitions must not corrupt existing
   save data.

---

## Chapter Turn-In Overview

Chapters map 1-to-1 with the five acts of the storyline. Each act spans
three bosses (Acts I–IV) or the final three bosses (Act V ending with
Stevie).

| Act | Chapters | Bosses Covered | New Terrain Zones Available |
|-----|----------|----------------|-----------------------------|
| I   | 1 – 3    | 1 – 3          | Ashfen Hollows, Bleakmire   |
| II  | 4 – 6    | 4 – 6          | Ironveil Ridges             |
| III | 7 – 9    | 7 – 9          | Dreadstone Quarry           |
| IV  | 10 – 12  | 10 – 12        | Wraithpeak Mines            |
| V   | 13 – 15  | 13 – 15        | Stevie's Crucible           |

---

## Quantity Curve by Chapter

Base quantities scale with chapter number. The multiplier applies to the
base stack size of the required material.

| Chapter Range | Base Quantity | Multiplier | Effective Range |
|---------------|--------------|------------|-----------------|
| 1 – 3         | 5            | ×1.0       | 5               |
| 4 – 6         | 8            | ×1.2       | 10              |
| 7 – 9         | 12           | ×1.5       | 18              |
| 10 – 12       | 15           | ×1.8       | 27              |
| 13 – 15       | 20           | ×2.0       | 40              |

Quantities are always rounded to the nearest whole number. Designers may
adjust individual quests ±20 % from the effective value with a comment in
the quest data file explaining the reason.

---

## Repeatable vs One-Time Quests

| Type       | Rule | Reward Category | Limit |
|------------|------|-----------------|-------|
| One-time   | Advances storyline or unlocks a permanent upgrade | Unique narrative reward, permanent stat bonus, or crafting-recipe unlock | Once per character, ever |
| Repeatable | Provides consumable or currency rewards | Consumables, currency, cosmetic tokens | Once per in-game day (24-hour cooldown) |

- A quest must be flagged `ONE_TIME` or `REPEATABLE` at creation; the flag
  is immutable after release.
- Repeatable quests must **not** gate any storyline progression.
- One-time quests must **not** award materials that are themselves required
  by another turn-in (no circular dependencies).

---

## Example Turn-In Quests (Illustrative)

| Quest ID | Chapter | Material (ID) | Qty | Type       | Reward Summary |
|----------|---------|---------------|-----|------------|----------------|
| TQ-0101  | 1       | Ashite Ore (MAT-0012) | 5 | ONE_TIME | Unlocks Smelting I recipe |
| TQ-0102  | 1       | Ashite Ore (MAT-0012) | 5 | REPEATABLE | 50 Dusk Coins |
| TQ-0401  | 4       | Veilite Shard (MAT-0034) | 10 | ONE_TIME | Permanent +3 Mining Speed |
| TQ-0701  | 7       | Dreadite Chunk (MAT-0051) | 18 | ONE_TIME | Unlocks Smelting III recipe |
| TQ-1301  | 13      | Crucible Slag (MAT-0078) | 40 | ONE_TIME | Narrative gate for Ch. 14 |

> IDs above are illustrative. Final IDs will be assigned from the central
> item-ID registry and must follow the `MAT-XXXX` / `TQ-XXXX` format.

---

## Boss-Order Enforcement (Reference)

For clarity, the immutable boss order:

| # | Boss | Act |
|---|------|-----|
| 1 | TBD  | I   |
| 2 | TBD  | I   |
| 3 | TBD  | I   |
| 4 | TBD  | II  |
| 5 | TBD  | II  |
| 6 | TBD  | II  |
| 7 | TBD  | III |
| 8 | TBD  | III |
| 9 | TBD  | III |
| 10 | TBD | IV  |
| 11 | TBD | IV  |
| 12 | TBD | IV  |
| 13 | TBD | V   |
| 14 | TBD | V   |
| 15 | **Stevie** | V |

Stevie is always the final and hardest boss. No turn-in quest may grant
items, buffs, or access that circumvents any boss in this sequence.

---

## Acceptance Criteria

- [ ] Every turn-in quest references exactly one chapter and one or more
      mined materials by stable ID.
- [ ] Quantity values fall within the curve ±20 % with documented rationale
      for any deviation.
- [ ] No turn-in quest grants boss-skip capability (verified by design
      review and QA regression).
- [ ] Item IDs are unique, sequential, and never reused; retired IDs are
      logged.
- [ ] Save files created before a turn-in quest is added remain loadable
      without data loss.
- [ ] Repeatable quests enforce the 24-hour cooldown and award no
      progression-gating rewards.
- [ ] One-time quests are completable exactly once per character.

---

## Open Decisions for Charlie

1. **Exact boss names for slots 1–14** — Placeholder TBD entries need
   final names before quest narrative text can be written.
2. **Currency cap** — Should repeatable turn-ins respect a daily or weekly
   Dusk Coin cap to prevent inflation?
3. **Multi-material quests** — Should any single turn-in require materials
   from more than one terrain zone, or keep it strictly one zone per quest?
4. **Failure/abandon penalty** — If a player abandons a one-time turn-in
   mid-progress, are collected materials returned or consumed?
5. **Co-op sharing** — In multiplayer, can party members contribute
   materials to the same turn-in, or is it solo-inventory only?
6. **Cosmetic rewards** — Should repeatable quests include a rotating
   cosmetic-token pool, and if so, how large?
