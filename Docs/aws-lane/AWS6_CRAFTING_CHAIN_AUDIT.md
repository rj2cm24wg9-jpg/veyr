# AWS-6 Crafting Chain Audit

**Commit:** 129b83d (detached)
**Date:** 2026-12-19
**Method:** Automated grep/script pass over source, then manual verification against file contents.
**Scope:** All 12 mined ores → refined intermediates → crafted gear/consumables. 136 recipes (56 BASE_RECIPES + 80 RECIPES), 184 defined items (LIST + BASE_ITEMS + set-piece expansions). Evidence cited as `file:line` or `file:symbol`.

---

## Verdict Summary

No absolute dead-end chains exist in single-player. Every mined ore reaches at least one recipe; every refined intermediate feeds downstream recipes or building/station sinks. In **shared realms**, however, the entire homestead crafting layer (56 BASE_RECIPES) is locked behind a solo-only gate (`base-craft.ts:5,15`), which renders **tin**, **sapphire**, **stone** (recipe-wise), and all bar-refined gear unreachable — ores still drop but accumulate with no chain. One non-mined drop (`mat_ruined_banner`) is sell-only but out of scope. Six ranked findings and five **UNAPPROVED** fix proposals follow.

---

## Ore → Chain Table

| Ore | Tier | Item | Yield | Refined via | Recipe uses (direct + via refined) | Notes |
|---|---|---|---|---|---|---|
| stone | 2 | mat_stone | 3 | — | 2 base (brick `items.ts:308`, glass `items.ts:309`) + building/station sinks | No town recipe use |
| copper | 2 | mat_copper | 3 | bronze_bar (base `items.ts:307`) | 5 direct + 10 via bronze | Town: sword, pick, oak staff; base: home blade |
| tin | 2 | mat_tin | 3 | bronze_bar (base `items.ts:307`) | **1 total** | Narrowest chain; base-only |
| coal | 3 | mat_coal | 3 | — | 11 direct | Also craftable from wood (`items.ts:306`) |
| amethyst | 3 | gem_amethyst | 1 | — | 3 recipes + 1 station build cost (`base-stations.ts:8`) | Ring, tonic, staff |
| iron | 4 | mat_iron | 3 | steel (town `items.ts:381`; base `items.ts:310`) | 19 direct + 25 via steel | Richest chain |
| silver | 4 | mat_silver | 2 | silver_bar (base `items.ts:311`) | 1 direct town (ironwood staff `items.ts:417`) + 9 via bar | Bar also in jeweller upgrade (`base-stations.ts:8`) |
| gold | 4 | mat_gold | 2 | gold_bar (base `items.ts:312`) | 1 direct town (amethyst staff `items.ts:418`) + 8 via bar | Ore tier 4 but bar/gear gated level 9–11 |
| blackiron | 6 | mat_black_iron | 2 | — | 8 direct | No refined bar; used raw |
| sapphire | 6 | gem_sapphire | 1 | — | **2, both base-only** (`items.ts:340,342`) | Dead in shared realms |
| ruby | 6 | gem_ruby | 1 | — | 5 (4 base + 1 town) | Town use is grave staff `items.ts:419`; amulet, circlet, rubyheart blade and elixir are base |
| graveiron | 7 | mat_grave_iron | 2 | — | 10 (all town, level 14–15) | No refined bar; endgame |

### Seam bonus

Every non-stone ore seam also drops 1 `mat_stone` (`mining.ts:70–74`), providing a passive stone supply beyond stone seams.

---

## Refined Intermediates Table

| Intermediate | Source recipe | Station | Inputs | Downstream recipe count | Non-recipe sinks |
|---|---|---|---|---|---|
| mat_bronze_bar | `recipe_home_bronze_bar` (`items.ts:307`) | base_furnace t1 | 3 copper + 1 tin + 1 coal → 2 | 10 | Jeweller's bench build cost 2 bars (`base-stations.ts:8`); building cost (homestead.ts) |
| mat_silver_bar | `recipe_home_silver_bar` (`items.ts:311`) | base_furnace t2, lvl 7 | 3 silver + 1 coal → 1 | 9 | Jeweller upgrade 3 bars (`base-stations.ts:8`) |
| mat_gold_bar | `recipe_home_gold_bar` (`items.ts:312`) | base_furnace t2, lvl 9 | 3 gold + 2 coal → 1 | 8 | — |
| mat_steel | `recipe_steel` (`items.ts:381`) / `recipe_home_steel` (`items.ts:310`) | blacksmith lvl 6 / base_furnace t2 lvl 6 | 2 iron + 1 coal (town) or 2 iron + 2 coal (base) | 25 | Modifier costs: keen 1 steel, balanced 1 steel (`items.ts` MODIFIERS) |
| mat_plank | `recipe_home_plank` (`items.ts:313`) | base_sawmill t1 | 2 wood → 3 | 7 | Building costs (homestead.ts) |
| mat_ember_shard | `recipe_ember_shard` (`items.ts:420`) | enchanter lvl 8 | 3 coal + 2 marigold | 6 | Keen modifier 1 shard (`items.ts` MODIFIERS) |
| mat_brick | `recipe_home_brick` (`items.ts:308`) | base_furnace t1 | 3 stone + 1 coal → 4 | 0 recipes | Furnace upgrade 10 brick (`base-stations.ts:6`); building pieces (homestead.ts stone_floor, stone_wall, window) |
| mat_glass | `recipe_home_glass` (`items.ts:309`) | base_furnace t1 | 2 stone + 1 coal → 2 | 0 recipes | Jeweller upgrade 2 glass (`base-stations.ts:8`); window/lantern building costs (homestead.ts) |

