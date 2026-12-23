# AWS-6 — First-20-Minutes Starter Loop Audit

**Base revision:** 129b83d
**Date:** 2026-12-19
**Scope:** static code audit of the starter / first-20-minutes loop.
**Intent (summarised from Notion V04):** "clear starter, mining/crafting/equipment chain."
**Note:** Notion V04 was not directly read; this audit compares code against the summary above.

---

## 1  Method

Primary sources (read-only): `quests.ts`, `zones.ts`, `items.ts`, `shops.ts`.
Supporting: `starter.ts`, `mining.ts`, `progression.ts`.

Every factual claim cites a file and symbol/identifier from the supplied sources.

---

## 2  The loop as coded

### 2.1  Sequence

| # | Beat / quest | What happens | Source |
|---|---|---|---|
| 1 | `q_bell` step 0 | Talk to Tanic (`cflag "talked"`) | `quests.ts` `q_bell` step 0 |
| 2 | `q_bell` step 1 | Make an edge — Stone Knife (2 flint + 1 wood, station `hand`) | `quests.ts` `q_bell` step 1; `items.ts` `recipe_stone_knife` |
| 3 | `q_bell` step 2 | Show Tanic the knife (`cflag "ember"`) | `quests.ts` `q_bell` step 2 |
| 4 | Starter beat `sera` | Talk to Sera → accept `q_wolves` | `starter.ts` `work()` call for `q_wolves` |
| 5 | Starter beat `wolves` | Kill 5 wolves, report to Sera | `quests.ts` `q_wolves` |
| 6 | Starter beat `pick` | Craft Stone Pick at bench (3 flint + 2 wood + 1 fibre) | `starter.ts` `craft("pick", PICK, …)`; `items.ts` `recipe_stone_pick` |
| 7 | Starter beat `mara` | Talk to Mara → accept `q_mara`; give 4 copper | `quests.ts` `q_mara` |
| 8 | Starter beat `sword` | Craft Copper Sword at forge (5 copper + 1 wood + 1 flint, level 3) | `starter.ts` `craft("sword", SWORD, …)`; `items.ts` `recipe_copper_sword` |
| 9 | Main road | `q_cookie` — enter castle, defeat Cookie | `quests.ts` `q_cookie` |

Starter guidance ends when any of: player owns a weapon with damage ≥ 14 and not a pick (`BETTER_EDGES`, `starter.ts`); `q_cookie` step > 0 or done; zone ≠ `"over"`; level ≥ 5 (`STARTER_LEVEL_CAP`, `starter.ts`).

### 2.2  XP maths

| Source | XP | Cumulative | Level after |
|---|---|---|---|
| `q_bell` reward | 80 | 80 | 1 (need 100 for 2) |
| Wolf kills 5 × 12 | 60 | 140 | 2 (`LEVEL_XP[1]` = 100, `progression.ts` `STEP_25[0]`) |
| `q_wolves` reward | 120 | 260 | 3 (`LEVEL_XP[2]` = 260, `STEP_25[0]`+`STEP_25[1]` = 100+160) |
| `q_mara` reward | 110 | 370 | 3 (need 490 for 4) |

Level 3 is reached at exactly 260 XP — the moment `q_wolves` completes. This is precise; the Copper Sword recipe requires level 3 (`items.ts` `recipe_copper_sword` `level: 3`), so the on-path player unlocks it at exactly the right moment.

### 2.3  Copper budget

