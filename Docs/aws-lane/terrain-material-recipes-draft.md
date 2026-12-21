# Terrain Material Recipes — Draft

Supporting spec for the terrain implementation lane. Everything under **PROPOSAL**
is not yet in code; everything else is grounded in `web/src/game/data/items.ts` and
`web/src/game/systems/recipe-book.ts`.

---

## 1. Existing Stone / Ore / Earth Materials (items.ts)

| id | name | tier | rarity | stack |
|----|------|------|--------|-------|
| `mat_stone` | Field Stone | 0 | common | 99 |
| `mat_flint` | Flint | 0 | common | 99 |
| `mat_copper` | Copper | 3 | common | 99 |
| `mat_iron` | Iron | 4 | common | 99 |
| `mat_coal` | Coal | 3 | common | 99 |
| `mat_tin` | Tin Ore | 2 | common | 99 |
| `mat_silver` | Silver Ore | 4 | uncommon | 99 |
| `mat_gold` | Gold Ore | 5 | uncommon | 99 |
| `mat_black_iron` | Black Iron | 6 | rare | 99 |
| `mat_grave_iron` | Grave Iron | 7 | rare | 99 |
| `mat_brick` | Stone Brick | 2 | common | 99 |
| `mat_glass` | Glass Pane | 3 | common | 99 |

## 2. Existing Recipes Consuming Stone / Ore Materials

| recipe id | output | station | key inputs (stone/ore only) |
|-----------|--------|---------|-----------------------------|
| `recipe_home_brick` | `mat_brick` ×4 | `base_furnace` T1 | `mat_stone` ×3, `mat_coal` ×1 |
| `recipe_home_glass` | `mat_glass` ×2 | `base_furnace` T1 | `mat_stone` ×2, `mat_coal` ×1 |
| `recipe_home_bronze_bar` | `mat_bronze_bar` ×2 | `base_furnace` T1 | `mat_copper` ×3, `mat_tin` ×1, `mat_coal` ×1 |
| `recipe_home_steel` | `mat_steel` | `base_furnace` T2 | `mat_iron` ×2, `mat_coal` ×2 |
| `recipe_home_silver_bar` | `mat_silver_bar` | `base_furnace` T2 | `mat_silver` ×3, `mat_coal` ×1 |
| `recipe_home_gold_bar` | `mat_gold_bar` | `base_furnace` T2 | `mat_gold` ×3, `mat_coal` ×2 |
| `recipe_home_charcoal` | `mat_coal` | `base_furnace` T1 | `mat_wood` ×4 |
| `recipe_steel` | `mat_steel` | `blacksmith` | `mat_iron` ×2, `mat_coal` ×1 |
| `recipe_stone_pick` | `wpn_stone_pick` | `bench` | `mat_flint` ×3, `mat_stone` (none — uses `mat_wood`) |

Note: `recipe_stone_pick` uses `mat_flint` not `mat_stone`; `mat_stone` appears
only in `recipe_home_brick` and `recipe_home_glass`.

## 3. Recipe-Book Discovery (recipe-book.ts)

Recipes surface via `learn()` when every input id has been seen in inventory or
chests. The terrain lane can feed new `Learnable` entries with
`{ key: recipeId, needs: [inputIds] }` and they will appear automatically once
the player mines the right block.

---

## 4. PROPOSAL — Excavated-Terrain Refining Recipes

### 4a. Gap: missing item ids

The terrain lane will produce block drops that have no item id yet:

| proposed purpose | gap | notes |
|------------------|-----|-------|
| Raw excavated earth/clay | **no id** | Needed as a base dirt/clay mat |
| Sand | **no id** | Needed for mortar and glass alt path |
| Gravel | **no id** | Possible aggregate for foundations |
| Slate | **no id** | Decorative building stone |

These must be defined in `items.ts` before any recipe below can ship.

### 4b. Refining recipes (base_furnace)

All PROPOSAL. Tier gating follows existing furnace pattern (T1 ≤ tier 3, T2 ≤ tier 5).

| recipe id (proposed) | output | n | station | stationTier | level | inputs | tier |
|---|---|---|---|---|---|---|---|
| `recipe_home_cut_stone` | `mat_brick` | 2 | `base_furnace` | 1 | — | `mat_stone` ×2 | 2 |
| `recipe_home_reinforced_brick` | **gap: no id** | 1 | `base_furnace` | 2 | 6 | `mat_brick` ×4, `mat_iron` ×1 | 4 |

Balance: `recipe_home_cut_stone` is cheaper per brick than `recipe_home_brick`
(2 stone → 2 brick vs 3 stone + 1 coal → 4 brick) but yields fewer per craft,
keeping the coal path efficient for bulk.

### 4c. Building-component recipes (base_workbench / base_sawmill)

All PROPOSAL.

| recipe id (proposed) | output (proposed) | n | station | stationTier | level | inputs | tier |
|---|---|---|---|---|---|---|---|
| `recipe_home_stone_foundation` | **gap: no id** | 1 | `base_workbench` | 1 | — | `mat_brick` ×6, `mat_plank` ×2 | 2 |
| `recipe_home_stone_wall` | **gap: no id** | 2 | `base_workbench` | 1 | 3 | `mat_brick` ×4, `mat_plank` ×1 | 2 |
| `recipe_home_iron_frame` | **gap: no id** | 1 | `base_workbench` | 2 | 6 | `mat_iron` ×3, `mat_plank` ×2 | 4 |
| `recipe_home_glass_window` | **gap: no id** | 1 | `base_workbench` | 1 | 4 | `mat_glass` ×2, `mat_plank` ×1 | 3 |

### 4d. Block-placement recipes (hand / bench)

All PROPOSAL. These turn refined mats back into placeable blocks.

| recipe id (proposed) | output (proposed) | n | station | level | inputs |
|---|---|---|---|---|---|
| `recipe_place_brick_block` | **gap: no id** | 4 | `hand` | — | `mat_brick` ×1 |
| `recipe_place_glass_block` | **gap: no id** | 2 | `hand` | 3 | `mat_glass` ×1 |
| `recipe_place_wood_block` | **gap: no id** | 4 | `hand` | — | `mat_plank` ×1 |

---

## 5. Balance Notes (PROPOSAL)

1. **Tier gating**: excavated blocks should drop tier-0 mats (`mat_stone`, gap
   earth/clay). Refining raises tier; building pieces sit at tier 2-4 so a new
   player can build shelter before copper.
2. **Economy**: `mat_brick` already has a value of 2 (from `mat` helper). Building
   pieces that consume 4-6 bricks should value at 8-14 to stay under iron-tier gear.
3. **Recipe-book integration**: each proposed recipe is a `Learnable`; its `needs`
   array is the set of unique input ids. No new system code required.
4. **Station reuse**: all proposed recipes use existing `BaseStation` values
   (`base_furnace`, `base_workbench`, `base_sawmill`, `hand`). No new stations.
5. **Stack sizes**: building-component items should stack to 99 (same as mats) to
   support bulk placement.

## 6. Open Questions

- Should excavated dirt/clay be a single id or split by biome?
- Do placeable blocks need a separate `Kind` (e.g. `"block"`) or reuse `"mat"`?
- Should `pieceKey()` from `recipe-book.ts` namespace building pieces, or do
  placeable blocks live in the normal recipe list?