Brick and glass have zero recipe uses but are **not** dead ends in solo — they feed building piece costs and station upgrades.

---

## Findings (ranked)

### 1. Mode Dead-End — BASE_RECIPES are solo-only (HIGH)

`base-craft.ts:5` defines `BASE_SOLO_ONLY`; `base-craft.ts:15` returns it when `!solo`. All 56 BASE_RECIPES are therefore unreachable in shared realms. Consequences:

| Item | Shared-realm status | Evidence |
|---|---|---|
| mat_tin | Sell-only; sole use is `recipe_home_bronze_bar` (`items.ts:307`) | No town recipe |
| gem_sapphire | Sell-only; both uses base-only (`items.ts:340,342`) | No town recipe |
| mat_stone | No recipe use (building is solo homestead) | Town seams still yield it |
| mat_bronze_bar | Cannot be produced | base_furnace only |
| mat_silver_bar | Cannot be produced | base_furnace only |
| mat_gold_bar | Cannot be produced | base_furnace only |
| mat_plank | Cannot be produced | base_sawmill only |
| mat_brick, mat_glass | Cannot be produced | base_furnace only |
| All bronze/silver/gold gear, amethyst ring, sapphire/ruby amulets, circlet, rubyheart blade | Unreachable | Require bars/gems via base recipes |

Silver and gold ore each retain one town recipe (ironwood staff `items.ts:417`, amethyst staff `items.ts:418`). Amethyst and ruby each retain one town staff use. Copper retains three town uses (sword, pick, oak staff). This may be intentional (homestead is a solo feature), but mined items still drop in shared realms and accumulate with no chain.

### 2. No Absolute Dead End in Solo (GOOD)

Every one of the 12 mined ores has ≥1 recipe use in solo. Every refined intermediate has a downstream recipe or building/station sink. No undefined recipe inputs or outputs (verified by script: 0 dangling ids across 136 recipes).

**Adjacent note:** `mat_ruined_banner` (`items.ts:188`, value 40, dropped by `standard_bearer` in `world.ts`) has zero recipe uses — sell-only. It is a boss drop, not a mined/refined item; listed here for completeness but out of scope for this audit.

### 3. Pick-Tier Gating and Single-Point Dependencies (MEDIUM)

| Pick | Tier | Source | Unlocks ore tier |
|---|---|---|---|
| Stone Pick | 2 | bench `items.ts:369` | stone, copper, tin |
| Copper Pick | 3 | forge `items.ts:377` | coal, amethyst |
| Bronze Pick | 3 | base_workbench `items.ts:314` | coal, amethyst (same as copper) |
| Iron Pick | 4 | forge `items.ts:379` | iron, silver, gold |
| Steel Pick | 5 | base_anvil `items.ts:323` | **nothing new** (no tier-5 ore exists) |
| Black Iron Pick | 6 | base_anvil `items.ts:324` | blackiron, sapphire, ruby |
| Fangbreaker | 6 | blacksmith `items.ts:390`, soulbound | blackiron, sapphire, ruby |
| Soulbreaker | 7 | Grave King reward, soulbound | graveiron |

**Issues:**

- **Steel pick (tier 5) unlocks no new ore.** It only increases `seamDamage` (`mining.ts:67–68`, capped at 2). Speed benefit only.
- **Black Iron Pick requires 4 `mat_black_iron`** (`items.ts:324`) which itself needs a tier-6 pick to mine. It cannot be the *first* tier-6 pick. First access to tier-6 ores depends entirely on **Fangbreaker** (crafted from `mat_boe_fang`, a single boss drop). Single-point dependency.
- **Graveiron (tier 7)** depends entirely on **Soulbreaker** (Grave King reward). Single-point dependency.
- **`pickFor()` (`mining.ts:80–84`) searches only `ITEMS`, not `BASE_ITEMS`**, so it never suggests Bronze Pick, Steel Pick, or Black Iron Pick (all in BASE_ITEMS). The hint text shown to players is incomplete.

### 4. Narrow Chains (LOW)

| Item | Total recipe uses | Risk |
|---|---|---|
| mat_tin | 1 (bronze bar) | Sell-only once bronze demand is met |
| mat_stone | 2 base recipes + building | Sell-only in shared; low demand in solo |
| gem_sapphire | 2 base recipes | Sell-only in shared; low demand in solo |

These are not broken but are the thinnest chains in the game.

### 5. Duplicate and Inconsistent Recipes (LOW)