- Mara takes 4 copper (`quests.ts` `q_mara` step 0, `n: 4`).
- Copper Sword needs 5 copper + 1 wood + 1 flint (`items.ts` `recipe_copper_sword`).
- Total copper required: 9 (gathered separately; Mara's 4 are consumed by `give`).
- Copper seams in `"over"`: 5 seams at positions (60,28), (67,34), (76,33), (52,120), (57,124) — `mining.ts` `seamField("over", "copper", …)`.
- Copper ore tier 2 (`mining.ts` `ORES.copper.tier`); Stone Pick tier 2 (`items.ts` `wpn_stone_pick` `tier: 2`). Tier matches, so the pick works.
- Each copper seam yields 3 copper (`ORES.copper.yield`), so three seams cover the 9 required. Respawn is 150 s (`SEAM_RESPAWN_SECONDS`).

### 2.4  Hearthfen infrastructure

- Workbench: `zones.ts` `STATIONS` `hf_bench` (bench, zone `"over"`, x 6.6 z 14.3).
- Forge: `zones.ts` `STATIONS` `hf_forge` (forge, zone `"over"`, x 10 z 5.9).
- Shop: `shops.ts` `hf_corrin` — Corrin's Stall, zone `"over"`. Stock includes `wpn_stone_pick` (value 8 crowns, `items.ts`), `wpn_hunting_bow` (value 26), `cons_bandage` (value 6), `mat_leather` (value 4), `mat_fibre` (value 1).
- Sell rate: 30 % of item value (`shops.ts` `SELL_RATE`).
- Castle zone recommended level: 3 (`zones.ts` `ZONES.castle.level`).
- `q_cookie` required level: 1 (`quests.ts` `q_cookie` `level: 1`).

---

## 3  Verified gaps

### 3a  No guidance for armour, healing, or shop use

**Severity:** moderate.

`StarterBeat` types are `"talk"`, `"quest"`, and `"craft"` — the craft beats are only `"pick"` and `"sword"` (`starter.ts` `StarterBeat` type). No beat points the player toward:

- **Leather armour** — the set unlocks at level 2 at the bench (`items.ts` `recipe_leather_head` … `recipe_leather_feet`, all `level: 2`, station `bench`). `q_wolves` rewards 2 leather (`quests.ts` `q_wolves` rewards `items: [["mat_leather", 2]]`), which is enough for a Leather Cap (2 leather + 1 fibre).
- **Stump Shield** — craftable at the bench with no level gate (`items.ts` `recipe_stump_shield`, no `level` field).
- **Bandages** — craftable by hand, 2 fibre (`items.ts` `recipe_bandage`); also sold at Corrin's for 6 crowns.
- **Corrin's shop** — sells a Stone Pick for 8 crowns, which is a shortcut past the craft beat; the player is never told the shop exists.

The castle is a level-3 zone. Entering it with only a Copper Sword and no armour or healing is fragile.

**[PROPOSED]** Add one or two informational starter beats after wolves and before Mara: one for "make a Bandage or buy one from Corrin" and one for "craft Leather armour at the bench". These are objective-level changes to `starter.ts` `StarterBeat` and `starterBeat()`; no new quest or system.

### 3b  Mining chain guidance stops at copper

**Severity:** low (likely deliberate pacing).

The Copper Pick recipe (`items.ts` `recipe_copper_pick`, level 2, station `forge`, inputs: 4 copper + 2 wood + 1 Stone Pick) has no starter beat or quest. Coal is tier 3 with no seams in `"over"` — coal seams appear only in `"kingdom"`, `"hunt"`, and `"mine"` (`mining.ts` `seamField` calls). The Iron Pick/Sword are level 5 recipes.

The first 20 minutes therefore covers stone → copper mining only. This appears intentional: the starter flow ends at `STARTER_LEVEL_CAP = 5` (`starter.ts`) and the kingdom is the next zone. The Copper Pick is a bridge item the player discovers on their own; the first quest text naming it, Holt's `q_coal` (level 4, requires `q_gate`, `quests.ts`), sits beyond the castle and the Green Gate. **Judgement:** not a gap against the stated intent; the "mining/crafting/equipment chain" is present but scoped to the starter zone.

### 3c  Silent fall-through when off the golden path

**Severity:** low (off-path only).

`starterBeat()` returns `null` when: `q_bell` not done; zone ≠ `"over"`; level ≥ `STARTER_LEVEL_CAP` (5); `q_cookie` started (step > 0 or done); or any `BETTER_EDGES` weapon is owned (`starter.ts` `starterBeat()`). When it returns `null`, the objective defaults to the main road (`q_cookie`).

The XP maths (§ 2.2) shows the on-path player hits each level gate exactly, so this is not an on-path block. Off-path scenarios where it fires early:

- Player buys or finds a ≥ 14-damage weapon before wolves (e.g. picks up a drop) — guidance ends.
- Player wanders to another zone before finishing Mara — guidance ends.
- Player reaches level 5 from side quests before crafting the sword — guidance ends.

These are edge cases, not blocking bugs.

**[PROPOSED]** No code change needed. Document the fall-through behaviour in a code comment at the top of `starterBeat()` so future editors know it is intentional.

### 3d  Early side quests are unguided

**Severity:** low.

Several side quests are available during the first 20 minutes but never appear in starter beats:

| Quest | Prereqs | Level | Source |
|---|---|---|---|
| `q_penn` | none | 1 | `quests.ts` `q_penn` |
| `q_first_hearth` | `q_bell` | 2 | `quests.ts` `q_first_hearth` |
| `q_bridge_timber` | `q_bell` | 2 | `quests.ts` `q_bridge_timber` |
| `q_stilt_camp` | `q_bell` | 3 | `quests.ts` `q_stilt_camp` |

A player following only the objective line misses this XP (e.g. `q_penn`: 60 XP, 15 crowns, no item reward). This is a minor discovery gap, not a blocker — the quests are available via NPC dialogue.

**[PROPOSED]** Consider a single "talk to the villagers" prompt after `q_bell` completes and before the wolves beat, or leave as-is for organic discovery. Mark as optional.

### 3e  Level-field mismatch on main quests vs zone recommendations

**Severity:** informational.

| Quest | `level` field | Zone | Zone `level` |
|---|---|---|---|
| `q_cookie` | 1 | `castle` | 3 |
| `q_gate` | 1 | `kingdom` | 5 |

`quests.ts` `q_cookie` `level: 1`; `zones.ts` `ZONES.castle.level: 3`.
`quests.ts` `q_gate` `level: 1`; `zones.ts` `ZONES.kingdom.level: 5`.

The zone `level` is a recommendation shown on the map (`zones.ts` `ZoneDef.level` comment). The supplied files do not show how the quest `level` field is enforced, so this audit claims only the mismatch itself: the main road names level 1 for zones the map recommends at 3 and 5, which may confuse players reading the map. The starter beats (§2) are what actually pace the castle approach.

**[PROPOSED]** No code change. Consider a tooltip on the map clarifying "recommended level" vs quest availability.

### 3f  Additional verified details

- `EDGE_ITEMS` (`quests.ts`) includes late-game weapons (`wpn_steel_sword`, `wpn_steel_greatsword`, etc.) alongside `wpn_stone_knife`. This is correct: the `q_bell` `have` step accepts any edge, so a returning player with a Steel Sword still passes.
- Copper Sword recipe station is `forge`; Hearthfen has a forge (`zones.ts` `hf_forge`). ✓
- Corrin sells `wpn_stone_pick` at value 8 crowns (`items.ts` `wpn_stone_pick` `value: 8`). `q_bell` rewards 10 crowns — enough to buy the pick outright, skipping the craft beat. The starter flow handles this: the pick beat checks `PICKS.some(id => ctx.count(id) > 0)` (`starter.ts`) and skips if the player already owns one.

---

## 4  Strengths / not a gap

- **XP sizing is exact.** Wolf kills + quest rewards land the player at level 3 with zero surplus before the Copper Sword recipe gate. This is tight, intentional design (`progression.ts` `STEP_25`, `quests.ts` reward values, `progression.ts` `MOB_XP.wolf`).
- **Pick-before-copper ordering.** `starterBeat()` checks whether the player owns a pick and has enough copper before showing the Mara beat; if neither, it shows the pick craft beat first (`starter.ts` `starterBeat()` Mara branch).
- **Craft beat shows missing materials.** `craftLines()` lists each input with `have/need` counts (`starter.ts` `craftLines()`).
- **Stations and shop co-located.** Bench, forge, and Corrin's stall are all in Hearthfen's core, within ~19 m of each other (`zones.ts` `STATIONS`, `shops.ts` `hf_corrin`).
- **Seam tier matches pick tier.** Copper is tier 2, Stone Pick is tier 2 — `seamDamage` returns 1 (`mining.ts` `seamDamage()`). Stone seams are also tier 2 and present in `"over"`.

---

## 5  Prioritised [PROPOSED] fix list

All proposals are data/objective-level only; no new systems.

| Priority | Proposal | Effort | Ref |
|---|---|---|---|
| 1 | **[PROPOSED]** Add a starter beat for Bandage/healing before the wolves beat. | Small — one new `StarterBeat` variant in `starter.ts`. | § 3a |
| 2 | **[PROPOSED]** Add a starter beat for Leather Cap or Stump Shield after wolves. | Small — one new craft beat in `starter.ts`. | § 3a |
| 3 | **[PROPOSED]** Optional: add a "talk to villagers" prompt after `q_bell` for side-quest discovery. | Small — one new beat or tooltip. | § 3d |
| 4 | **[PROPOSED]** Document `starterBeat()` fall-through in a code comment. | Trivial. | § 3c |

---

## 6  Limits

- Static code audit only; no playtest or timing data.
- The "20-minute" duration cannot be verified from data alone — it depends on player movement speed, combat length, and exploration.
- Notion V04 was not directly read; the audit compares code against the one-line summary provided.
- No server-side code was examined; quest advancement checks are taken at face value from the shared data files.
