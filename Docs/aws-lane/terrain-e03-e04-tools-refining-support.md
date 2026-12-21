# PROPOSAL — E03/E04 Support: Mining Tools & Refining Progression

> **Status:** PROPOSAL — not yet accepted by the primary lane.
> **Scope:** Read-only analysis of existing data; terrain-lane recommendations only.
> **Sources:** `web/src/game/data/mining.ts`, `web/src/game/data/items.ts`,
> `web/src/game/systems/base-craft.ts`, `web/src/game/systems/recipe-book.ts`

---

## 1. Ore Tier Map

Source: `mining.ts` — `ORES`

| Ore key     | Tier | Hits | Drop item        | Yield | Zones                     |
|-------------|------|------|------------------|-------|---------------------------|
| stone       | 2    | 3    | `mat_stone`      | 3     | over, kingdom, mine       |
| copper      | 2    | 4    | `mat_copper`     | 3     | over, kingdom, mine       |
| tin         | 2    | 4    | `mat_tin`        | 3     | over, mine                |
| coal        | 3    | 4    | `mat_coal`       | 3     | kingdom, hunt, mine       |
| amethyst    | 3    | 5    | `gem_amethyst`   | 1     | mine                      |
| iron        | 4    | 5    | `mat_iron`       | 3     | kingdom, hunt, mire, mine |
| silver      | 4    | 5    | `mat_silver`     | 2     | kingdom, mine             |
| gold        | 4    | 6    | `mat_gold`       | 2     | mine                      |
| blackiron   | 6    | 6    | `mat_black_iron` | 2     | mire, mine                |
| sapphire    | 6    | 7    | `gem_sapphire`   | 1     | mine                      |
| ruby        | 6    | 7    | `gem_ruby`       | 1     | mine                      |
| graveiron   | 7    | 7    | `mat_grave_iron` | 2     | mine                      |

## 2. Complete Pick Inventory

Sources: `items.ts` — `LIST` (field picks) and `BASE_ITEMS` (homestead picks).

| Item id                    | Name                  | Tier | Soulbound | Source     |
|----------------------------|-----------------------|------|-----------|------------|
| `wpn_stone_pick`           | Stone Pick            | 2    | no        | `RECIPES` (bench) |
| `wpn_copper_pick`          | Copper Pick           | 3    | no        | `RECIPES` (forge) |
| `wpn_home_bronze_pick`     | Bronze Pick           | 3    | no        | `BASE_RECIPES` (workbench T1) |
| `wpn_iron_pick`            | Iron Pick             | 4    | no        | `RECIPES` (forge) |
| `wpn_cookie_pick`          | Cookie's Pickaxe      | 4    | yes       | quest reward |
| `wpn_home_steel_pick`      | Steel Pick            | 5    | no        | `BASE_RECIPES` (anvil T2, lvl 7) |
| `wpn_fangbreaker`          | Fangbreaker Pickaxe   | 6    | yes       | `RECIPES` (blacksmith, lvl 7) |
| `wpn_home_blackiron_pick`  | Black Iron Pick       | 6    | no        | `BASE_RECIPES` (anvil T2, lvl 11) |
| `wpn_soulbreaker_pick`     | Soulbreaker Pickaxe   | 7    | yes       | quest reward |

> Tier 5 has exactly one pick (`wpn_home_steel_pick`, homestead-only). No tier-5 ore exists.
> This is intentional gating: the Steel Pick is the first non-soulbound route to tier-6 ore
> efficiency (2 dmg/swing on tier-4 nodes) while the Fangbreaker unlocks black iron.

## 3. Tool-Tier vs Ore-Hardness Matrix

Source: `mining.ts` — `seamDamage(ore, pickTier)` = `pickTier < ORES[ore].tier ? 0 : min(2, 1 + pickTier − tier)`

| Pick tier | T2 ore | T3 ore | T4 ore | T6 ore | T7 ore |
|-----------|--------|--------|--------|--------|--------|
| 2         | 1      | —      | —      | —      | —      |
| 3         | 2      | 1      | —      | —      | —      |
| 4         | 2      | 2      | 1      | —      | —      |
| 5         | 2      | 2      | 2      | —      | —      |
| 6         | 2      | 2      | 2      | 1      | —      |
| 7         | 2      | 2      | 2      | 2      | 1      |

## 4. Refining Chains (Ore → Ingot/Bar → Component)

Source: `items.ts` — `BASE_RECIPES` (homestead furnace/sawmill) and `RECIPES` (town stations).

