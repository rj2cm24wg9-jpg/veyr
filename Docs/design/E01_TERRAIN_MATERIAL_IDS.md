# E01 — Terrain material IDs

**Audit base:** `31aa12855b96c6155d6d2f2217bc8afc8f75b57d` (V04), over main `cb866a3fe6b39af73717a909012827a72ee5b993`.
**Sources:** [Round 6 terrain specification](https://app.notion.com/p/43b9e6f3587b81269165cec548e31dd9), [E01 tracker](https://app.notion.com/p/43c9e6f3587b815dadbacb06d488e499), and the [E01 equipment audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/00459e12a2c387362d54d0d40306fc8bbce911aa/Docs/design/E01_EQUIPMENT_ID_AUDIT.md) (broader item and recipe cross-reference).

**Approved:** distinct collectable soil, sand, clay, stone, gravel and rock types; progressively stronger excavation tools; reuse for building, crafting and backfill; backpack or explicit overflow, never hidden deletion; protected cells deny edits without consumption. Current gathered resources and sealed finds are not a destructible terrain registry. The proposed engineering layers, mappings, IDs and tuning are not approved.

## Existing IDs and keys

The table separates **item IDs** (save and recipe references), **gather placement IDs**, and **seam family keys**. Worn surfaces and procedural terrain colours are not IDs a player can carry: `dirt` and `stone` are surface tags (`web/src/game/world/zone.ts:29`); quarry rock and gravel are painted surfaces (`web/src/game/world/zones/kingdom.ts:148,219–222`). No raw soil/dirt, sand, clay, gravel or distinct host-rock item was found in the web/SQL or C# item registries. The stone category has `mat_stone`, not a separate item for every visible rock.

Web gather IDs below expand inclusive numeric runs, e.g. `stone_0–2` means `stone_0`, `stone_1`, `stone_2`. Sources: `web/src/game/data/world.ts:127–169`, generated `web/server/seed.sql:771–858`, and `web/server/schema.sql:1343–1374`. Gather yields **one** item per debit, normally three uses before a 75-second replenishment window; iron has four. Tier 0 is hand-gatherable. The unpositioned starter nodes are checked by zone on the server; placed nodes are also checked for proximity.

| Category / existing item ID | Gather placement IDs; gate | Web item / SQL item row |
| --- | --- | --- |
| Flint, `mat_flint` | `flint_0–3`, `flint_h0`; hand | `items.ts:101`, `seed.sql:8` |
| Stone, `mat_stone` | `stone_0–2`, `stone_h0`, `stone_w0–1`; hand | `items.ts:103`, `seed.sql:10` |
| Coal (fuel), `mat_coal` | `coal_k0–3`, `coal_h0`; pick 3 | `items.ts:108`, `seed.sql:15` |
| Copper, `mat_copper` | `copper_0–3`; pick 2 | `items.ts:106`, `seed.sql:13` |
| Iron, `mat_iron` | `iron_0–1`; pick 4 + `seal_cookie`. `iron_k0–2`, `iron_h0`; pick 4, no node seal | `items.ts:107`, `seed.sql:14` |
| Black Iron, `mat_black_iron` | `blackiron_m0–2`, `blackiron_k0–1`; pick 6 | `items.ts:116`, `seed.sql:23` |
| Grave Iron, `mat_grave_iron` | `graveiron_w0–3`; pick 6; legacy display kind `blackiron`, **not** Black Iron yield | `items.ts:185`, `seed.sql:97` |
| Other gather keys, outside the substrate catalogue | `wood`, `fibre`, `wheat`, `marigold`, `rotcap`, `widowsveil`; `oak_0–2` and `ironwood_h0–2` also use kind `wood` | `world.ts:119,127–169` |

Path shorthand: `items.ts` and `world.ts` are under `web/src/game/data/`; `seed.sql` is under `web/server/`.

### Web seams and sealed finds

Placement keys are `seam_<zone>_<family>_<index>`, with index starting at 0 per field; the explicit position arrays are in `web/src/game/data/mining.ts:30–65`, and every expanded persisted key and coordinate is in `web/server/seed.sql:860–933` (72 placements). The family registry is `mining.ts:10–23`; the SQL source is generated from it, also represented in `web/server/migrations/GP-mining.sql`. Each entry below is **pick gate / hits / main yield** (not item grade). Non-stone seams also yield one `mat_stone`. Seams are per character, use strike receipts, and reset after 150 seconds when depleted (`mining.ts:27–28,67–74`; `schema.sql:1384–1457`). That behaviour is not shared cell excavation or replenishment of surrounding rock.

| Seam family | Saved yield ID | Gate / hits / quantity | Web item / SQL item row |
| --- | --- | --- | --- |
| `stone` | `mat_stone` | 2 / 3 / 3 | `items.ts:103`, `seed.sql:10` |
| `copper` | `mat_copper` | 2 / 4 / 3 | `items.ts:106`, `seed.sql:13` |
| `coal` | `mat_coal` | 3 / 4 / 3 | `items.ts:108`, `seed.sql:15` |
| `iron` | `mat_iron` | 4 / 5 / 3 | `items.ts:107`, `seed.sql:14` |
| `blackiron` | `mat_black_iron` | 6 / 6 / 2 | `items.ts:116`, `seed.sql:23` |
| `graveiron` | `mat_grave_iron` | 7 / 7 / 2 | `items.ts:185`, `seed.sql:97` |
| `tin` | `mat_tin` | 2 / 4 / 3 | `items.ts:207`, `seed.sql:116` |
| `amethyst` | `gem_amethyst` | 3 / 5 / 1 | `items.ts:210`, `seed.sql:119` |
| `silver` | `mat_silver` | 4 / 5 / 2 | `items.ts:208`, `seed.sql:117` |
| `gold` | `mat_gold` | 4 / 6 / 2 | `items.ts:209`, `seed.sql:118` |
| `sapphire` | `gem_sapphire` | 6 / 7 / 1 | `items.ts:211`, `seed.sql:120` |
| `ruby` | `gem_ruby` | 6 / 7 / 1 | `items.ts:212`, `seed.sql:121` |

Separately, `v_over_quarry`, `v_king_cellar`, `v_hunt_den`, `v_mire_vault` and `v_waste_ossuary` are sealed-find IDs: gates 2/3/4/6/7; their terrain-related caches pay respectively copper+coal (5+3), iron+coal (5+5), steel+ember shard (3+2), steel (5), grave iron (5), with other loot in the definition. They are single-player finds, not additional ore/rock types or rows in the shared SQL cache seed (`mining.ts:1–5,104–112`).

### C# / Unity catalogue

Sources below are line numbers in `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs`. Node yield defaults to one (`Defs.cs:45–52`); `ToolTier` names are **not** numeric web-equivalent gates (`Enums.cs:42` onward). The sim checks both seal and tool tier before attempting the inventory add (`Packages/com.veyrmarch.sim/Runtime/InventoryCraft.cs:195–225`).

| C# node key | Item ID | Tool and seal | Item / node lines |
| --- | --- | --- | --- |
| `node_flint` | `mat_flint` | Hand | 104 / 282 |
| `node_stone` | `mat_stone` | Hand | 105 / 283 |
| `node_copper` | `mat_copper` | Stone | 109 / 286 |
| `node_iron` | `mat_iron` | Cookie + `seal_cookie` | 110 / 287 |
| `node_froststeel` | `mat_froststeel` | Frostbite + `seal_wyrm` | 113 / 288 |
| `node_mire` | `mat_mire_crystal` | Rotbreaker + `seal_mire` | 114 / 289 |
| `node_grave` | `mat_grave_iron` | Soulbreaker + `seal_grave` | 115 / 290 |
| `node_sun` | `mat_sunstone` | Sunbreaker + `seal_pharaoh` | 116 / 291 |
| `node_infernal` | `mat_infernal` | Magma + `seal_titan` | 117 / 292 |
| `node_abyssal` | `mat_abyssal` | Abyssal + `seal_queen` | 118 / 293 |
| `node_celestium` | `mat_celestium` | Starforged + `seal_guardian` | 119 / 294 |

`node_wood`, `node_fibre` and `node_bone` are the remaining C# nodes (281, 284–285). `mat_voidstone_shard` is a legacy item (120), not a node or generic rock. Web coal, tin, silver, gold, black iron and the three gem seams are not C# gather nodes; the six C#-only ore IDs above are not silently ported to web. Treat ambiguous Froststeel as an existing named node yield; its ore/alloy classification is still a decision.

### Existing recipes and compatibility

- Starter tools: `recipe_stone_knife` and `recipe_stone_pick` consume flint, not `mat_stone`. `recipe_copper_pick` consumes the Stone Pick; `recipe_iron_pick` and `recipe_steel` use iron. See `items.ts:364–381`, `seed.sql:198–218,290–331` and C# `SliceCatalog.cs:229–275`. Matching recipe names/IDs do not imply identical station, ingredients or gates (e.g. `recipe_iron_sword`).
- `recipe_home_charcoal` yields `mat_coal`; coal and charcoal are not distinguishable as inventory IDs today. `recipe_home_brick` makes `mat_brick`, and `recipe_home_glass` makes `mat_glass`; both consume `mat_stone` and coal today, not clay or sand. `recipe_home_bronze_bar`, `recipe_home_steel`, `recipe_home_silver_bar` and `recipe_home_gold_bar` produce `mat_bronze_bar`, `mat_steel`, `mat_silver_bar` and `mat_gold_bar`. These processed outputs and `mat_ember_shard` are not raw ores. See `items.ts:109,250–254,306–312`, `seed.sql:149–152,1089–1207`.
- The remaining published recipe IDs and ingredients are indexed by the existing equipment audit and by the canonical `RECIPES` and `BASE_RECIPES` arrays (`items.ts:294–440`; SQL `vm_recipes`/`vm_recipe_inputs`, `vm_home_recipes`/`vm_home_recipe_inputs` in the seed). Stone already pays for some homestead pieces (`web/src/game/systems/homestead.ts:34–36,156`); neither construction costs nor crafted pieces are voxel placement/backfill.
- Preserve all legacy item, recipe, node, seam, cache and seal IDs; never rewrite inventory, equipped or saved hotbar references to change presentation. If approved, aliases belong at the **terrain lookup** boundary, not in persisted item records. Do not infer a collectible from a styling tag (`dirt` is not a collectible alias today), and do not collapse `mat_flint` or individual ores into the six substrate categories. Do not turn existing glass/brick recipes into sand/clay requirements until a migration-free progression plan is approved.
- Keep host-cell material, ore overlay, yield item, pick gate, item tier, and recipe level separate. For example copper is item tier 3 but requires pick 2, Grave Iron has web node gate 6/seam gate 7, and C# iron always checks its seal. Web save item references have an SQL foreign key (`schema.sql:68`); seam state references the placement ID (`schema.sql:1384–1390`). A future W03 versioned material lookup should retain unknown IDs for recovery/quarantine rather than deleting inventory or remapping old world geometry; compatibility needs a copied-save and rollback test before adoption.

## PROPOSAL — for Charlie's approval

Illustrative IDs and relative tuning only. `terrain_*` are proposed cell material keys, **not** item IDs. L0 means surface cover; L1 is the first proposed underground layer. Hardness/tool-power bands and typical depth are relative placeholders, not final meters, recipe levels, existing picks or boss gates. New collectible IDs are not registered. Use `mat_stone` unchanged for loose stone. Preserve flint as a separate special drop and each legacy seam ore as its own deposit overlay.

| Family | Candidate cell → item ID | Hardness / minimum power; typical yield | Rarity / gate | Depth / host | Regeneration | Place/backfill and candidate use |
| --- | --- | --- | --- | --- | --- | --- |
| Soil | `terrain_soil_topsoil` → `mat_soil` (new) | 1 / 0 hand; 1 | Common; no progression gate | L0–upper L1; surface cap/compacted earth | No passive void refill; remaining native deposits only if enabled | Yes; garden/landscaping, bulk fill |
| Sand | `terrain_sand_loose` → `mat_sand` (new) | 1 / 0 hand; 1 | Common locally; no progression gate | L0–upper L1; bank or loose sediment | Same | Yes; fill or later additive glass recipe |
| Clay | `terrain_clay_bank` → `mat_clay` (new) | 2 / 1 starter digging tool; 1 | Uncommon; tool only | Lower L0–L1; fine sediment pocket | Slow in remaining native pockets if enabled | Yes; compacted fill or later additive fired-clay recipe |
| Stone | `terrain_stone_loose` → existing `mat_stone` | 1 / 0 hand; 1 on loose surface pickup | Common; no progression gate | L0–L1; loose cobbles/shallow rubble | Keep old node/seam timers; new cells never refill voids | Yes; existing crafts plus proposed fill |
| Gravel | `terrain_gravel_loose` → `mat_gravel` (new) | 1 / 0 hand; 1 | Common locally; no progression gate | L0–L1; banks and quarry spoil | Same as soil | Yes; drainage/path texture or bulk fill |
| Rock | `terrain_rock_compact` → `mat_rock` (new) | 3 / 2 basic pick; 1 | Common in host band; harder subtypes need later approved gates | L1 and deeper, depending on host rock; not an approved layer assignment | No host block replenishment into excavated space | Yes; structural fill; candidate later stone processing |

Treat common substrate as a stratum rather than a vein; reserve vein size, host compatibility, rarity and refresh eligibility for ore overlays. Keep a normally accessible route to the first qualifying tool, deny protected edits before yield/debit, never regenerate into tunnels/builds, and do not let placed material regenerate into more yield than was placed. Later hardness variants, gating, ranges, yields, recipes and asset choice require approval separately.

## Drive-first: future references only

Listed the [vault](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe), its [Textures and PBR folder](https://drive.google.com/drive/folders/1U5Z-CkB--DGbiMKRfPDlMW2jufe3XDCN), and [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB). The connector truncated the 6,053,051-byte [master CSV](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view) during download; the readable prefix did not contain matching licensed terrain textures. Matches below come from filename search plus the complete [texture catalogue](https://drive.google.com/file/d/1oPgC_DDUxt8fMQNB10IKmuHwMTc8pacK/view) where stated. The [texture licence note](https://drive.google.com/file/d/1V6VQhBLCtaOY-PIxmxlI1OkHpLAKdf_k/view) distinguishes downloadable maps from site previews.

| Candidate use | Drive file | Per-file evidence |
| --- | --- | --- |
| Soil / wet-cut earth | [polyhaven_brown_mud_02_1k.zip](https://drive.google.com/file/d/1L6uNfK2nn_MS-exIUlEHkwRQcIKtgt9g/view) | CC0 1.0, texture catalogue |
| Sand | [polyhaven_damp_sand_1k.zip](https://drive.google.com/file/d/188l91_UaANTI6AkKffZWMPOsgxz5O4gK/view) | CC0 1.0, texture catalogue |
| Fired clay, not a natural clay bank | [polyhaven_clay_roof_tiles_02_1k.zip](https://drive.google.com/file/d/1QNM9bYZlbMzjyQly2PhUBW1p_jNXvj8P/view) | CC0 1.0, texture catalogue |
| Stone paving | [polyhaven_cobblestone_floor_03_2k.zip](https://drive.google.com/file/d/1zpxA_qbOrU1ZIMEGBYLqQJFJGSb4_yzm/view) | CC0 1.0, texture catalogue |
| Host rock | [ambientcg_Rock036_1K.zip](https://drive.google.com/file/d/1Mq-C4hUwaaO2O9T0skHtOirLA0vYFKlC/view) | CC0 1.0, texture catalogue |
| Gravel ground | [polyhaven_gravel_ground_01_1k.zip](https://drive.google.com/file/d/1ivJ4EM3in7eixz7J6RqIesHSy-qwOb7D/view) | [Source licence is CC0](https://polyhaven.com/license); exact catalogue row not verified |
| Gravel footstep, not a mining impact | [footsteps_gravel_sardin_0085.mp3](https://drive.google.com/file/d/1oh6Vby0jttazW4qOdfSjhR-OkEWNzHSa/view) | Exact catalogue licence not verified; hold for verification |

No verified natural-clay texture or excavation sound was selected. No texture/model/audio asset was downloaded or used, and no 3D tooling was needed.
