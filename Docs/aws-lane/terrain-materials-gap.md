# Terrain Materials – Gap Analysis

Transfer doc for the primary (terrain) lane.
Grounded in the read-only sources listed plus `web/src/game/data/items.ts`; nothing invented.

---

## 1. Existing material/ore ids relevant to terrain

### 1a. Ores (mineable seams)

Source: `web/src/game/data/mining.ts` — `ORES` constant.

| ORES key | item id | tier | yield | notes |
|---|---|---|---|---|
| `stone` | `mat_stone` | 2 | 3 | Only earth-type ore. Also a bonus drop from every non-stone seam (`seamDrops`). |
| `copper` | `mat_copper` | 2 | 3 | Metal ore. |
| `coal` | `mat_coal` | 3 | 3 | Fuel / metal ore. |
| `iron` | `mat_iron` | 4 | 3 | Metal ore. |
| `tin` | `mat_tin` | 2 | 3 | Metal ore (deep). |
| `blackiron` | `mat_black_iron` | 6 | 2 | Metal ore. |
| `graveiron` | `mat_grave_iron` | 7 | 2 | Metal ore. |
| `silver` | `mat_silver` | 4 | 2 | Precious metal (deep). |
| `gold` | `mat_gold` | 4 | 2 | Precious metal (deep). |
| `amethyst` | `gem_amethyst` | 3 | 1 | Gem. |
| `sapphire` | `gem_sapphire` | 6 | 1 | Gem. |
| `ruby` | `gem_ruby` | 6 | 1 | Gem. |

### 1b. Inventory materials adjacent to terrain

Source: `web/src/game/data/items.ts` — `LIST` and `BASE_ITEMS` arrays.

| id | name | value | tier | Defined in | notes |
|---|---|---|---|---|---|
| `mat_stone` | Stone | 1 | 0 | `LIST` via `mat()` | stack 99. `DESCRIPTIONS`: "Field stone." |
| `mat_brick` | Stone Brick | 2 | 2 | `BASE_ITEMS` via `mat()` | Refined from `mat_stone`. |
| `mat_glass` | Glass Pane | 4 | 3 | `BASE_ITEMS` via `mat()` | Refined from `mat_stone`. |
| `mat_plank` | Oak Plank | 2 | 1 | `BASE_ITEMS` via `mat()` | Refined from `mat_wood`. |
| `mat_wood` | Wood | 1 | 0 | `LIST` via `mat()` | "Seasoned limb wood." |
| `mat_flint` | Flint | 1 | 0 | `LIST` via `mat()` | "Creek flint." |

### 1c. Existing refining recipes that touch earth materials

Source: `web/src/game/data/items.ts` — `BASE_RECIPES` array.

| recipe id | output | n | station | inputs | notes |
|---|---|---|---|---|---|
| `recipe_home_brick` | `mat_brick` | 4 | `base_furnace` | `mat_stone` ×3, `mat_coal` ×1 | Stone → brick. |
| `recipe_home_glass` | `mat_glass` | 2 | `base_furnace` | `mat_stone` ×2, `mat_coal` ×1 | Stone → glass. |
| `recipe_home_plank` | `mat_plank` | 3 | `base_sawmill` | `mat_wood` ×2 | Wood → plank. |
| `recipe_home_charcoal` | `mat_coal` | 1 | `base_furnace` | `mat_wood` ×4 | Wood → coal. |

Both brick and glass derive from `mat_stone` — **not** from sand or clay.

### 1d. Render materials

Source: `web/src/game/engine/materials.ts` — `makeMaterials()`.

| Mats key | Terrain-relevant? | notes |
|---|---|---|
| `stone` | ✔ | `stoneTex("bone")` — bone-coloured stone. |
| `stoneGrey` | ✔ | `stoneTex("grey")`. |
| `stoneDark` | ✔ | `stoneTex("dark")`. |
| `flagstone` | ✔ | `flagstoneTex()` — cut stone paving. |
| `flat` | maybe | Untextured roughness-1 surface. |
| `grass` | ✔ | Vertex-coloured windy grass. |
| `planks` / `planksDark` | indirect | Processed wood, not raw earth. |

### 1e. Recipe-book system

Source: `web/src/game/systems/recipe-book.ts`.

| Symbol | Relevance |
|---|---|
| `Learnable` type (`{ key, needs }`) | Any new terrain-material recipe must satisfy this shape. |
| `pieceKey(kind)` → `"piece:" + kind` | Building pieces share the recipe list. Terrain blocks placed back into the world would use this convention. |
| `learn(codex, entries, has)` | Discovery gated on having held every ingredient. `has` must resolve new terrain item ids. |
| `known(codex, e)` | Returns true when `e.needs` is empty or `codex.rc` includes `e.key`. |

---

## 2. Categories missing for destructible terrain

The current data covers **hard-rock mining** (ores, gems, stone). Destructible terrain (diggable surface, soft ground, riverbeds, etc.) needs material categories that do not exist anywhere in the provided files.

### 2a. Refined materials that DO already exist

See §1c. `mat_brick`, `mat_glass`, `mat_plank` are already defined and have recipes. Any terrain proposals must not collide with these ids.

### 2b. Terrain-type materials that are MISSING

Searched all of `LIST`, `BASE_ITEMS`, `ORES`, `SEAMS`, `VEINS` — none of the following ids exist:

| Category | Needed for | Existing id | Status |
|---|---|---|---|
| **Dirt / earth** | Digging topsoil, filling holes | — | **MISSING** |
| **Sand** | Beach/desert excavation, alternative glass path | — | **MISSING** |
| **Gravel** | Road beds, coarse fill | — | **MISSING** |
| **Clay** | Pottery, alternative brick path, mortar | — | **MISSING** |
| **Mud** | Mire-zone terrain, adobe | — | **MISSING** |
| **Peat** | Mire fuel source | — | **MISSING** |
| **Stone (placeable block)** | Re-placing excavated stone into world | `mat_stone` exists as inventory item; no `pieceKey` entry found | **PARTIAL** |
| **Render materials for above** | Shader/texture in `Mats` | Only hard-stone variants exist in `makeMaterials()` | **MISSING** |
| **Terrain refining recipes** | e.g. clay → brick, sand → glass as alternatives | Brick/glass recipes exist but use `mat_stone`, not terrain-specific inputs | **MISSING** |

---

## 3. Proposals (do not exist yet)

### 3a. Proposed inventory material ids

Following the `mat()` helper pattern in `items.ts`:

| Proposed id | name | value | tier | stack | notes |
|---|---|---|---|---|---|
| `mat_dirt` | Dirt | 1 | 0 | 99 | Lowest-tier, no pick required or tier-0 shovel. |
| `mat_sand` | Sand | 1 | 0 | 99 | Beach/riverbed. |
| `mat_gravel` | Gravel | 1 | 0 | 99 | Mixed with stone near quarries. |
| `mat_clay` | Clay | 1 | 0 | 99 | River banks, mire edges. |
| `mat_mud` | Mud | 1 | 0 | 99 | Mire-zone specific. |
| `mat_peat` | Peat | 2 | 1 | 99 | Mire-zone, burnable. |

These would be added to `LIST` in `items.ts` so `PLAY_ITEMS` includes them and any inventory-check backing `has()` can find them.

### 3b. Proposed render materials (for `makeMaterials()`)

| Proposed Mats key | Texture source | notes |
|---|---|---|
| `dirt` | New canvas tex or recoloured `flat` | Brown, high roughness (~0.95). |
| `sand` | New canvas tex | Warm tan, roughness ~0.95. |
| `gravel` | Variant of `stoneTex` | Speckled, small scale. |
| `clay` | New canvas tex | Grey-orange, smooth (~0.88). |
| `mud` | New canvas tex | Dark brown, very high roughness (~0.98). |

### 3c. Proposed placement / building-piece keys

Using the existing `pieceKey()` convention from `recipe-book.ts`:

| Proposed piece key | Ingredient | notes |
|---|---|---|
| `piece:dirt_block` | `mat_dirt` | Fill terrain holes. |
| `piece:sand_block` | `mat_sand` | — |
| `piece:gravel_block` | `mat_gravel` | — |
| `piece:clay_brick` | `mat_clay` (refined) | Requires furnace recipe. |
| `piece:stone_block` | `mat_stone` | Already an item; needs `pieceKey` entry only. |

### 3d. Proposed refining recipes (Learnable entries)

Existing recipes `recipe_home_brick` and `recipe_home_glass` (in `BASE_RECIPES`, `items.ts`) both consume `mat_stone`. The proposals below are **alternative paths** using terrain-specific inputs, outputting the same existing item ids.

| Proposed key | needs (ingredients) | Output (existing id) | Station | notes |
|---|---|---|---|---|
| `recipe_home_clay_brick` | `mat_clay` ×3 | `mat_brick` | `base_furnace` | Alt path to existing `mat_brick`. |
| `recipe_home_sand_glass` | `mat_sand` ×4, `mat_coal` ×1 | `mat_glass` | `base_furnace` | Alt path to existing `mat_glass`. |
| `recipe_home_mortar` | `mat_clay` ×1, `mat_sand` ×1, `mat_stone` ×1 | `mat_mortar` (NEW) | `base_workbench` | New output id required. |
| `recipe_home_peat_charcoal` | `mat_peat` ×3 | `mat_coal` (existing) | `base_furnace` | Alt fuel path to existing `mat_coal`. |

---

## 4. Integration notes for primary lane

1. **Tool gating**: `seamDamage()` in `mining.ts` gates on `pickTier >= ORES[ore].tier`. Soft terrain (dirt/sand/clay) should either bypass this (tier 0 / bare hands) or introduce a parallel shovel-tier check. The `pickFor()` helper would need a shovel equivalent.
2. **Respawn**: `SEAM_RESPAWN_SECONDS` (150 s) governs ore seams. Terrain digs are presumably permanent (voxel removal) — confirm whether any respawn applies.
3. **Recipe discovery**: `learn()` fires when all `needs` ids pass the `has()` predicate. New terrain materials must appear in `ITEMS` or `BASE_ITEMS` (`items.ts`) so that `PLAY_ITEMS` includes them and any inventory-check backing `has()` can find them.
4. **Vein system**: `VEINS` in `mining.ts` are one-time finds behind breakable walls (`broken()` / `codex.mg`). Destructible terrain is a different mechanic (repeatable, volumetric). Keep the two systems separate.
5. **Mats lifetime**: All entries in `makeMaterials()` are singletons shared across the scene. New terrain materials should follow the same pattern (vertex-coloured, single shared `MeshStandardMaterial`).
6. **Item registration**: The `mat()` helper in `items.ts` produces `ItemDef` with `kind: "mat"`. New terrain materials should use the same helper and be added to `LIST` so they appear in `PLAY_ITEMS` (the merged `ITEMS` + `BASE_ITEMS` dict).
7. **Existing charcoal recipe**: `recipe_home_charcoal` already converts `mat_wood` ×4 → `mat_coal` at `base_furnace`. A peat→coal recipe would be a second fuel path, not a replacement.