| Output | Town recipe | Base recipe | Difference |
|---|---|---|---|
| mat_steel | `recipe_steel` (`items.ts:381`): 2 iron + 1 coal, blacksmith lvl 6 | `recipe_home_steel` (`items.ts:310`): 2 iron + **2 coal**, furnace t2 lvl 6 | Base costs 1 extra coal |
| cons_roast | `recipe_roast` (`items.ts:430`): 1 meat, cook | `recipe_home_camp_roast` (`items.ts:349`): 1 meat, campfire t1 | Identical inputs; intentional station parity |
| cons_stew | `recipe_stew` (`items.ts:431`): 2 meat + 1 wheat + 1 marigold, cook lvl 5 | `recipe_home_camp_stew` (`items.ts:350`): same inputs, campfire t2 lvl 5 | Identical inputs; intentional station parity |

The base steel recipe is strictly worse. The roast/stew duplicates appear intentional (letting solo players cook at home).

### 6. Refining Sell-Value Loss and Level–Tier Mismatch (INFO)

**Sell-value destruction on refining** (sell at 30% of `value`):

| Bar | Bar value | Input value sum | Δ |
|---|---|---|---|
| mat_bronze_bar | 2 × 12 = 24 | 3 × 4 + 3 + 5 = 20 | +4 (gain) |
| mat_silver_bar | 40 | 3 × 14 + 5 = 47 | −7 (loss) |
| mat_gold_bar | 70 | 3 × 24 + 2 × 5 = 82 | −12 (loss) |
| mat_steel | 26 | 2 × 9 + 5 = 23 (town) | +3 (gain) |
| mat_steel (base) | 26 | 2 × 9 + 2 × 5 = 28 | −2 (loss) |

Silver and gold refining destroys sell value. Fine if gear is the intended sink; flagged so nobody "fixes" prices without understanding the chain.

**Level–tier mismatch:** Gold and silver ore are mineable at pick tier 4 (iron pick, available from level 5) but gold bar requires level 9 and gold gear level 11. Ore can sit unused for several levels. Not a dead end, but a notable gap.

---

## Proposed Fixes

> **Every proposal below is UNAPPROVED. None has been reviewed or approved for implementation.**

1. **UNAPPROVED — Town-station refining for bronze/silver/gold bars.** Add blacksmith or forge recipes for these bars so shared-realm players can refine ore. Alternatively, explicitly document in-game that homestead crafting is solo-only and these ores are intended as sell-only in shared realms.

2. **UNAPPROVED — Town recipe for tin and sapphire.** If shared-realm homestead remains solo-only, add at least one town-station recipe consuming each (e.g. a jeweller or enchanter recipe) so they are not sell-only dead ends in shared play.

3. **UNAPPROVED — Align base steel coal cost.** Change `recipe_home_steel` (`items.ts:310`) from 2 coal to 1 coal to match the town recipe, or document the convenience premium as intentional.

4. **UNAPPROVED — Include BASE_ITEMS picks in `pickFor()`.** `pickFor()` (`mining.ts:80–84`) searches `ITEMS` only. Searching `PLAY_ITEMS` (or `{ ...ITEMS, ...Object.fromEntries(BASE_ITEMS.map(d => [d.id, d])) }`) would let it suggest Bronze Pick, Steel Pick, and Black Iron Pick.

5. **UNAPPROVED — Tier-5 ore or non-boss tier-6 pick path.** Either introduce a tier-5 ore so the Steel Pick unlocks something, or provide a non-soulbound tier-6 pick obtainable without the Boe's Fang boss drop, so blackiron/sapphire/ruby access is not a single-point dependency on Fangbreaker.

---

## Appendix: Verification

| Metric | Count | Source |
|---|---|---|
| Ores in ORES | 12 | `mining.ts:10–23` |
| Seam definitions | 72 | `mining.ts:39–65` (seamField + lode calls) |
| Items defined (LIST) | 132 | `items.ts` LIST array (incl. 5 set expansions) |
| Items defined (BASE_ITEMS) | 52 | `items.ts` BASE_ITEMS array (incl. 3 set expansions) |
| Total unique item ids | 184 | LIST + BASE_ITEMS + set-piece expansions |
| BASE_RECIPES | 56 | `items.ts:295–353` |
| RECIPES (town/hand) | 80 | `items.ts:355–446` |
| Total recipes | 136 | 56 + 80 |
| Dangling recipe input/output ids | 0 | Script-verified against all 184 item ids |
| Duplicate recipe outputs | 3 pairs | mat_steel ×2, cons_roast ×2, cons_stew ×2 |
| Base stations | 9 | `base-stations.ts:1–11` |
| Modifiers | 5 | `items.ts` MODIFIERS (keen, heavy, balanced, sturdy, fleet) |

**Files examined:** `items.ts`, `mining.ts`, `base-stations.ts`, `base-craft.ts`, `homestead.ts`, `shops.ts`, `bosses.ts`, `world.ts`, `zones.ts`. Counts cross-checked by grep and a script pass enumerating all `id` fields in LIST, BASE_ITEMS, BASE_RECIPES, and RECIPES arrays, then verifying every recipe `.out` and `.inputs[].id` appears in the item id set.
