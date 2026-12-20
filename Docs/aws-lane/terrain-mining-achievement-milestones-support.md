# Terrain Mining Achievement Milestones

> **PROPOSAL — DRAFT FOR APPROVAL**
> This document is a supporting spec only. It describes achievement
> milestones tied to the destructible-terrain mining system in Veyrmarch.
> No implementation work should begin until this proposal is approved by
> the project lead. Devin owns all implementation; this file is
> documentation only and contains no game code.

---

## 1. Purpose

Define a set of mining-related achievements that reward meaningful
excavation progress — depth reached, materials discovered, and chapter
advancement — without encouraging repetitive grind. Achievements must be
save-safe (additive counters, never destructive) and must respect the
existing 15-boss progression with Stevie as the final and hardest boss.

---

## 2. Design Principles

- **Anti-grind.** No milestone should require mining the same block type
  more than 500 times. Milestones gate on *variety* and *depth*, not
  volume.
- **Save-safe counters.** All tracking fields are append-only unsigned
  integers or boolean flags added to the save schema. Existing save
  fields must never be removed or retyped.
- **Co-op credit.** Every player within the excavation zone receives
  credit when any party member satisfies a milestone condition (see §6).
- **Boss-order integrity.** Where milestones reference bosses, the
  strict 15-boss order is preserved. Stevie (Boss 15) is always final.
- **No invented prices.** Milestones unlock cosmetic titles and save
  flags only. No currency values are specified here.

---

## 3. Save-Schema Additions

New fields appended to the player save object:

| Field                        | Type     | Default | Notes                              |
|------------------------------|----------|---------|------------------------------------|
| `mining_depth_max`           | uint32   | 0       | Deepest block layer reached        |
| `mining_materials_found`     | uint16   | 0       | Distinct material IDs mined ≥1     |
| `mining_chapter_digs`        | uint8[5] | [0…]    | Chapters in which player has mined |
| `mining_milestones_unlocked` | uint32   | 0       | Bitfield, one bit per milestone    |

These fields are purely additive. A missing field in a legacy save is
treated as its default value; no migration step deletes data.

---

## 4. Milestone Table

| ID | Name                    | Condition                                                        | Chapter Gate | Anti-Grind Cap        |
|----|-------------------------|------------------------------------------------------------------|--------------|-----------------------|
| 0  | First Strike            | Mine 1 block of any material                                    | 1            | —                     |
| 1  | Shallow Roots           | Reach depth layer 10                                            | 1            | —                     |
| 2  | Iron Vein               | Mine ≥1 block of `MAT_IRON`                                     | 1            | —                     |
| 3  | Prospector              | Discover 5 distinct material IDs                                | 1            | —                     |
| 4  | Descent                 | Reach depth layer 50                                            | 2            | —                     |
| 5  | Dark Ore                | Mine ≥1 block of `MAT_SHADOW_ORE`                               | 2            | —                     |
| 6  | Spelunker               | Discover 10 distinct material IDs                               | 2            | —                     |
| 7  | Underworld Gate         | Reach depth layer 100                                           | 3            | —                     |
| 8  | Crystal Seeker          | Mine ≥1 block of `MAT_ABYSSAL_CRYSTAL`                          | 3            | —                     |
| 9  | Geologist               | Discover 15 distinct material IDs                               | 3            | —                     |
| 10 | Abyssal Reach           | Reach depth layer 200                                           | 4            | —                     |
| 11 | Molten Core             | Mine ≥1 block of `MAT_MOLTEN_SLAG`                              | 4            | —                     |
| 12 | Master Miner            | Discover 20 distinct material IDs                               | 4            | —                     |
| 13 | Bedrock Breaker         | Reach depth layer 300                                           | 5            | —                     |
| 14 | Voidstone               | Mine ≥1 block of `MAT_VOIDSTONE`                                | 5            | —                     |
| 15 | Earthsplitter           | Discover 25 distinct material IDs                               | 5            | —                     |
| 16 | Across the Chapters     | Mine at least 1 block in each of the 5 chapters                 | 5            | 5 blocks total        |
| 17 | Depth Lord              | Reach depth layer 500 after defeating Boss 14                   | 5            | —                     |
| 18 | Stevie's Quarry         | Reach depth layer 666 after defeating Stevie (Boss 15)          | 5            | —                     |
| 19 | Completionist Excavator | Unlock all milestones 0–18                                      | 5            | —                     |