| Raw ore(s)                     | Recipe id                    | Output            | Station          | Tier | Lvl |
|--------------------------------|------------------------------|--------------------|------------------|------|-----|
| `mat_wood` ×4                  | `recipe_home_charcoal`       | `mat_coal`         | base_furnace T1  | —    | 1   |
| `mat_copper` ×3 + `mat_tin` ×1 + `mat_coal` ×1 | `recipe_home_bronze_bar` | `mat_bronze_bar` ×2 | base_furnace T1 | 3 | 1 |
| `mat_stone` ×3 + `mat_coal` ×1 | `recipe_home_brick`         | `mat_brick` ×4     | base_furnace T1  | 2    | 1   |
| `mat_stone` ×2 + `mat_coal` ×1 | `recipe_home_glass`         | `mat_glass` ×2     | base_furnace T1  | 3    | 1   |
| `mat_iron` ×2 + `mat_coal` ×2  | `recipe_home_steel`         | `mat_steel`        | base_furnace T2  | 5    | 6   |
| `mat_iron` ×2 + `mat_coal` ×1  | `recipe_steel` (town)       | `mat_steel`        | blacksmith       | —    | 6   |
| `mat_silver` ×3 + `mat_coal` ×1 | `recipe_home_silver_bar`   | `mat_silver_bar`   | base_furnace T2  | 4    | 7   |
| `mat_gold` ×3 + `mat_coal` ×2  | `recipe_home_gold_bar`      | `mat_gold_bar`     | base_furnace T2  | 5    | 9   |
| `mat_wood` ×2                  | `recipe_home_plank`          | `mat_plank` ×3     | base_sawmill T1  | 1    | 1   |
| `mat_coal` ×3 + `herb_marigold` ×2 | `recipe_ember_shard`    | `mat_ember_shard`  | enchanter (town) | —    | 8   |

### Observations

- **`mat_black_iron` and `mat_grave_iron`** have no smelting step — they are used raw in weapon/armour recipes. This is consistent: both are already "refined" lore-wise.
- **`mat_steel`** has two parallel recipes: town blacksmith (cheaper coal) and homestead furnace T2.
- **`mat_bronze_bar`** requires both `mat_copper` and `mat_tin`; tin is tier 2 but only found in over and mine zones, gating bronze behind mine access or quarry exploration.

## 5. Gem Usage Chains

Source: `items.ts` — `BASE_RECIPES` (jeweller, alchemy, enchanter).

| Gem            | Consumed by                                                        |
|----------------|--------------------------------------------------------------------|
| `gem_amethyst` | `trk_home_amethyst_ring` (jeweller T1), `cons_home_amethyst_tonic` (alchemy T1), `wpn_amethyst_staff` (enchanter) |
| `gem_sapphire` | `trk_home_sapphire_amulet` (jeweller T1), `arm_home_gold_circlet` (jeweller T2) |
| `gem_ruby`     | `trk_home_ruby_amulet` (jeweller T2), `arm_home_gold_circlet` (jeweller T2), `wpn_home_ruby_blade` (jeweller T2), `cons_home_ruby_elixir` (alchemy T2) |

Gems are recipe ingredients, not trade-only.

## 6. Vein Walls (One-Time Breaks)

Source: `mining.ts` — `VEINS`, `veinRefusal()`, `broken()`

| Vein id           | Zone   | Tier | Pick needed         | Key loot                                |
|-------------------|--------|------|---------------------|-----------------------------------------|
| `v_over_quarry`   | over   | 2    | Stone Pick          | `mat_copper` ×5, `mat_coal` ×3         |
| `v_king_cellar`   | kingdom| 3    | Copper Pick         | `mat_iron` ×5, `mat_coal` ×5           |
| `v_hunt_den`      | hunt   | 4    | Iron Pick           | `mat_steel` ×3, `mat_ember_shard` ×2   |
| `v_mire_vault`    | mire   | 6    | Fangbreaker Pickaxe | `mat_steel` ×5, `cons_greater_draught` ×2 |
| `v_waste_ossuary` | waste  | 7    | Soulbreaker Pickaxe | `mat_grave_iron` ×5, `cons_last_rites` ×2 |

State persists in `codex.mg`.

## 7. Recipe-Book Discovery

Source: `recipe-book.ts` — `learn()`, `known()`

Recipes auto-reveal when every ingredient has been held (bag, hand, or chest). Learnt keys persist in `codex.rc`. Smelting recipes will surface the moment a player picks up the last required raw ore.

## 8. Base-Station Gating

Source: `base-craft.ts` — `baseCraftLock()`

- Zone must be `"over"` (homestead).
- A station piece of `>= recipe.stationTier` within `BASE_STATION_REACH`.
- `recipeLevel(recipe) <= actor.level`.
- Single-player only (`BASE_SOLO_ONLY`).

## 9. Acceptance Criteria (E03/E04)

1. **AC-MINE:** Every ore tier 2–7 is minable by a pick of equal or higher tier; `seamDamage` > 0.
2. **AC-VEIN:** Each `VEINS` entry breakable once; `broken()` persists in `codex.mg`.
3. **AC-REFINE:** Every refining chain in §4 produces correct output at the listed station/tier/level.
4. **AC-PICK-LADDER:** A non-soulbound pick exists at tiers 2, 3, 4, 5, 6 (see §2). Tier 7 is soulbound-only (quest reward) — confirm intentional.
5. **AC-DISCOVER:** Picking up a new ore triggers `learn()`; `learntLine()` fires for newly visible recipes.
6. **AC-STORED:** `storedCount()` sums materials across all homestead chests for availability checks.
7. **AC-TERRAIN (PROPOSAL):** Seam respawn (`SEAM_RESPAWN_SECONDS = 150`) — terrain lane should animate node depletion and regrowth.

## 10. Open Questions for Primary Lane

1. Tier-7 non-soulbound pick: intentionally absent, or future content?
2. `mat_black_iron` / `mat_grave_iron` used raw — confirm no bar/ingot step is planned.
3. Seam regrowth: does the terrain lane need a visual state (depleted mesh → respawned mesh)?
4. `SEAM_REACH = 3` — confirm this is world-unit distance for interaction prompt.

---

*End of proposal.*