**Notes on the table:**

- Material IDs (`MAT_IRON`, `MAT_SHADOW_ORE`, etc.) reference existing
  asset IDs in the material registry. No new IDs are introduced here.
- Chapter gates mean the milestone cannot trigger before the player has
  entered that chapter, even if depth/material conditions are met early
  via sequence breaks.
- Milestone 17 requires Boss 14 defeated; Milestone 18 requires Stevie
  (Boss 15) defeated. This preserves the strict boss order.

---

## 5. Anti-Grind Rules

1. **Variety over volume.** Most milestones count *distinct* materials
   or *maximum depth*, not cumulative blocks mined.
2. **Per-material cap.** The counter for any single material ID stops
   contributing to discovery milestones after 1 block. Mining 500 iron
   blocks still counts as 1 toward "distinct materials found."
3. **Depth is high-water-mark.** `mining_depth_max` only increases; it
   never resets on death or fast-travel. No re-mining required.
4. **No time-gating.** Milestones have no real-time cooldowns or daily
   limits. Play sessions of any length are equally valid.
5. **Chapter-dig array is boolean per chapter.** Mining 1 block in
   Chapter 3 sets `mining_chapter_digs[2] = 1`. Further mining in that
   chapter does not change the value.

---

## 6. Co-Op Credit Rules

| Scenario                              | Credit Awarded To         |
|---------------------------------------|---------------------------|
| Player A mines a block                | All players in zone       |
| Player B is in zone but AFK           | Player B receives credit  |
| Player C is in a different zone       | No credit for Player C    |
| Host mines; guest is loading screen   | No credit for guest       |
| Guest mines; host is in same zone     | Both receive credit       |

- "In zone" means the player's world position is within the same
  excavation region bounds at the moment the block is destroyed.
- Credit is applied to each eligible player's own save counters
  independently. No shared counter exists.
- If a co-op session is interrupted (disconnect, crash), all counters
  already written remain intact in each player's save.

---

## 7. Boss-Order Reference (15 Bosses, Strict Order)

For milestones that gate on boss defeat, the canonical order is:

| # | Boss ID         | Relevant Milestone Gate |
|---|-----------------|------------------------|
| 1 | Boss_01         | —                       |
| 2 | Boss_02         | —                       |
| 3 | Boss_03         | —                       |
| 4 | Boss_04         | —                       |
| 5 | Boss_05         | —                       |
| 6 | Boss_06         | —                       |
| 7 | Boss_07         | —                       |
| 8 | Boss_08         | —                       |
| 9 | Boss_09         | —                       |
| 10| Boss_10         | —                       |
| 11| Boss_11         | —                       |
| 12| Boss_12         | —                       |
| 13| Boss_13         | —                       |
| 14| Boss_14         | Milestone 17            |
| 15| Stevie          | Milestone 18 (final)    |

Stevie is the final and hardest boss. No milestone may require content
beyond Stevie's defeat.

---

## 8. Validation Checklist

Before approval, confirm each item:

- [ ] All referenced material IDs exist in the current material registry
- [ ] Save-schema additions are append-only; no existing fields modified
- [ ] Milestone bitfield fits within uint32 (20 milestones < 32 bits)
- [ ] No milestone requires cumulative block count > 500
- [ ] Co-op credit rules do not create duplicate counter increments
- [ ] Boss-order table matches the canonical 15-boss sequence
- [ ] Stevie is listed as Boss 15, final and hardest
- [ ] No external URLs referenced
- [ ] No currency values or prices invented
- [ ] Document contains no implementation code

---

## 9. Open Questions

1. Should milestone unlock trigger a HUD toast, a journal entry, or
   both?
2. Are cosmetic titles displayed in co-op lobbies or only in the
   player's own save screen?
3. Should `mining_depth_max` track per-chapter or globally? (Currently
   proposed as global.)

---

*End of proposal.*
