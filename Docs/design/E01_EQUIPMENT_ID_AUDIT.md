# E01 / Gate A — Equipment ID audit

**Snapshot:** `cb866a3fe6b39af73717a909012827a72ee5b993` (`origin/main`), 20 December 2026. **Scope:** checked-in definitions and references, not deployed data, migration state, real saves, or gameplay balance. This audit changes no IDs, stats, recipes, gates, assets, or save formats.

## Assets and Drive

This documentation-only audit did not create or use any assets, including models, textures, icons, or audio. On 20 December 2026, unauthenticated requests from this environment to the [Master Asset Library vault](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe), [folder 18 — Ready](https://drive.google.com/drive/folders/1TvWlJyZGfxyC13mCFuLyz2vD_3sAPLsk), and [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB) all returned HTTP 302 to Google sign-in. The vault's `START_HERE_FOR_CLAUDE.md` and master catalogue were not consulted; no files were needed for this audit.

Before creating assets for any proposed tier, start with the vault's onboarding file and catalogue, search Ready and Meshy stuff for suitable existing assets, and verify the licence per file. Meshy files are CC BY 4.0 and require attribution, not CC0. Quaternius is generally QAL v1.0; the verified CC0 exception is the Medieval Weapons pack. Record exact Drive file links and licence/attribution in branch notes; return findings and new assets to the private vault without sharing them publicly.

## Approved facts vs proposals

- **Approved direction:** 15 equipment tiers; 50+ mineable ores, 60+ armour sets, 250+ weapons, 60+ tools, and 2,000+ obtainable items. Preserve existing IDs, saves, and story progression. Main bosses follow a strict order; Stevie is permanently last (boss 15), with exclusive rewards only after his defeat. No reward needed to defeat the boss that grants it.
- **Equipment-plan graph used for this audit:** natural and boss-unlocked deposits; tier N's **gated** deposits require boss N−1, and boss N is the tier exit. Tier 1 has no preceding boss. Alloys and boss drops are not ores. The reference catalogue proposes four distinct deposits, four tool roles, three craftable armour sets, and twelve crafted weapon variants per tier. These are planning targets for measuring gaps, not approved per-tier catalogue minima.
- **Unapproved:** the plan's detailed 15-tier table (region assignments, ore and set candidates, pick milestones, and hour bands), the mappings and gap names below, item/stat changes, and exact main-boss identities and order before Stevie. The labels in the proposed columns are not changes to saved item data or the current game.

References: [command centre](https://app.notion.com/p/43b9e6f3587b8110877afa6634dd9f60), [equipment progression plan](https://app.notion.com/p/43b9e6f3587b8178bd6fdac20da05c67), [equipment / crafting spec 03 (E01)](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b), and [19 December approved decisions](https://app.notion.com/p/43b9e6f3587b81cd8dc9d69e1328f62d).

## Method and counts

Evaluated the web runtime exports (`ITEMS`, `BASE_ITEMS`, `PLAY_ITEMS`, `ORES`, recipes, loot and other item consumers), then compiled and enumerated the native `ContentCatalog.Slice()` using the same package sources as the simulation and Unity. Matched item IDs to original definitions, expanding five-piece armour helpers to concrete IDs. Compared checked-in SQL `vm_item_defs` rows to the evaluated web data field by field. Checked item references in recipes, gather/mining nodes, loot, caches, finds, boss and quest rewards, shops and trades where applicable. Supplemented those checks with a tracked-source search for undeclared item-like keys. SQL filenames in the inventory indicate source presence, not application to a live server.

- Unique item definition IDs: **232**; 25 shared between web and C#; 159 web-only; 48 C#-only.
- Exclusive audit kinds (all IDs): armour: 68; consumable: 21; ingot: 4; material: 34; ore: 13; other: 20; tool: 18; weapon: 54.
- Web: 132 ITEMS + 52 BASE_ITEMS = 184 PLAY_ITEMS (armour: 63; coin: 1; consumable: 21; key: 3; mat: 40; trinket: 1; weapon: 55); 12 separate seam keys, not additional items.
- C#/Unity shared slice: 73 (Armour: 12; Consumable: 1; Key: 9; Material: 20; Quest: 3; Tool: 10; Weapon: 18); 14 separate gather/mining node keys. SliceCatalog 60; ExtendedCatalog 13.
- web/server/fixtures/v1-seed.sql: 21 item rows (armour: 2; consumable: 1; key: 1; mat: 8; weapon: 9).
- web/server/migrations/GP-homesteads.sql: 52 item rows (armour: 26; consumable: 8; mat: 6; weapon: 12).
- web/server/migrations/GP-mining.sql: 12 item rows (mat: 12).
- web/server/migrations/STEVIE-01.sql: 2 item rows (consumable: 1; weapon: 1).
- web/server/seed.sql: 184 item rows (armour: 63; coin: 1; consumable: 21; key: 3; mat: 40; trinket: 1; weapon: 55).

The Notion reference's **12 existing ores** matches the size of the **web** `ORES` registry: 7 strict ores (copper, tin, iron, silver, gold, Black Iron, Grave Iron), plus stone, coal and three gemstones. Native has nine strict mineable materials: copper, iron and Grave Iron are shared, and six are native-only (Froststeel, Mire Crystal, Sunstone, Infernal Ore, Abyssal Crystal and Celestium). The cross-runtime strict subtotal is therefore **7 + 9 − 3 = 13**, not 12 new or 13 obtainable in the browser. Native Froststeel and the crystals count because dedicated nodes yield them directly; if Charlie classifies them differently, the target credit changes, not their IDs. `mat_coal` is fuel and can also be crafted as Charcoal; `mat_steel` and the three bars are refined items. Voidstone, Cookie Brass and boss trophies have no qualifying deposit here. The bonus stone from seam drops is not an additional ore.

Audit kinds are mutually exclusive: ore/ingot are narrower than native material kinds. Picks, drills and the gathering-first Stone Hatchet count as tools; other axes remain counted as weapons but can also be used for web gathering. Armour includes off-hand shields, while trinkets, keys, currency, quest kits and the fists fallback go in **other**. The gap table counts shields towards the Notion weapon-family plan, not twice within that table. Asset identifiers, slot names, modifiers, stack instance IDs and construction placement IDs are not additional item definitions.

## Existing gates, conflicts and aliases

| Issue | What the repo does today | Gate A handling |
| --- | --- | --- |
| Same numbers, different World rules | Web item `tier` is 0–7, web seams and legacy nodes have separate pick gates. Web picks/axes use the highest qualifying carried item (`Game.ts:1770–1785`); C# gathering checks the equipped item's `ToolTier` and a node seal (`InventoryCraft.cs:197–225`). C# `ToolTier` runs None 0 → Hand 1 → Stone 2 → Copper 3 → Cookie 4 → Royal 5 → Frostbite 6 → Rotbreaker 7 → Soulbreaker 8 → Sunbreaker 9 → Magma 10 → Abyssal 11 → Starforged 12 (`Enums.cs:42–57`). | Do not translate gate integers into new tier numbers. Keep character recipe level (`L`), homestead station tier (`S`), C# skill rank, item tier and harvest gates separate. |
| Same ore ID, different gates | `mat_copper` is web item T3, picked at seam T2, native item None and node Stone. `mat_gold` is web item T5 / seam T4; Sapphire is item T5 / seam T6. Web `mat_grave_iron` is item T7, seam T7, legacy Wasteland nodes T6; native node Soulbreaker + `seal_grave`. The Overworld's web iron nodes require `seal_cookie` and T4; iron seams use T4 without that node seal. C# iron requires Cookie + `seal_cookie`. | Map each deposit ID once and keep every access rule visible. Do not infer equivalent solo, realm and native availability. |
| Same ID, different values or native kinds | `wpn_iron_sword`: web damage 19/T4 vs C# damage 20/Royal. `wpn_smacko`: 28/T5 vs 18/Cookie. `wpn_grave_blade`: 52/greatsword vs 30/sword. `cons_bandage`: heal 28 vs 15. `arm_hunter_hands`: Bone-Studded Bracers DEF 2 vs Hunter Wraps DEF 1. `arm_cloth`: Village Wool vs Cloth. `wpn_stone_pick` is a web weapon and C# tool, while `wpn_cookie_pick` is declared a weapon in both but meets web pick-moveset semantics. All 25 shared rows retain both versions below. | Preserve both authored definitions; review balance and semantics separately from placement. |
| Same label, different IDs | `wpn_soulbreaker_pick` (web) / `wpn_soulbreaker` (native) are both Soulbreaker Pickaxe. Native `mat_voidstone_shard` / `mat_voidstone` both display Voidstone; the latter is a soulbound Finster reward. The current recipes also use Charcoal as a recipe name yielding `mat_coal`, not a separate item. | Keep stored IDs. If a consolidated lookup is needed later, propose scoped display/lookup aliases with collision rules and save regression tests. Do not alias the two Voidstone definitions as interchangeable. No aliases installed here. |
| Current SQL vs history | Current seed matches all 184 web item IDs and all 14 serialized fields. All three migration subsets match on those fields. V1 fixture deliberately retains older values on four rows; see appendix. SQL doesn't store every client-only stat. | Leave historical fixtures, save formats and migrations alone. Don't use v1 stats as the current source. |
| Separate native content lives under `Packages/` | Unity's `SessionDriver.CreateLocal` calls `LocalSession.Start`, which defaults to `ContentCatalog.Slice()`. `sim/Veyr.Content/Veyr.Content.csproj` compiles the same source files. No independent item catalogue was found under `Assets/_Project` or `sim/`. | Count native item IDs once, not once per consumer. |

## Proposed dependency shape and per-tier gaps

**Read this as a graph to validate, not an implementation.** On each tier, obtain an entry tool from hand-gathered or prior-tier materials, mine natural deposits, then (from tier 2) verify the prior boss completion before opening that tier's gated branch. Refine and craft a usable loadout to exit via the current tier boss. Keep natural branches available without making gated ore or one-time rewards mandatory for pre-boss entry tools, repeat repairs, or consumables. For tiers 1–2, audit hand gathering → Stone Pick → copper/tin → bronze refining → Bronze Pick → iron access and the exit gate first. Current web coal/charcoal, ore loot and node alternatives should be tested, not assumed equivalent.

**Counting.** Availability here means a definition or a corresponding recipe exists, not that a player can reach it in a tier or in both runtimes. Existing five-piece families count if all five slots have IDs; “crafted” requires a recipe for every piece. Black Knight is a complete reward set, not craftable; the native Hunter/Knight lines lack feet. Existing weapons include rewards and shields; “crafted” counts unique craftable output IDs and includes craftable off-hand shields. A tier may have several picks but only one mining role; tool gaps count missing distinct roles (mining, gathering axe, excavation, specialist). For example, the native Magma Drill is presently a mining tool, not evidence of a separate excavation role. The inventory also keeps locale-neutral numeric and enum tiers separate from these placements.

| Proposed tier | Mapped IDs | Ores: have / missing | Tools: IDs / role coverage / missing roles | Five-piece sets: total / crafted / missing crafted | Weapons incl. shields: total / crafted / missing crafted | Entry pick and boss-gate gaps |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 30 | 2 / 2 | 3 / 2 / 2 | 1 / 1 / 2 | 9 / 8 / 4 | Stone Pick → Copper Pick from Tier 1 materials. Test hand-gather and before/after boss 1 routes. |
| 2 | 40 | 1 / 3 | 3 / 1 / 3 | 2 / 2 / 1 | 14 / 13 / 0 | Bronze Pick needs surface copper/tin and coal. Prove charcoal access without gated coal; verify Cookie’s existing iron route and boss 1 choice. |
| 3 | 48 | 2 / 2 | 1 / 1 / 3 | 4 / 4 / 0 | 13 / 11 / 1 | Iron Pick currently consumes iron. Prove Tier 2 iron reachable first (native Cookie Pick and web seams are different routes). |
| 4 | 22 | 1 / 3 | 3 / 1 / 3 | 1 / 0 / 3 | 7 / 5 / 7 | Steel Pick exists but web Black Iron needs tier 6; Fangbreaker crafting and loot routes need reconciliation. Don’t rely on the Black Iron Pick to mine its own inputs. |
| 5 | 14 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 6 / 5 / 7 | No Cobalt Pick. Native Frost Wyrm awards the pick and seal for Froststeel; confirm an entry route before linking it to a new boss slot. |
| 6 | 4 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 1 / 0 / 12 | No Mithril Pick. Sunbreaker is a native boss reward and already gates Sunstone; Deep Copper needs a distinct resource design or should reuse copper without counting twice. |
| 7 | 20 | 1 / 3 | 2 / 1 / 3 | 1 / 1 / 2 | 7 / 6 / 6 | No Adamant Pick. Soulbreaker is a Grave King reward in both catalogues; do not require its gated ore to defeat that boss. Verify the web tier-6 legacy route separately. |
| 8 | 4 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 1 / 0 / 12 | No Orichalcum Pick. Rotbreaker and the Mire seal come from the same boss; native Mire story order differs from this proposed placement. |
| 9 | 0 | 0 / 4 | 0 / 0 / 4 | 0 / 0 / 3 | 0 / 0 / 12 | No Shadow Pick or matching node gate. Establish an earlier-material entry tool. |
| 10 | 4 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 1 / 0 / 12 | Magma Drill is a native reward, not a heat-resistant entry pick. Native drill and seal both gate Infernal Ore. |
| 11 | 4 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 1 / 0 / 12 | No Runic Drill. Native Abyssal Drill and seal come from the Drowned Queen; prove a pre-boss route in the proposed graph. |
| 12 | 0 | 0 / 4 | 0 / 0 / 4 | 0 / 0 / 3 | 0 / 0 / 12 | No Runic Excavator or matching node gate. |
| 13 | 4 | 0 / 4 | 0 / 0 / 4 | 0 / 0 / 3 | 1 / 0 / 12 | No Void Pick. Voidstone reward/shard IDs are not nodes; Void Ore must not be counted as either existing item. |
| 14 | 4 | 1 / 3 | 1 / 1 / 3 | 0 / 0 / 3 | 1 / 0 / 12 | Starforged Pickaxe is not a Celestial Drill. Celestium’s native seal is a boss reward; resolve the entry tool before any gate. |
| 15 | 1 | 0 / 4 | 0 / 0 / 4 | 0 / 0 / 3 | 1 / 0 / 12 | No Primordial Excavator. Define a pre-Stevie route using prior gear/deposits; Stevie’s Flipper must not unlock its own fight. |

**Totals:** 199 IDs placed in tiers 1–15, 33 untiered. Against the reference per-tier targets, 47 deposit slots, 48 tool roles, 38 craftable set slots, 133 crafted weapon slots unfilled. Tier surpluses do not fill other tiers. Even if every definition qualifies and is obtainable, 232 audit IDs are 1,768 short of the 2,000-item headline target; that count is an upper bound on current credit, not proven obtainable content.

**Boss-gate reconciliation.** Web has Cookie, Boe, Bram, Finlay, Stevie and the Grave King in `web/src/game/data/bosses.ts:29–56`; the current Stevie/Flipper encounter is in Burger Land, not evidence of the approved future finale. C# has Cookie, Boe, Black Knight, Mire Mother, Grave King, Frost Wyrm, Sand Pharaoh, Infernal Titan, Drowned Queen, Celestial Guardian and Finster; C# node and region seals are tracked separately (`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:281–294, 379–529`). For instance, C# Mire precedes the Wasteland region along one seal path, whereas this audit places its **equipment family** at T8 after Grave Iron T7. These are not proposed boss reorders; leave boss slots 1–14 unassigned pending approval. In every row above T1, assigning the predecessor boss and an entry-tool route is a gap. T15 additionally needs a complete pre-Stevie gear/ore route from boss 14 onwards; the mapped T15 item is post-victory.

## PROPOSALS — NOT APPROVED, for Charlie's approval

Names below fill the planning slots only. Reuse existing deposits/IDs where shown. “In place of” flags a candidate that should not be provisioned alongside the existing ID just to make the counts work. Retain Silver / Native Gold through `mat_silver` / `mat_gold`, Sunstone Ore through `mat_sunstone`, and Celestial Ore through `mat_celestium` unless Charlie chooses genuinely different resources. Likewise, steer clear of making a new Ember Shard ID for Emberite; Emberite would need a separate deposit identity, and the existing shard is not an ore. Copper and Deep Copper should not claim two deposit slots without distinct world/processing roles.

| Tier | Notion candidate region | Proposed tier name | Reuse existing ore ID/name | Proposed gap names; no IDs |
| --- | --- | --- | --- | --- |
| 1 | Surface | Flint and Copper | Copper; Tin | Zinc; Bog Iron (hold for `mat_iron` subtype decision) |
| 2 | Layer 1 | Bronze and Iron | Iron | Magnetite; Siderite; Galena (generic Iron provisionally stands in for Hematite) |
| 3 | Layer 1 | Silver and Steel | Silver Ore; Gold Ore | Nickel; Bismuth Ore |
| 4 | Layer 2 | Black Iron Reach | Black Iron | Cobalt; Chromium; Tungsten (Black Iron in place of Manganese) |
| 5 | Layer 2 | Frost and Ember | Froststeel | Mooniron; Emberite; Jade Ore (Froststeel in place of Frost Ore) |
| 6 | Layer 2 | Sunstone Deep | Sunstone | Mithril; Storm Ore; Deep Copper |
| 7 | Layer 3 | Grave Iron Descent | Grave Iron | Adamantite; Bloodiron; Crystal Ore (Grave Iron in place of Dusk Ore) |
| 8 | Layer 3 | The Mire Veins | Mire Crystal | Orichalcum; Venom Ore; Rootmetal (Mire Crystal in place of Spirit Ore) |
| 9 | Layer 3 | Shadow Veins | — | Shadowstone Ore; Wraithsilver; Gloomiron; Echometal |
| 10 | Layer 4 | Infernal Forge | Infernal Ore | Dragon Ore; Magmairon; Ashmetal (Infernal Ore in place of Infernite) |
| 11 | Layer 4 | Abyssal Deep | Abyssal Crystal | Glacier Ore; Thunderstone Ore; Radiant Ore (Abyssal Crystal in place of Abyssal Iron) |
| 12 | Layer 4 | Runic Depths | — | Runemetal; Stariron; Dream Ore; Soulmetal |
| 13 | Layer 5 | Void and Rift | — | Void Ore; Graviton Ore; Nightglass Ore; Riftmetal |
| 14 | Layer 5 | Celestial Veins | Celestium | Dawnmetal; Eternity Ore; Ancient Ore |
| 15 | Layer 5 / final realm | Realmheart | — | Realmheart Ore; Eclipse Ore; Crownmetal; Primordial Ore |

Mithril/Adamant/Orichalcum pick entries in the Notion table are candidate milestones, not a claim that a recipe for that rung may require the same ore it is intended to unlock. Approve the entry tool / previous-tier components before naming a final pick, and choose which deposits are natural or gated before using these counts for implementation.

## Open decisions for Charlie

1. Approve the first two tier placements and which existing iron species `mat_iron` stands for. Should Bog Iron and Deep Copper be distinct gameplay resources, or should the candidate list avoid those overlaps?
2. Decide which native-only deposits (especially direct-drop Froststeel and the two crystals) count toward the ore target and which, if any, should be ported. They are not browser content today.
3. Approve the ordered boss list before Stevie and the natural/gated deposit split. Specifically resolve the Cookie iron bootstrapping options, the Black Iron pick input dependency, and each native reward/seal pair before assigning prerequisite slots.
4. Decide whether comparably named native/web gear gets only display aliases or a later compatibility mapping. Any stored-ID mapping needs evidence from real legacy saves and solo/realm/native compatibility tests; no migration is authorized by this audit.
5. Approve which equipment names, set families, and tool milestones advance to the tier 1–2 pilot. Decide how legacy Burger Land Stevie rewards coexist with the approved final encounter without stripping items from saved characters.

## Complete item inventory and proposed ID mapping

Every checked-in item definition ID appears once. The web column shows evaluated web fields, including defaults; the C# column represents the shared native catalogue. `—` indicates no definition, gate or relevant nonzero stat in the respective column. Definition references include current and historical SQL rows where they exist. `L` = character level (default 1); `S` = homestead station tier. `Untiered` is an explicit proposed placement outside the gear graph for currency, fallback, ordinary consumables and utility supplies, not a missing row.

| Item ID | Audit kind | Current web: name; kind; slot; item tier; recipe gates | Current C#: name; kind; slot; ToolTier; recipe gates | Key stats | Definition sources (also indicates SQL presence) | Current gathering gates | Proposed placement | Proposed rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `arm_bk_chest` | armour | Black Knight Cuirass; armour; chest; 6 | — | web: DEF 17 | `web/src/game/data/items.ts:165`<br>`web/server/seed.sql:82` | — | 4 | Knight reward set; exact boss placement open |
| `arm_bk_feet` | armour | Black Knight Sabatons; armour; feet; 6 | — | web: DEF 5 | `web/src/game/data/items.ts:165`<br>`web/server/seed.sql:85` | — | 4 | Knight reward set; exact boss placement open |
| `arm_bk_hands` | armour | Black Knight Gauntlets; armour; hands; 6 | — | web: DEF 4 | `web/src/game/data/items.ts:165`<br>`web/server/seed.sql:83` | — | 4 | Knight reward set; exact boss placement open |
| `arm_bk_head` | armour | Black Knight Helm; armour; head; 6 | — | web: DEF 8 | `web/src/game/data/items.ts:165`<br>`web/server/seed.sql:81` | — | 4 | Knight reward set; exact boss placement open |
| `arm_bk_legs` | armour | Black Knight Greaves; armour; legs; 6 | — | web: DEF 12 | `web/src/game/data/items.ts:165`<br>`web/server/seed.sql:84` | — | 4 | Knight reward set; exact boss placement open |
| `arm_cloth` | armour | Village Wool; armour; chest; 0 | Cloth; Armour; Chest; None | — | `web/src/game/data/items.ts:160`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:190`<br>`web/server/fixtures/v1-seed.sql:25`<br>`web/server/seed.sql:60` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `arm_finster_plate` | armour | — | Finster Plate; Armour; Chest; None | C#: DEF 14, durability 40 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:21` | — | 13 | Native Void theme matches this rung; Voidstone items are not deposits |
| `arm_gi_chest` | armour | Grave Iron Hauberk; armour; chest; 7; armourer L14 | — | web: DEF 26 | `web/src/game/data/items.ts:195`<br>`web/server/seed.sql:107` | — | 7 | Grave Iron supply rung |
| `arm_gi_feet` | armour | Grave Iron Sabatons; armour; feet; 7; armourer L14 | — | web: DEF 10 | `web/src/game/data/items.ts:198`<br>`web/server/seed.sql:110` | — | 7 | Grave Iron supply rung |
| `arm_gi_hands` | armour | Grave Iron Gauntlets; armour; hands; 7; armourer L14 | — | web: DEF 10 | `web/src/game/data/items.ts:196`<br>`web/server/seed.sql:108` | — | 7 | Grave Iron supply rung |
| `arm_gi_head` | armour | Grave Iron Helm; armour; head; 7; armourer L14 | — | web: DEF 15 | `web/src/game/data/items.ts:194`<br>`web/server/seed.sql:106` | — | 7 | Grave Iron supply rung |
| `arm_gi_legs` | armour | Grave Iron Greaves; armour; legs; 7; armourer L14 | — | web: DEF 18 | `web/src/game/data/items.ts:197`<br>`web/server/seed.sql:109` | — | 7 | Grave Iron supply rung |
| `arm_gi_shield` | armour | Grave Iron Ward; armour; off; 7; armourer L14 | — | web: DEF 18, family shield, move shield | `web/src/game/data/items.ts:203`<br>`web/server/seed.sql:114` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `arm_home_band_shield` | armour | Ironband Shield; armour; off; 4; base_workbench L5 S2 | — | web: DEF 14, move shield | `web/src/game/data/items.ts:243`<br>`web/server/migrations/GP-homesteads.sql:129`<br>`web/server/seed.sql:143` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `arm_home_bronze_chest` | armour | Bronze Scale Coat; armour; chest; 3; base_anvil L1 S1 | — | web: DEF 7 | `web/src/game/data/items.ts:271`<br>`web/server/migrations/GP-homesteads.sql:152`<br>`web/server/seed.sql:166` | — | 2 | Refined from surface copper and tin |
| `arm_home_bronze_feet` | armour | Bronze Boots; armour; feet; 3; base_anvil L1 S1 | — | web: DEF 2 | `web/src/game/data/items.ts:271`<br>`web/server/migrations/GP-homesteads.sql:155`<br>`web/server/seed.sql:169` | — | 2 | Refined from surface copper and tin |
| `arm_home_bronze_hands` | armour | Bronze Bracers; armour; hands; 3; base_anvil L1 S1 | — | web: DEF 2 | `web/src/game/data/items.ts:271`<br>`web/server/migrations/GP-homesteads.sql:153`<br>`web/server/seed.sql:167` | — | 2 | Refined from surface copper and tin |
| `arm_home_bronze_head` | armour | Bronze Helm; armour; head; 3; base_anvil L1 S1 | — | web: DEF 3 | `web/src/game/data/items.ts:271`<br>`web/server/migrations/GP-homesteads.sql:151`<br>`web/server/seed.sql:165` | — | 2 | Refined from surface copper and tin |
| `arm_home_bronze_legs` | armour | Bronze Greaves; armour; legs; 3; base_anvil L1 S1 | — | web: DEF 5 | `web/src/game/data/items.ts:271`<br>`web/server/migrations/GP-homesteads.sql:154`<br>`web/server/seed.sql:168` | — | 2 | Refined from surface copper and tin |
| `arm_home_bronze_shield` | armour | Bronze Round Shield; armour; off; 3; base_workbench L1 S1 | — | web: DEF 9, family shield, move shield | `web/src/game/data/items.ts:267`<br>`web/server/migrations/GP-homesteads.sql:149`<br>`web/server/seed.sql:163` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `arm_home_buckler` | armour | Oak Buckler; armour; off; 2; base_workbench L1 S1 | — | web: DEF 6, move shield | `web/src/game/data/items.ts:238`<br>`web/server/migrations/GP-homesteads.sql:124`<br>`web/server/seed.sql:138` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `arm_home_gold_chest` | armour | Gilded Cuirass; armour; chest; 6; base_anvil L11 S2 | — | web: DEF 16 | `web/src/game/data/items.ts:273`<br>`web/server/migrations/GP-homesteads.sql:162`<br>`web/server/seed.sql:176` | — | 3 | Gilded equipment from the gold/silver rung |
| `arm_home_gold_circlet` | armour | Jewelled Circlet; armour; head; 6; base_jeweller L12 S2 | — | web: DEF 9 | `web/src/game/data/items.ts:279`<br>`web/server/migrations/GP-homesteads.sql:169`<br>`web/server/seed.sql:183` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `arm_home_gold_feet` | armour | Gilded Sabatons; armour; feet; 6; base_anvil L11 S2 | — | web: DEF 5 | `web/src/game/data/items.ts:273`<br>`web/server/migrations/GP-homesteads.sql:165`<br>`web/server/seed.sql:179` | — | 3 | Gilded equipment from the gold/silver rung |
| `arm_home_gold_hands` | armour | Gilded Gauntlets; armour; hands; 6; base_anvil L11 S2 | — | web: DEF 4 | `web/src/game/data/items.ts:273`<br>`web/server/migrations/GP-homesteads.sql:163`<br>`web/server/seed.sql:177` | — | 3 | Gilded equipment from the gold/silver rung |
| `arm_home_gold_head` | armour | Gilded Helm; armour; head; 6; base_anvil L11 S2 | — | web: DEF 8 | `web/src/game/data/items.ts:273`<br>`web/server/migrations/GP-homesteads.sql:161`<br>`web/server/seed.sql:175` | — | 3 | Gilded equipment from the gold/silver rung |
| `arm_home_gold_legs` | armour | Gilded Greaves; armour; legs; 6; base_anvil L11 S2 | — | web: DEF 11 | `web/src/game/data/items.ts:273`<br>`web/server/migrations/GP-homesteads.sql:164`<br>`web/server/seed.sql:178` | — | 3 | Gilded equipment from the gold/silver rung |
| `arm_home_hardened_vest` | armour | Hardened Hide Vest; armour; chest; 3; base_rack L1 S1 | — | web: DEF 8 | `web/src/game/data/items.ts:242`<br>`web/server/migrations/GP-homesteads.sql:128`<br>`web/server/seed.sql:142` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `arm_home_hound_boots` | armour | Trailrunner Boots; armour; feet; 5; base_rack L6 S2 | — | web: DEF 11 | `web/src/game/data/items.ts:247`<br>`web/server/migrations/GP-homesteads.sql:133`<br>`web/server/seed.sql:147` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `arm_home_rivet_legs` | armour | Riveted Greaves; armour; legs; 4; base_anvil L1 S1 | — | web: DEF 11 | `web/src/game/data/items.ts:245`<br>`web/server/migrations/GP-homesteads.sql:131`<br>`web/server/seed.sql:145` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `arm_home_silver_chest` | armour | Silver Breastplate; armour; chest; 5; base_anvil L8 S2 | — | web: DEF 13 | `web/src/game/data/items.ts:272`<br>`web/server/migrations/GP-homesteads.sql:157`<br>`web/server/seed.sql:171` | — | 3 | Silver refining rung |
| `arm_home_silver_feet` | armour | Silver Sabatons; armour; feet; 5; base_anvil L8 S2 | — | web: DEF 4 | `web/src/game/data/items.ts:272`<br>`web/server/migrations/GP-homesteads.sql:160`<br>`web/server/seed.sql:174` | — | 3 | Silver refining rung |
| `arm_home_silver_hands` | armour | Silver Gauntlets; armour; hands; 5; base_anvil L8 S2 | — | web: DEF 3 | `web/src/game/data/items.ts:272`<br>`web/server/migrations/GP-homesteads.sql:158`<br>`web/server/seed.sql:172` | — | 3 | Silver refining rung |
| `arm_home_silver_head` | armour | Silver Helm; armour; head; 5; base_anvil L8 S2 | — | web: DEF 6 | `web/src/game/data/items.ts:272`<br>`web/server/migrations/GP-homesteads.sql:156`<br>`web/server/seed.sql:170` | — | 3 | Silver refining rung |
| `arm_home_silver_legs` | armour | Silver Legplates; armour; legs; 5; base_anvil L8 S2 | — | web: DEF 9 | `web/src/game/data/items.ts:272`<br>`web/server/migrations/GP-homesteads.sql:159`<br>`web/server/seed.sql:173` | — | 3 | Silver refining rung |
| `arm_home_silver_shield` | armour | Silver Kite Shield; armour; off; 5; base_anvil L8 S2 | — | web: DEF 15, family shield, move shield | `web/src/game/data/items.ts:268`<br>`web/server/migrations/GP-homesteads.sql:150`<br>`web/server/seed.sql:164` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `arm_hound_chest` | armour | Houndhide Coat; armour; chest; 5; armourer L7 | — | web: DEF 11 | `web/src/game/data/items.ts:164`<br>`web/server/seed.sql:77` | — | 3 | Biome hide alternative to steel |
| `arm_hound_feet` | armour | Houndhide Boots; armour; feet; 5; armourer L7 | — | web: DEF 3 | `web/src/game/data/items.ts:164`<br>`web/server/seed.sql:80` | — | 3 | Biome hide alternative to steel |
| `arm_hound_hands` | armour | Houndhide Grips; armour; hands; 5; armourer L7 | — | web: DEF 3 | `web/src/game/data/items.ts:164`<br>`web/server/seed.sql:78` | — | 3 | Biome hide alternative to steel |
| `arm_hound_head` | armour | Houndhide Hood; armour; head; 5; armourer L7 | — | web: DEF 5 | `web/src/game/data/items.ts:164`<br>`web/server/seed.sql:76` | — | 3 | Biome hide alternative to steel |
| `arm_hound_legs` | armour | Houndhide Leggings; armour; legs; 5; armourer L7 | — | web: DEF 7 | `web/src/game/data/items.ts:164`<br>`web/server/seed.sql:79` | — | 3 | Biome hide alternative to steel |
| `arm_hunter_chest` | armour | — | Hunter Hide; Armour; Chest; None | C#: DEF 1, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:12` | — | 2 | Early hunting armour alternative; incomplete set |
| `arm_hunter_hands` | armour | Bone-Studded Bracers; armour; hands; 2; bench L1 | Hunter Wraps; Armour; Hands; None | web: DEF 2<br>C#: DEF 1, durability 30 | `web/src/game/data/items.ts:217`<br>`Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:13`<br>`web/server/seed.sql:124` | — | 2 | Early hunting armour alternative; incomplete set |
| `arm_hunter_head` | armour | — | Hunter Hood; Armour; Head; None | C#: DEF 1, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:11` | — | 2 | Early hunting armour alternative; incomplete set |
| `arm_hunter_legs` | armour | — | Hunter Trousers; Armour; Legs; None | C#: DEF 1, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:14` | — | 2 | Early hunting armour alternative; incomplete set |
| `arm_iron_chest` | armour | Iron Mail; armour; chest; 4; armourer L5 | — | web: DEF 9 | `web/src/game/data/items.ts:162`<br>`web/server/seed.sql:67` | — | 2 | Iron gear family |
| `arm_iron_feet` | armour | Iron Boots; armour; feet; 4; armourer L5 | — | web: DEF 3 | `web/src/game/data/items.ts:162`<br>`web/server/seed.sql:70` | — | 2 | Iron gear family |
| `arm_iron_hands` | armour | Iron Gauntlets; armour; hands; 4; armourer L5 | — | web: DEF 2 | `web/src/game/data/items.ts:162`<br>`web/server/seed.sql:68` | — | 2 | Iron gear family |
| `arm_iron_head` | armour | Iron Helm; armour; head; 4; armourer L5 | — | web: DEF 4 | `web/src/game/data/items.ts:162`<br>`web/server/seed.sql:66` | — | 2 | Iron gear family |
| `arm_iron_legs` | armour | Iron Greaves; armour; legs; 4; armourer L5 | — | web: DEF 6 | `web/src/game/data/items.ts:162`<br>`web/server/seed.sql:69` | — | 2 | Iron gear family |
| `arm_iron_shield` | armour | Iron Heater Shield; armour; off; 4; armourer L5 | — | web: DEF 10, family shield, move shield | `web/src/game/data/items.ts:156`<br>`web/server/seed.sql:58` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `arm_knight_chest` | armour | — | Knight Plate; Armour; Chest; None | C#: DEF 8, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:16` | — | 4 | Native Knight equipment; incomplete set |
| `arm_knight_hands` | armour | — | Knight Gauntlets; Armour; Hands; None | C#: DEF 4, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:17` | — | 4 | Native Knight equipment; incomplete set |
| `arm_knight_head` | armour | — | Knight Helm; Armour; Head; None | C#: DEF 6, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:15` | — | 4 | Native Knight equipment; incomplete set |
| `arm_knight_legs` | armour | — | Knight Greaves; Armour; Legs; None | C#: DEF 6, durability 30 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:18` | — | 4 | Native Knight equipment; incomplete set |
| `arm_leather_chest` | armour | Leather Jerkin; armour; chest; 1; bench L2 | — | web: DEF 5 | `web/src/game/data/items.ts:161`<br>`web/server/seed.sql:62` | — | 1 | Starter hide set |
| `arm_leather_feet` | armour | Leather Boots; armour; feet; 1; bench L2 | — | web: DEF 1 | `web/src/game/data/items.ts:161`<br>`web/server/seed.sql:65` | — | 1 | Starter hide set |
| `arm_leather_hands` | armour | Leather Gloves; armour; hands; 1; bench L2 | — | web: DEF 1 | `web/src/game/data/items.ts:161`<br>`web/server/seed.sql:63` | — | 1 | Starter hide set |
| `arm_leather_head` | armour | Leather Cap; armour; head; 1; bench L2 | — | web: DEF 2 | `web/src/game/data/items.ts:161`<br>`web/server/seed.sql:61` | — | 1 | Starter hide set |
| `arm_leather_legs` | armour | Leather Trousers; armour; legs; 1; bench L2 | — | web: DEF 3 | `web/src/game/data/items.ts:161`<br>`web/server/seed.sql:64` | — | 1 | Starter hide set |
| `arm_oak_shield` | armour | Oak Round Shield; armour; off; 2; bench L1 | — | web: DEF 8, family shield, move shield | `web/src/game/data/items.ts:224`<br>`web/server/seed.sql:131` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `arm_steel_chest` | armour | Steel Cuirass; armour; chest; 5; armourer L7 | — | web: DEF 13 | `web/src/game/data/items.ts:163`<br>`web/server/seed.sql:72` | — | 3 | Steel/iron refining rung |
| `arm_steel_feet` | armour | Steel Sabatons; armour; feet; 5; armourer L7 | — | web: DEF 4 | `web/src/game/data/items.ts:163`<br>`web/server/seed.sql:75` | — | 3 | Steel/iron refining rung |
| `arm_steel_hands` | armour | Steel Gauntlets; armour; hands; 5; armourer L7 | — | web: DEF 3 | `web/src/game/data/items.ts:163`<br>`web/server/seed.sql:73` | — | 3 | Steel/iron refining rung |
| `arm_steel_head` | armour | Steel Helm; armour; head; 5; armourer L7 | — | web: DEF 6 | `web/src/game/data/items.ts:163`<br>`web/server/seed.sql:71` | — | 3 | Steel/iron refining rung |
| `arm_steel_kite` | armour | Steel Kite Shield; armour; off; 5; armourer L7 | — | web: DEF 14, family shield, move shield | `web/src/game/data/items.ts:157`<br>`web/server/seed.sql:59` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `arm_steel_legs` | armour | Steel Legplates; armour; legs; 5; armourer L7 | — | web: DEF 9 | `web/src/game/data/items.ts:163`<br>`web/server/seed.sql:74` | — | 3 | Steel/iron refining rung |
| `arm_stump_shield` | armour | Stump Shield; armour; off; 0; bench L1 | Stump Shield; Armour; OffHand; None | web: DEF 6, family shield, move shield<br>C#: DEF 6, move shield | `web/src/game/data/items.ts:155`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:178`<br>`web/server/fixtures/v1-seed.sql:24`<br>`web/server/seed.sql:57` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `coin_crown` | other | Crowns; coin; none; 0 | — | — | `web/src/game/data/items.ts:97`<br>`web/server/seed.sql:6` | — | Untiered | Currency or unarmed fallback, not equipment progression |
| `cons_bandage` | consumable | Bandage; consumable; none; 0; hand L1 | Bandage; Consumable; None; None; Cooking rank 0 | web: heal 28<br>C#: heal 15 | `web/src/game/data/items.ts:171`<br>`Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:68`<br>`web/server/fixtures/v1-seed.sql:26`<br>`web/server/seed.sql:87` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_boar_roast` | consumable | Herbed Boar Roast; consumable; none; 0; cook L5 | — | web: heal 90 | `web/src/game/data/items.ts:213`<br>`web/server/seed.sql:122` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_bone_broth` | consumable | Bone Broth; consumable; none; 0; cook L1 | — | web: heal 55 | `web/src/game/data/items.ts:216`<br>`web/server/seed.sql:123` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_bread` | consumable | Harrenvale Loaf; consumable; none; 0; cook L1 | — | web: heal 30 | `web/src/game/data/items.ts:175`<br>`web/server/seed.sql:91` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_draught` | consumable | Healing Draught; consumable; none; 0; alchemist L1 | — | web: heal 60 | `web/src/game/data/items.ts:172`<br>`web/server/seed.sql:88` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_greater_draught` | consumable | Greater Draught; consumable; none; 0; alchemist L8 | — | web: heal 110 | `web/src/game/data/items.ts:173`<br>`web/server/migrations/STEVIE-01.sql:11`<br>`web/server/seed.sql:89` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_amethyst_tonic` | consumable | Amethyst Tonic; consumable; none; 0; base_alchemy L4 S1 | — | web: heal 95 | `web/src/game/data/items.ts:282`<br>`web/server/migrations/GP-homesteads.sql:170`<br>`web/server/seed.sql:184` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_balm` | consumable | Ember Balm; consumable; none; 0; base_alchemy L5 S2 | — | web: heal 65 | `web/src/game/data/items.ts:246`<br>`web/server/migrations/GP-homesteads.sql:132`<br>`web/server/seed.sql:146` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_flatbread` | consumable | Campfire Flatbread; consumable; none; 0; base_campfire L1 S1 | — | web: heal 18 | `web/src/game/data/items.ts:287`<br>`web/server/migrations/GP-homesteads.sql:173`<br>`web/server/seed.sql:187` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_hearth_feast` | consumable | Hearthkeeper's Feast; consumable; none; 0; base_furnace L8 S2 | — | web: heal 110 | `web/src/game/data/items.ts:289`<br>`web/server/migrations/GP-homesteads.sql:175`<br>`web/server/seed.sql:189` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_miner_pie` | consumable | Miner's Pie; consumable; none; 0; base_furnace L1 S1 | — | web: heal 55 | `web/src/game/data/items.ts:284`<br>`web/server/migrations/GP-homesteads.sql:172`<br>`web/server/seed.sql:186` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_ruby_elixir` | consumable | Ruby Elixir; consumable; none; 0; base_alchemy L10 S2 | — | web: heal 150 | `web/src/game/data/items.ts:283`<br>`web/server/migrations/GP-homesteads.sql:171`<br>`web/server/seed.sql:185` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_salve` | consumable | Hearth Salve; consumable; none; 0; base_alchemy L1 S1 | — | web: heal 32 | `web/src/game/data/items.ts:241`<br>`web/server/migrations/GP-homesteads.sql:127`<br>`web/server/seed.sql:141` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_home_spit_haunch` | consumable | Spit-Roast Haunch; consumable; none; 0; base_campfire L5 S2 | — | web: heal 70 | `web/src/game/data/items.ts:288`<br>`web/server/migrations/GP-homesteads.sql:174`<br>`web/server/seed.sql:188` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_jerky` | consumable | Smoked Jerky; consumable; none; 0; cook L1 | — | web: heal 30 | `web/src/game/data/items.ts:219`<br>`web/server/seed.sql:126` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_last_rites` | consumable | Last Rites Draught; consumable; none; 0; alchemist L14 | — | web: heal 160 | `web/src/game/data/items.ts:189`<br>`web/server/seed.sql:101` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_marrow_pie` | consumable | Marrow Pie; consumable; none; 0; cook L1 | — | web: heal 65 | `web/src/game/data/items.ts:220`<br>`web/server/seed.sql:127` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_meat_skewer` | consumable | Herbed Meat Skewer; consumable; none; 0; cook L1 | — | web: heal 50 | `web/src/game/data/items.ts:218`<br>`web/server/seed.sql:125` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_roast` | consumable | Roast Meat; consumable; none; 0; cook L1, base_campfire L1 S1 | — | web: heal 42 | `web/src/game/data/items.ts:176`<br>`web/server/seed.sql:92` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_rot_tonic` | consumable | Rot Tonic; consumable; none; 0; alchemist L8 | — | web: heal 25 | `web/src/game/data/items.ts:174`<br>`web/server/seed.sql:90` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `cons_stew` | consumable | Hunter's Stew; consumable; none; 0; cook L5, base_campfire L5 S2 | — | web: heal 75 | `web/src/game/data/items.ts:177`<br>`web/server/seed.sql:93` | — | Untiered | Healing/food utility; keep recipe and availability separate |
| `gem_amethyst` | material | Amethyst; mat; none; 3 | — | — | `web/src/game/data/items.ts:210`<br>`web/server/migrations/GP-mining.sql:91`<br>`web/server/seed.sql:119` | amethyst seam: pick 3 | 3 | Mid-early functional branch off steel/silver; not a strict ore |
| `gem_ruby` | material | Ruby; mat; none; 6 | — | — | `web/src/game/data/items.ts:212`<br>`web/server/migrations/GP-mining.sql:92`<br>`web/server/seed.sql:121` | ruby seam: pick 6 | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `gem_sapphire` | material | Sapphire; mat; none; 5 | — | — | `web/src/game/data/items.ts:211`<br>`web/server/migrations/GP-mining.sql:93`<br>`web/server/seed.sql:120` | sapphire seam: pick 6 | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `herb_marigold` | material | Marigold; mat; none; 0 | — | — | `web/src/game/data/items.ts:118`<br>`web/server/seed.sql:25` | web node: 0 | Untiered | Food, farming or alchemy input; not a gear gate |
| `herb_rotcap` | material | Rotcap; mat; none; 0 | — | — | `web/src/game/data/items.ts:119`<br>`web/server/seed.sql:26` | web node: 0 | Untiered | Food, farming or alchemy input; not a gear gate |
| `herb_widowsveil` | material | Widowsveil; mat; none; 0 | — | — | `web/src/game/data/items.ts:120`<br>`web/server/seed.sql:27` | web node: 0 | Untiered | Food, farming or alchemy input; not a gear gate |
| `key_cookie_core` | other | Cookie's Core; key; none; 4 | Cookie's Core; Key; None; Cookie | — | `web/src/game/data/items.ts:180`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:131`<br>`web/server/fixtures/v1-seed.sql:22`<br>`web/server/seed.sql:94` | — | 2 | Existing early Cookie rewards/inputs; boss slot not asserted |
| `key_crown_shard` | other | Crown Shard; key; none; 7 | Crown Shard; Key; None; None | — | `web/src/game/data/items.ts:182`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:148`<br>`web/server/seed.sql:96` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `key_knights_oath` | other | — | Knight's Oath; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:142` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `key_mothers_veil` | other | — | Mother's Veil; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:145` | — | 8 | Mire crystal/native Mire rewards fit the proposed spirit/wild rung |
| `key_queens_lung` | other | — | Queen's Lung; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:160` | — | 11 | Native Abyssal Crystal and drowned rewards fit abyssal candidate; do not conflate with iron |
| `key_red_collar` | other | Boe's Red Collar; key; none; 4 | — | — | `web/src/game/data/items.ts:181`<br>`web/server/seed.sql:95` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `key_sky` | other | — | Sky Key; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:163` | — | 14 | Existing Celestium and celestial rewards match this rung |
| `key_solar_cartouche` | other | — | Solar Cartouche; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:154` | — | 6 | Existing Sunstone and C# sun-themed rewards fit the sunstone candidate |
| `key_titan_nail` | other | — | Titan Nail; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:157` | — | 10 | Infernal native deposit and rewards fit the proposed heat rung |
| `key_wyrm_heart` | other | — | Wyrm Heart; Key; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:151` | — | 5 | Existing C# frost-themed mine/reward family; review ore vs alloy label |
| `mat_abyssal` | ore | — | Abyssal Crystal; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:118` | C# node: Abyssal, seal_queen | 11 | Native Abyssal Crystal and drowned rewards fit abyssal candidate; do not conflate with iron |
| `mat_black_iron` | ore | Black Iron; mat; none; 6 | — | — | `web/src/game/data/items.ts:116`<br>`web/server/migrations/GP-mining.sql:94`<br>`web/server/seed.sql:23` | blackiron seam: pick 6; web node: 6 | 4 | Retain Black Iron as an existing Layer 2 candidate instead of a new ore ID |
| `mat_boar_haunch` | material | Boar Haunch; mat; none; 0 | — | — | `web/src/game/data/items.ts:204`<br>`web/server/seed.sql:115` | — | Untiered | Food, farming or alchemy input; not a gear gate |
| `mat_boe_fang` | material | Boe's Fang; mat; none; 5 | — | — | `web/src/game/data/items.ts:113`<br>`web/server/seed.sql:20` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `mat_bone` | material | Bone; mat; none; 0 | Bone; Material; None; None | — | `web/src/game/data/items.ts:104`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:107`<br>`web/server/fixtures/v1-seed.sql:11`<br>`web/server/seed.sql:11` | C# node: Hand | 1 | Starter hand-gathering and common craft inputs |
| `mat_bram_heartwood` | material | Bram's Heartwood; mat; none; 4 | — | — | `web/src/game/data/items.ts:114`<br>`web/server/seed.sql:21` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `mat_brick` | material | Stone Brick; mat; none; 2; base_furnace L1 S1 | — | — | `web/src/game/data/items.ts:253`<br>`web/server/migrations/GP-homesteads.sql:137`<br>`web/server/seed.sql:151` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `mat_bronze_bar` | ingot | Bronze Bar; mat; none; 3; base_furnace L1 S1 | — | — | `web/src/game/data/items.ts:250`<br>`web/server/migrations/GP-homesteads.sql:134`<br>`web/server/seed.sql:148` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `mat_celestium` | ore | — | Celestium; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:119` | C# node: Starforged, seal_guardian | 14 | Existing Celestium and celestial rewards match this rung |
| `mat_coal` | material | Coal; mat; none; 3; base_furnace L1 S1 | — | — | `web/src/game/data/items.ts:108`<br>`web/server/migrations/GP-mining.sql:95`<br>`web/server/seed.sql:15` | coal seam: pick 3; web node: 3 | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `mat_cookie_brass` | material | — | Cookie Brass; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:121` | — | 2 | Existing early Cookie rewards/inputs; boss slot not asserted |
| `mat_copper` | ore | Copper; mat; none; 3 | Copper; Material; None; None | — | `web/src/game/data/items.ts:106`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:109`<br>`web/server/fixtures/v1-seed.sql:13`<br>`web/server/migrations/GP-mining.sql:96`<br>`web/server/seed.sql:13` | copper seam: pick 2; web node: 2; C# node: Stone | 1 | Matches surface copper/tin deposits; preserve grade and gate separately |
| `mat_ember_shard` | material | Ember Shard; mat; none; 5; enchanter L8 | — | — | `web/src/game/data/items.ts:117`<br>`web/server/seed.sql:24` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `mat_fibre` | material | Fibre; mat; none; 0 | Fibre; Material; None; None | — | `web/src/game/data/items.ts:102`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:106`<br>`web/server/fixtures/v1-seed.sql:9`<br>`web/server/seed.sql:9` | web node: 0; C# node: Hand | 1 | Starter hand-gathering and common craft inputs |
| `mat_flint` | material | Flint; mat; none; 0 | Flint; Material; None; None | — | `web/src/game/data/items.ts:101`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:104`<br>`web/server/fixtures/v1-seed.sql:8`<br>`web/server/seed.sql:8` | web node: 0; C# node: Hand | 1 | Starter hand-gathering and common craft inputs |
| `mat_froststeel` | ore | — | Froststeel; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:113` | C# node: Frostbite, seal_wyrm | 5 | Existing C# frost-themed mine/reward family; review ore vs alloy label |
| `mat_glass` | material | Glass Pane; mat; none; 3; base_furnace L1 S1 | — | — | `web/src/game/data/items.ts:254`<br>`web/server/migrations/GP-homesteads.sql:138`<br>`web/server/seed.sql:152` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `mat_gold` | ore | Gold Ore; mat; none; 5 | — | — | `web/src/game/data/items.ts:209`<br>`web/server/migrations/GP-mining.sql:97`<br>`web/server/seed.sql:118` | gold seam: pick 4 | 3 | Matches silver and native-gold candidates; keep the existing raw IDs |
| `mat_gold_bar` | ingot | Gold Bar; mat; none; 5; base_furnace L9 S2 | — | — | `web/src/game/data/items.ts:252`<br>`web/server/migrations/GP-homesteads.sql:136`<br>`web/server/seed.sql:150` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `mat_grave_dust` | material | Grave Dust; mat; none; 6 | — | — | `web/src/game/data/items.ts:186`<br>`web/server/seed.sql:98` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `mat_grave_iron` | ore | Grave Iron; mat; none; 7 | Grave Iron; Material; None; None | — | `web/src/game/data/items.ts:185`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:115`<br>`web/server/migrations/GP-mining.sql:98`<br>`web/server/seed.sql:97` | graveiron seam: pick 7; web node: 6; C# node: Soulbreaker, seal_grave | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `mat_honey` | material | — | Honey; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:112` | — | Untiered | Food, farming or alchemy input; not a gear gate |
| `mat_hound_hide` | material | Hound Hide; mat; none; 5 | — | — | `web/src/game/data/items.ts:112`<br>`web/server/seed.sql:19` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `mat_infernal` | ore | — | Infernal Ore; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:117` | C# node: Magma, seal_titan | 10 | Infernal native deposit and rewards fit the proposed heat rung |
| `mat_iron` | ore | Iron; mat; none; 4 | Iron; Material; None; None | — | `web/src/game/data/items.ts:107`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:110`<br>`web/server/fixtures/v1-seed.sql:14`<br>`web/server/migrations/GP-mining.sql:99`<br>`web/server/seed.sql:14` | iron seam: pick 4; web node: 4, seal_cookie; web node: 4; C# node: Cookie, seal_cookie | 2 | Existing generic iron maps here once; ore subtype undecided |
| `mat_ironwood` | material | Ironwood; mat; none; 4 | — | — | `web/src/game/data/items.ts:223`<br>`web/server/seed.sql:130` | web node: 4 | 4 | Ranger/wood branch appropriate for this rung; current tool and bow inputs remain separate |
| `mat_king_marrow` | material | Marrow of the Grave King; mat; none; 7 | — | — | `web/src/game/data/items.ts:115`<br>`web/server/seed.sql:22` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `mat_leather` | material | Leather; mat; none; 0 | Leather; Material; None; None | — | `web/src/game/data/items.ts:105`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:111`<br>`web/server/fixtures/v1-seed.sql:12`<br>`web/server/seed.sql:12` | — | 1 | Starter hand-gathering and common craft inputs |
| `mat_meat` | material | Raw Meat; mat; none; 0 | — | — | `web/src/game/data/items.ts:111`<br>`web/server/seed.sql:18` | — | Untiered | Food, farming or alchemy input; not a gear gate |
| `mat_mire_crystal` | ore | — | Mire Crystal; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:114` | C# node: Rotbreaker, seal_mire | 8 | Mire crystal/native Mire rewards fit the proposed spirit/wild rung |
| `mat_oak` | material | Seasoned Oak; mat; none; 2 | — | — | `web/src/game/data/items.ts:222`<br>`web/server/seed.sql:129` | web node: 2 | 1 | Starter hand-gathering and common craft inputs |
| `mat_plank` | material | Oak Plank; mat; none; 1; base_sawmill L1 S1 | — | — | `web/src/game/data/items.ts:255`<br>`web/server/migrations/GP-homesteads.sql:139`<br>`web/server/seed.sql:153` | — | 1 | Starter hand-gathering and common craft inputs |
| `mat_resin` | material | — | Resin; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:108` | — | 1 | Starter hand-gathering and common craft inputs |
| `mat_ruined_banner` | material | Ruined Banner; mat; none; 6 | — | — | `web/src/game/data/items.ts:188`<br>`web/server/seed.sql:100` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `mat_silver` | ore | Silver Ore; mat; none; 4 | — | — | `web/src/game/data/items.ts:208`<br>`web/server/migrations/GP-mining.sql:100`<br>`web/server/seed.sql:117` | silver seam: pick 4 | 3 | Matches silver and native-gold candidates; keep the existing raw IDs |
| `mat_silver_bar` | ingot | Silver Bar; mat; none; 4; base_furnace L7 S2 | — | — | `web/src/game/data/items.ts:251`<br>`web/server/migrations/GP-homesteads.sql:135`<br>`web/server/seed.sql:149` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `mat_steel` | ingot | Steel Ingot; mat; none; 5; blacksmith L6, base_furnace L6 S2 | — | — | `web/src/game/data/items.ts:109`<br>`web/server/seed.sql:16` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `mat_stone` | material | Stone; mat; none; 0 | Stone; Material; None; None | — | `web/src/game/data/items.ts:103`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:105`<br>`web/server/fixtures/v1-seed.sql:10`<br>`web/server/migrations/GP-mining.sql:101`<br>`web/server/seed.sql:10` | stone seam: pick 2; web node: 0; C# node: Hand | 1 | Starter hand-gathering and common craft inputs |
| `mat_sunstone` | ore | — | Sunstone; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:116` | C# node: Sunbreaker, seal_pharaoh | 6 | Existing Sunstone and C# sun-themed rewards fit the sunstone candidate |
| `mat_tallow` | material | Tallow; mat; none; 5 | — | — | `web/src/game/data/items.ts:187`<br>`web/server/seed.sql:99` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `mat_tin` | ore | Tin Ore; mat; none; 2 | — | — | `web/src/game/data/items.ts:207`<br>`web/server/migrations/GP-mining.sql:102`<br>`web/server/seed.sql:116` | tin seam: pick 2 | 1 | Matches surface copper/tin deposits; preserve grade and gate separately |
| `mat_voidstone` | material | — | Voidstone; Material; None; Starforged | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:167` | — | 13 | Native Void theme matches this rung; Voidstone items are not deposits |
| `mat_voidstone_shard` | material | — | Voidstone; Material; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:120` | — | 13 | Native Void theme matches this rung; Voidstone items are not deposits |
| `mat_wheat` | material | Wheat; mat; none; 0 | — | — | `web/src/game/data/items.ts:110`<br>`web/server/seed.sql:17` | web node: 0 | Untiered | Food, farming or alchemy input; not a gear gate |
| `mat_wood` | material | Wood; mat; none; 0 | Wood; Material; None; None | — | `web/src/game/data/items.ts:100`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:103`<br>`web/server/fixtures/v1-seed.sql:7`<br>`web/server/seed.sql:7` | web node: 0; C# node: Hand | 1 | Starter hand-gathering and common craft inputs |
| `piece_bedroll_kit` | other | — | Bedroll; Quest; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:199` | — | Untiered | Native construction kit, not equipment progression |
| `piece_bench_kit` | other | — | Bench Kit; Quest; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:213` | — | Untiered | Native construction kit, not equipment progression |
| `piece_fire_kit` | other | — | Campfire Kit; Quest; None; None | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:206` | — | Untiered | Native construction kit, not equipment progression |
| `trinket_copper` | other | — | Copper Nail; Armour; Trinket; None | — | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:76` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `trk_home_amethyst_ring` | other | Amethyst Ring; armour; trinket; 3; base_jeweller L4 S1 | — | web: DEF 2 | `web/src/game/data/items.ts:276`<br>`web/server/migrations/GP-homesteads.sql:166`<br>`web/server/seed.sql:180` | — | 3 | Mid-early functional branch off steel/silver; not a strict ore |
| `trk_home_ruby_amulet` | other | Ruby Amulet; armour; trinket; 6; base_jeweller L11 S2 | — | web: DEF 6 | `web/src/game/data/items.ts:278`<br>`web/server/migrations/GP-homesteads.sql:168`<br>`web/server/seed.sql:182` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `trk_home_sapphire_amulet` | other | Sapphire Amulet; armour; trinket; 5; base_jeweller L8 S1 | — | web: DEF 4 | `web/src/game/data/items.ts:277`<br>`web/server/migrations/GP-homesteads.sql:167`<br>`web/server/seed.sql:181` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `trk_hound_bell` | other | Elspeth's Hound Bell; trinket; trinket; 5 | — | — | `web/src/game/data/items.ts:168`<br>`web/server/seed.sql:86` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `wpn_abyssal_drill` | tool | — | Abyssal Drill; Tool; MainHand; Abyssal | C#: DMG 24, range 1.8, light 8, heavy 18, posture 12, move drill, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:159` | — | 11 | Native Abyssal Crystal and drowned rewards fit abyssal candidate; do not conflate with iron |
| `wpn_amethyst_staff` | weapon | Amethyst Staff; weapon; main; 6; enchanter L12 | — | web: DMG 16, range 2, light 8, heavy 16, family staff, move spear | `web/src/game/data/items.ts:142`<br>`web/server/seed.sql:46` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `wpn_ash_staff` | weapon | Ash Staff; weapon; main; 2; bench L3 | — | web: DMG 6, range 2, light 8, heavy 16, family staff, move spear | `web/src/game/data/items.ts:139`<br>`web/server/seed.sql:43` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_blackiron_mace` | weapon | Black Iron Mace; weapon; main; 6; blacksmith L10 | — | web: DMG 30, range 1.85, light 11, heavy 22, family mace, move mace | `web/src/game/data/items.ts:201`<br>`web/server/seed.sql:112` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_blackiron_sword` | weapon | Black Iron Sword; weapon; main; 6; blacksmith L10 | — | web: DMG 33, range 2.1, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:137`<br>`web/server/seed.sql:42` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_bone_dagger` | weapon | — | Bone Dagger; Weapon; MainHand; None | C#: DMG 8, range 1.3, light 5, heavy 12, posture 12, move dagger, durability 20 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:51` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_bram_maul` | weapon | Bram's Thorn Maul; weapon; main; 4 | — | web: DMG 30, range 2.1, light 12, heavy 24, family mace, move mace | `web/src/game/data/items.ts:151`<br>`web/server/seed.sql:55` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `wpn_celestial_blade` | weapon | — | Celestial Blade; Weapon; MainHand; Starforged | C#: DMG 40, range 1.8, light 8, heavy 18, posture 12, move sword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:161` | — | 14 | Existing Celestium and celestial rewards match this rung |
| `wpn_cookie_blade` | weapon | Cookie's Blade; weapon; main; 4 | Cookie's Blade; Weapon; MainHand; Cookie; None rank 0 | web: DMG 22, range 2, light 9, heavy 20, family sword, move cookie_blade<br>C#: DMG 22, range 2, light 9, heavy 20, posture 18, move cookie_blade, durability 40 | `web/src/game/data/items.ts:147`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:127`<br>`web/server/fixtures/v1-seed.sql:20`<br>`web/server/seed.sql:51` | — | 2 | Existing early Cookie rewards/inputs; boss slot not asserted |
| `wpn_cookie_pick` | tool | Cookie's Pickaxe; weapon; main; 4 | Cookie's Pickaxe; Weapon; MainHand; Cookie | web: DMG 16, range 1.7, light 8, heavy 16, family pick, move cookie_pick<br>C#: DMG 16, range 1.7, light 8, heavy 18, posture 12, move cookie_pick, durability 40 | `web/src/game/data/items.ts:148`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:128`<br>`web/server/fixtures/v1-seed.sql:21`<br>`web/server/seed.sql:52` | — | 2 | Existing early Cookie rewards/inputs; boss slot not asserted |
| `wpn_copper_pick` | tool | Copper Pick; weapon; main; 3; forge L2 | Copper Pick; Tool; MainHand; Copper; None rank 0 | web: DMG 9, range 1.6, light 8, heavy 16, family pick, move pick<br>C#: DMG 9, range 1.6, light 8, heavy 18, posture 12, move pick, durability 20 | `web/src/game/data/items.ts:126`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:124`<br>`web/server/fixtures/v1-seed.sql:17`<br>`web/server/seed.sql:31` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_copper_sword` | weapon | Copper Sword; weapon; main; 3; forge L3 | Copper Sword; Weapon; MainHand; Copper; None rank 0 | web: DMG 14, range 1.9, light 9, heavy 18, family sword, move sword<br>C#: DMG 14, range 1.9, light 9, heavy 18, posture 14, move sword, durability 20 | `web/src/game/data/items.ts:127`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:125`<br>`web/server/fixtures/v1-seed.sql:18`<br>`web/server/seed.sql:32` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_crownbreaker_axe` | weapon | Crownbreaker Axe; weapon; main; 7; blacksmith L14 | — | web: DMG 50, range 1.95, light 12, heavy 24, family axe, move axe | `web/src/game/data/items.ts:145`<br>`web/server/seed.sql:49` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_ember_bow` | weapon | Emberstring Bow; weapon; main; 6; enchanter L10 | — | web: DMG 33, range 13.5, light 9, heavy 19, family bow, move bow | `web/src/game/data/items.ts:232`<br>`web/server/seed.sql:137` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `wpn_ember_sword` | weapon | Emberforged Sword; weapon; main; 5; enchanter L9 | — | web: DMG 28, range 2.05, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:136`<br>`web/server/seed.sql:41` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `wpn_fangbreaker` | tool | Fangbreaker Pickaxe; weapon; main; 6; blacksmith L7 | — | web: DMG 18, range 1.7, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:146`<br>`web/server/seed.sql:50` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_finlay_longsword` | weapon | Finlay's Longsword; weapon; main; 6 | — | web: DMG 40, range 2.35, light 10, heavy 21, family greatsword, move finlay | `web/src/game/data/items.ts:150`<br>`web/server/seed.sql:54` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_finster_longsword` | weapon | — | Finster's Longsword; Weapon; MainHand; Starforged | C#: DMG 44, range 2.4, light 8, heavy 18, posture 30, move finster, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:164` | — | 13 | Native Void theme matches this rung; Voidstone items are not deposits |
| `wpn_fists` | other | Fists; weapon; main; 0 | Fists; Weapon; MainHand; None | web: DMG 4, range 1.2, light 6, heavy 14, family fists, move fists<br>C#: DMG 4, range 1.2, light 6, heavy 14, posture 4, move fists | `web/src/game/data/items.ts:123`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:90 + Packages/com.veyrmarch.content/Runtime/Defs.cs:280`<br>`web/server/fixtures/v1-seed.sql:6`<br>`web/server/seed.sql:28` | — | Untiered | Currency or unarmed fallback, not equipment progression |
| `wpn_frostbite` | tool | — | Frostbite Pickaxe; Tool; MainHand; Frostbite | C#: DMG 20, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:150` | — | 5 | Existing C# frost-themed mine/reward family; review ore vs alloy label |
| `wpn_grave_blade` | weapon | Grave King's Blade; weapon; main; 7 | Grave King's Blade; Weapon; MainHand; Soulbreaker | web: DMG 52, range 2.45, light 11, heavy 22, family greatsword, move greatsword<br>C#: DMG 30, range 1.8, light 8, heavy 18, posture 12, move sword, durability 40 | `web/src/game/data/items.ts:192`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:146`<br>`web/server/seed.sql:104` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_grave_staff` | weapon | Grave Iron Staff; weapon; main; 7; enchanter L15 | — | web: DMG 20, range 2, light 8, heavy 16, family staff, move spear | `web/src/game/data/items.ts:143`<br>`web/server/seed.sql:47` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_graveiron_axe` | weapon | Grave Iron Axe; weapon; main; 7; blacksmith L14 | — | web: DMG 44, range 1.95, light 12, heavy 24, family axe, move axe | `web/src/game/data/items.ts:191`<br>`web/server/seed.sql:103` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_graveiron_dagger` | weapon | Grave Iron Dirk; weapon; main; 7; blacksmith L14 | — | web: DMG 28, range 1.6, light 7, heavy 14, family dagger, move knife | `web/src/game/data/items.ts:202`<br>`web/server/seed.sql:113` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_graveiron_sword` | weapon | Grave Iron Sword; weapon; main; 7; blacksmith L14 | — | web: DMG 39, range 2.15, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:190`<br>`web/server/seed.sql:102` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_heartwood_axe` | weapon | Heartwood Hatchet; weapon; main; 4; blacksmith L5 | — | web: DMG 30, range 1.95, light 12, heavy 24, family axe, move axe | `web/src/game/data/items.ts:144`<br>`web/server/seed.sql:48` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `wpn_home_blackiron_pick` | tool | Black Iron Pick; weapon; main; 6; base_anvil L11 S2 | — | web: DMG 19, range 1.7, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:260`<br>`web/server/migrations/GP-homesteads.sql:142`<br>`web/server/seed.sql:156` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_home_bronze_mace` | weapon | Bronze Mace; weapon; main; 3; base_anvil L1 S1 | — | web: DMG 18, range 1.8, light 11, heavy 22, family mace, move mace | `web/src/game/data/items.ts:262`<br>`web/server/migrations/GP-homesteads.sql:144`<br>`web/server/seed.sql:158` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_home_bronze_pick` | tool | Bronze Pick; weapon; main; 3; base_workbench L1 S1 | — | web: DMG 10, range 1.6, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:258`<br>`web/server/migrations/GP-homesteads.sql:140`<br>`web/server/seed.sql:154` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_home_bronze_sword` | weapon | Bronze Sword; weapon; main; 3; base_anvil L1 S1 | — | web: DMG 16, range 1.95, light 9, heavy 18, family sword, move sword | `web/src/game/data/items.ts:261`<br>`web/server/migrations/GP-homesteads.sql:143`<br>`web/server/seed.sql:157` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_home_forged_axe` | weapon | Riveted War Axe; weapon; main; 5; base_anvil L8 S2 | — | web: DMG 29, range 2.5, light 15, heavy 27, family axe, move axe | `web/src/game/data/items.ts:240`<br>`web/server/migrations/GP-homesteads.sql:126`<br>`web/server/seed.sql:140` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_home_forged_blade` | weapon | Hearthforged Blade; weapon; main; 4; base_forge L1 S1 | — | web: DMG 21, range 2.4, light 12, heavy 23, family sword, move sword | `web/src/game/data/items.ts:239`<br>`web/server/migrations/GP-homesteads.sql:125`<br>`web/server/seed.sql:139` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_home_gold_greatsword` | weapon | Gilded Greatsword; weapon; main; 6; base_anvil L11 S2 | — | web: DMG 40, range 2.5, light 15, heavy 30, family greatsword, move greatsword | `web/src/game/data/items.ts:265`<br>`web/server/migrations/GP-homesteads.sql:147`<br>`web/server/seed.sql:161` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_home_ruby_blade` | weapon | Rubyheart Blade; weapon; main; 6; base_jeweller L12 S2 | — | web: DMG 35, range 2.15, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:266`<br>`web/server/migrations/GP-homesteads.sql:148`<br>`web/server/seed.sql:162` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `wpn_home_silver_spear` | weapon | Silver Glaive; weapon; main; 5; base_anvil L8 S2 | — | web: DMG 25, range 2.85, light 10, heavy 20, family spear, move spear | `web/src/game/data/items.ts:264`<br>`web/server/migrations/GP-homesteads.sql:146`<br>`web/server/seed.sql:160` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_home_silver_sword` | weapon | Silver Longsword; weapon; main; 5; base_anvil L8 S2 | — | web: DMG 27, range 2.1, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:263`<br>`web/server/migrations/GP-homesteads.sql:145`<br>`web/server/seed.sql:159` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_home_steel_pick` | tool | Steel Pick; weapon; main; 5; base_anvil L7 S2 | — | web: DMG 15, range 1.65, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:259`<br>`web/server/migrations/GP-homesteads.sql:141`<br>`web/server/seed.sql:155` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_home_tongspear` | weapon | Ember-Tip Spear; weapon; main; 5; base_forge L8 S2 | — | web: DMG 30, range 3.3, light 14, heavy 25, family spear, move spear | `web/src/game/data/items.ts:244`<br>`web/server/migrations/GP-homesteads.sql:130`<br>`web/server/seed.sql:144` | — | 5 | Fire or jewel branch on proposed ember/frost rung; not extra ore slots |
| `wpn_horn_recurve` | weapon | Horn Recurve; weapon; main; 4; bench L6 | — | web: DMG 22, range 11.5, light 8, heavy 17, family bow, move bow | `web/src/game/data/items.ts:230`<br>`web/server/seed.sql:135` | — | 2 | Early wood/bone craft branch; preserve previous-bow input |
| `wpn_hunting_bow` | weapon | Hunting Bow; weapon; main; 2; bench L2 | — | web: DMG 12, range 9, light 8, heavy 16, family bow, move bow | `web/src/game/data/items.ts:228`<br>`web/server/seed.sql:133` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_infernal_gs` | weapon | — | Infernal Greatsword; Weapon; MainHand; Magma | C#: DMG 38, range 1.8, light 8, heavy 18, posture 12, move greatsword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:155` | — | 10 | Infernal native deposit and rewards fit the proposed heat rung |
| `wpn_iron_axe` | weapon | Iron Axe; weapon; main; 4; blacksmith L5 | — | web: DMG 23, range 1.9, light 12, heavy 24, family axe, move axe | `web/src/game/data/items.ts:130`<br>`web/server/seed.sql:35` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_iron_mace` | weapon | Iron Mace; weapon; main; 4; blacksmith L5 | — | web: DMG 21, range 1.8, light 11, heavy 22, family mace, move mace | `web/src/game/data/items.ts:131`<br>`web/server/seed.sql:36` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_iron_pick` | tool | Iron Pick; weapon; main; 4; forge L5 | — | web: DMG 12, range 1.6, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:129`<br>`web/server/seed.sql:34` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_iron_spear` | weapon | Iron Spear; weapon; main; 4; blacksmith L5 | — | web: DMG 18, range 2.7, light 9, heavy 18, family spear, move spear | `web/src/game/data/items.ts:132`<br>`web/server/seed.sql:37` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_iron_sword` | weapon | Iron Sword; weapon; main; 4; forge L5 | Iron Sword; Weapon; MainHand; Royal; Blacksmithing rank 2 | web: DMG 19, range 2, light 10, heavy 20, family sword, move sword<br>C#: DMG 20, range 1.9, light 8, heavy 18, posture 16, move sword, durability 20 | `web/src/game/data/items.ts:128`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:126`<br>`web/server/fixtures/v1-seed.sql:19`<br>`web/server/seed.sql:33` | — | 2 | Bronze/iron equipment or support material for the Layer 1 rung |
| `wpn_ironwood_spear` | weapon | Ironwood Spear; weapon; main; 4; blacksmith L1 | — | web: DMG 20, range 2.75, light 9, heavy 18, family spear, move spear | `web/src/game/data/items.ts:225`<br>`web/server/seed.sql:132` | — | 4 | Ranger/wood branch appropriate for this rung; current tool and bow inputs remain separate |
| `wpn_ironwood_staff` | weapon | Ironwood Staff; weapon; main; 5; enchanter L9 | — | web: DMG 12, range 2, light 8, heavy 16, family staff, move spear | `web/src/game/data/items.ts:141`<br>`web/server/seed.sql:45` | — | 4 | Ranger/wood branch appropriate for this rung; current tool and bow inputs remain separate |
| `wpn_ironwood_warbow` | weapon | Ironwood Warbow; weapon; main; 5; bench L8 | — | web: DMG 29, range 13, light 9, heavy 19, family bow, move bow | `web/src/game/data/items.ts:231`<br>`web/server/seed.sql:136` | — | 4 | Ranger/wood branch appropriate for this rung; current tool and bow inputs remain separate |
| `wpn_knightfall` | weapon | — | Knightfall Greatsword; Weapon; MainHand; Royal | C#: DMG 28, range 2.2, light 14, heavy 26, posture 28, move greatsword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:140` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_magma_drill` | tool | — | Magma Drill; Tool; MainHand; Magma | C#: DMG 24, range 1.8, light 8, heavy 18, posture 12, move drill, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:156` | — | 10 | Infernal native deposit and rewards fit the proposed heat rung |
| `wpn_mire_staff` | weapon | — | Mire Staff; Weapon; MainHand; Rotbreaker | C#: DMG 12, range 2.4, light 8, heavy 18, posture 12, move staff, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:143` | — | 8 | Mire crystal/native Mire rewards fit the proposed spirit/wild rung |
| `wpn_oak_longbow` | weapon | Oak Longbow; weapon; main; 3; bench L4 | — | web: DMG 17, range 10.5, light 8, heavy 17, family bow, move bow | `web/src/game/data/items.ts:229`<br>`web/server/seed.sql:134` | — | 2 | Early wood/bone craft branch; preserve previous-bow input |
| `wpn_oak_staff` | weapon | Oak Staff; weapon; main; 3; bench L6 | — | web: DMG 9, range 2, light 8, heavy 16, family staff, move spear | `web/src/game/data/items.ts:140`<br>`web/server/seed.sql:44` | — | 2 | Early wood/bone craft branch; preserve previous-bow input |
| `wpn_pharaoh_blade` | weapon | — | Pharaoh's Blade; Weapon; MainHand; Sunbreaker | C#: DMG 34, range 1.8, light 8, heavy 18, posture 12, move sword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:152` | — | 6 | Existing Sunstone and C# sun-themed rewards fit the sunstone candidate |
| `wpn_rotbreaker` | tool | — | Rotbreaker Pickaxe; Tool; MainHand; Rotbreaker | C#: DMG 18, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:144` | — | 8 | Mire crystal/native Mire rewards fit the proposed spirit/wild rung |
| `wpn_royal_pick` | tool | — | Royal Pickaxe; Tool; MainHand; Royal | C#: DMG 18, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:141` | — | 4 | Black Iron recipes or adjacent native Knight reward branch |
| `wpn_smacko` | weapon | Smacko; weapon; main; 5 | Smacko; Weapon; MainHand; Cookie | web: DMG 28, range 1.9, light 6, heavy 13, family sword, move smacko<br>C#: DMG 18, range 1.8, light 6, heavy 12, posture 20, move smacko, durability 40 | `web/src/game/data/items.ts:149`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:139`<br>`web/server/fixtures/v1-seed.sql:23`<br>`web/server/seed.sql:53` | — | 3 | Mid-early hunting or story reward, not a required material gate |
| `wpn_soulbreaker` | tool | — | Soulbreaker Pickaxe; Tool; MainHand; Soulbreaker | C#: DMG 20, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:147` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_soulbreaker_pick` | tool | Soulbreaker Pickaxe; weapon; main; 7 | — | web: DMG 22, range 1.7, light 8, heavy 16, family pick, move pick | `web/src/game/data/items.ts:193`<br>`web/server/seed.sql:105` | — | 7 | Preserve the established Grave Iron deposit and its crafted/reward family |
| `wpn_starforged` | tool | — | Starforged Pickaxe; Tool; MainHand; Starforged | C#: DMG 26, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:162` | — | 14 | Existing Celestium and celestial rewards match this rung |
| `wpn_steel_dagger` | weapon | Steel Dagger; weapon; main; 5; blacksmith L7 | — | web: DMG 19, range 1.55, light 6, heavy 12, family dagger, move knife | `web/src/game/data/items.ts:134`<br>`web/server/seed.sql:39` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_steel_greatsword` | weapon | Steel Greatsword; weapon; main; 5; blacksmith L7 | — | web: DMG 35, range 2.45, light 15, heavy 30, family greatsword, move greatsword | `web/src/game/data/items.ts:135`<br>`web/server/seed.sql:40` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_steel_spear` | weapon | Steel Pike; weapon; main; 5; blacksmith L7 | — | web: DMG 24, range 2.8, light 10, heavy 20, family spear, move spear | `web/src/game/data/items.ts:200`<br>`web/server/seed.sql:111` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_steel_sword` | weapon | Steel Sword; weapon; main; 5; blacksmith L7 | — | web: DMG 26, range 2.05, light 10, heavy 20, family sword, move sword | `web/src/game/data/items.ts:133`<br>`web/server/seed.sql:38` | — | 3 | Refined or crafted on steel/silver/gold rung |
| `wpn_stevie_flipper` | weapon | Stevie's Flipper; weapon; main; 4 | — | web: DMG 34, range 2.1, light 12, heavy 24, family mace, move mace | `web/src/game/data/items.ts:152`<br>`web/server/migrations/STEVIE-01.sql:10`<br>`web/server/seed.sql:56` | — | 15 | Existing Stevie reward ID; post-victory only in proposed graph |
| `wpn_stone_hammer` | weapon | — | Stone Hammer; Weapon; MainHand; None; Blacksmithing rank 0 | C#: DMG 12, range 1.5, light 10, heavy 22, posture 28, move hammer, durability 20 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:33` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_stone_hatchet` | tool | Stone Hatchet; weapon; main; 2; bench L1 | — | web: DMG 10, range 1.8, light 10, heavy 20, family axe, move axe | `web/src/game/data/items.ts:221`<br>`web/server/seed.sql:128` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_stone_knife` | weapon | Stone Knife; weapon; main; 1; hand L1 | Stone Knife; Weapon; MainHand; Hand; None rank 0 | web: DMG 10, range 1.5, light 7, heavy 14, family dagger, move knife<br>C#: DMG 10, range 1.5, light 7, heavy 14, posture 8, move knife, durability 20 | `web/src/game/data/items.ts:124`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:122`<br>`web/server/fixtures/v1-seed.sql:15`<br>`web/server/seed.sql:29` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_stone_pick` | tool | Stone Pick; weapon; main; 2; bench L1 | Stone Pick; Tool; MainHand; Stone; None rank 0 | web: DMG 7, range 1.6, light 8, heavy 16, family pick, move pick<br>C#: DMG 7, range 1.6, light 8, heavy 18, posture 12, move pick, durability 20 | `web/src/game/data/items.ts:125`<br>`Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:123`<br>`web/server/fixtures/v1-seed.sql:16`<br>`web/server/seed.sql:30` | — | 1 | Starter hand-work or early wood/stone/copper equipment |
| `wpn_sunbreaker` | tool | — | Sunbreaker Pickaxe; Tool; MainHand; Sunbreaker | C#: DMG 22, range 1.8, light 8, heavy 18, posture 12, move pick, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:153` | — | 6 | Existing Sunstone and C# sun-themed rewards fit the sunstone candidate |
| `wpn_tidebreaker` | weapon | — | Tidebreaker; Weapon; MainHand; Abyssal | C#: DMG 36, range 1.8, light 8, heavy 18, posture 12, move sword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:158` | — | 11 | Native Abyssal Crystal and drowned rewards fit abyssal candidate; do not conflate with iron |
| `wpn_wyrmfang` | weapon | — | Wyrmfang; Weapon; MainHand; Frostbite | C#: DMG 32, range 1.8, light 8, heavy 18, posture 12, move greatsword, durability 40 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:149` | — | 5 | Existing C# frost-themed mine/reward family; review ore vs alloy label |

## Web seam keys (separate namespace)

| Ore key | Item ID | Required pick tier | Hits | Yield | Item tier | Source |
| --- | --- | --- | --- | --- | --- | --- |
| `stone` | `mat_stone` | 2 | 3 | 3 | 0 | `web/src/game/data/mining.ts:11` |
| `copper` | `mat_copper` | 2 | 4 | 3 | 3 | `web/src/game/data/mining.ts:12` |
| `coal` | `mat_coal` | 3 | 4 | 3 | 3 | `web/src/game/data/mining.ts:13` |
| `iron` | `mat_iron` | 4 | 5 | 3 | 4 | `web/src/game/data/mining.ts:14` |
| `blackiron` | `mat_black_iron` | 6 | 6 | 2 | 6 | `web/src/game/data/mining.ts:15` |
| `graveiron` | `mat_grave_iron` | 7 | 7 | 2 | 7 | `web/src/game/data/mining.ts:16` |
| `tin` | `mat_tin` | 2 | 4 | 3 | 2 | `web/src/game/data/mining.ts:17` |
| `amethyst` | `gem_amethyst` | 3 | 5 | 1 | 3 | `web/src/game/data/mining.ts:18` |
| `silver` | `mat_silver` | 4 | 5 | 2 | 4 | `web/src/game/data/mining.ts:19` |
| `gold` | `mat_gold` | 4 | 6 | 2 | 5 | `web/src/game/data/mining.ts:20` |
| `sapphire` | `gem_sapphire` | 6 | 7 | 1 | 5 | `web/src/game/data/mining.ts:21` |
| `ruby` | `gem_ruby` | 6 | 7 | 1 | 6 | `web/src/game/data/mining.ts:22` |

## C# node keys (separate namespace)

| Node ID | Display name | Yield item | Required ToolTier | Required seal | Source |
| --- | --- | --- | --- | --- | --- |
| `node_wood` | Tree | `mat_wood` | Hand | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:281` |
| `node_flint` | Flint | `mat_flint` | Hand | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:282` |
| `node_stone` | Stone | `mat_stone` | Hand | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:283` |
| `node_fibre` | Fibre | `mat_fibre` | Hand | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:284` |
| `node_bone` | Bone | `mat_bone` | Hand | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:285` |
| `node_copper` | Copper Creek | `mat_copper` | Stone | — | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:286` |
| `node_iron` | Iron Vein | `mat_iron` | Cookie | seal_cookie | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:287` |
| `node_froststeel` | Froststeel | `mat_froststeel` | Frostbite | seal_wyrm | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:288` |
| `node_mire` | Mire Crystal | `mat_mire_crystal` | Rotbreaker | seal_mire | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:289` |
| `node_grave` | Grave Iron | `mat_grave_iron` | Soulbreaker | seal_grave | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:290` |
| `node_sun` | Sunstone | `mat_sunstone` | Sunbreaker | seal_pharaoh | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:291` |
| `node_infernal` | Infernal Ore | `mat_infernal` | Magma | seal_titan | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:292` |
| `node_abyssal` | Abyssal Crystal | `mat_abyssal` | Abyssal | seal_queen | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:293` |
| `node_celestium` | Celestium | `mat_celestium` | Starforged | seal_guardian | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:294` |

## SQL snapshot differences from current web item fields

| Item ID | SQL source | Differences |
| --- | --- | --- |
| `mat_copper` | `web/server/fixtures/v1-seed.sql:13` | tier: 0 (current 3) |
| `mat_iron` | `web/server/fixtures/v1-seed.sql:14` | tier: 0 (current 4) |
| `wpn_smacko` | `web/server/fixtures/v1-seed.sql:23` | damage: 18 (current 28); tier: 4 (current 5) |
| `arm_cloth` | `web/server/fixtures/v1-seed.sql:25` | name: "Cloth" (current "Village Wool"); slot: "none" (current "chest") |

The web also defines 72 seam placements (`seam_<zone>_<ore>_<index>`), 86 gather-node placements and 5 sealed finds (`web/src/game/data/mining.ts:30–65, 104–110`; `web/src/game/data/world.ts:127–169`). They are placements or caches, not additional ore families. Each ore/seam key and C# node key maps to the proposed placement of its yield item above.

## Recipe ID cross-reference

136 web and 8 C# definitions, 138 unique recipe IDs across both. A recipe inherits the **proposed placement of its output** for this audit; its inputs and unlock fields do not change. IDs reused across runtimes have separate rows because their recipe definitions may differ. For example, the web Copper Pick recipe consumes a Stone Pick, whereas C# authored recipes use their own station and input model.

| Recipe ID | Runtime | Output item | Current unlock fields | Source |
| --- | --- | --- | --- | --- |
| `recipe_graveiron_sword` | Web + SQL | `wpn_graveiron_sword` | blacksmith; L14 | `web/src/game/data/items.ts:356` |
| `recipe_graveiron_axe` | Web + SQL | `wpn_graveiron_axe` | blacksmith; L14 | `web/src/game/data/items.ts:357` |
| `recipe_gi_head` | Web + SQL | `arm_gi_head` | armourer; L14 | `web/src/game/data/items.ts:358` |
| `recipe_gi_chest` | Web + SQL | `arm_gi_chest` | armourer; L14 | `web/src/game/data/items.ts:359` |
| `recipe_gi_hands` | Web + SQL | `arm_gi_hands` | armourer; L14 | `web/src/game/data/items.ts:360` |
| `recipe_gi_legs` | Web + SQL | `arm_gi_legs` | armourer; L14 | `web/src/game/data/items.ts:361` |
| `recipe_gi_feet` | Web + SQL | `arm_gi_feet` | armourer; L14 | `web/src/game/data/items.ts:362` |
| `recipe_last_rites` | Web + SQL | `cons_last_rites` | alchemist; L14 | `web/src/game/data/items.ts:363` |
| `recipe_stone_knife` | Web + SQL | `wpn_stone_knife` | hand; L1 | `web/src/game/data/items.ts:365` |
| `recipe_bandage` | Web + SQL | `cons_bandage` | hand; L1 | `web/src/game/data/items.ts:366` |
| `recipe_stump_shield` | Web + SQL | `arm_stump_shield` | bench; L1 | `web/src/game/data/items.ts:368` |
| `recipe_stone_pick` | Web + SQL | `wpn_stone_pick` | bench; L1 | `web/src/game/data/items.ts:369` |
| `recipe_leather_head` | Web + SQL | `arm_leather_head` | bench; L2 | `web/src/game/data/items.ts:370` |
| `recipe_leather_chest` | Web + SQL | `arm_leather_chest` | bench; L2 | `web/src/game/data/items.ts:371` |
| `recipe_leather_hands` | Web + SQL | `arm_leather_hands` | bench; L2 | `web/src/game/data/items.ts:372` |
| `recipe_leather_legs` | Web + SQL | `arm_leather_legs` | bench; L2 | `web/src/game/data/items.ts:373` |
| `recipe_leather_feet` | Web + SQL | `arm_leather_feet` | bench; L2 | `web/src/game/data/items.ts:374` |
| `recipe_copper_sword` | Web + SQL | `wpn_copper_sword` | forge; L3 | `web/src/game/data/items.ts:376` |
| `recipe_copper_pick` | Web + SQL | `wpn_copper_pick` | forge; L2 | `web/src/game/data/items.ts:377` |
| `recipe_iron_sword` | Web + SQL | `wpn_iron_sword` | forge; L5 | `web/src/game/data/items.ts:378` |
| `recipe_iron_pick` | Web + SQL | `wpn_iron_pick` | forge; L5 | `web/src/game/data/items.ts:379` |
| `recipe_steel` | Web + SQL | `mat_steel` | blacksmith; L6 | `web/src/game/data/items.ts:381` |
| `recipe_iron_axe` | Web + SQL | `wpn_iron_axe` | blacksmith; L5 | `web/src/game/data/items.ts:382` |
| `recipe_iron_mace` | Web + SQL | `wpn_iron_mace` | blacksmith; L5 | `web/src/game/data/items.ts:383` |
| `recipe_iron_spear` | Web + SQL | `wpn_iron_spear` | blacksmith; L5 | `web/src/game/data/items.ts:384` |
| `recipe_steel_sword` | Web + SQL | `wpn_steel_sword` | blacksmith; L7 | `web/src/game/data/items.ts:385` |
| `recipe_steel_dagger` | Web + SQL | `wpn_steel_dagger` | blacksmith; L7 | `web/src/game/data/items.ts:386` |
| `recipe_steel_greatsword` | Web + SQL | `wpn_steel_greatsword` | blacksmith; L7 | `web/src/game/data/items.ts:387` |
| `recipe_heartwood_axe` | Web + SQL | `wpn_heartwood_axe` | blacksmith; L5 | `web/src/game/data/items.ts:388` |
| `recipe_crownbreaker_axe` | Web + SQL | `wpn_crownbreaker_axe` | blacksmith; L14 | `web/src/game/data/items.ts:389` |
| `recipe_fangbreaker` | Web + SQL | `wpn_fangbreaker` | blacksmith; L7 | `web/src/game/data/items.ts:390` |
| `recipe_blackiron_sword` | Web + SQL | `wpn_blackiron_sword` | blacksmith; L10 | `web/src/game/data/items.ts:391` |
| `recipe_iron_shield` | Web + SQL | `arm_iron_shield` | armourer; L5 | `web/src/game/data/items.ts:393` |
| `recipe_steel_kite` | Web + SQL | `arm_steel_kite` | armourer; L7 | `web/src/game/data/items.ts:394` |
| `recipe_iron_head` | Web + SQL | `arm_iron_head` | armourer; L5 | `web/src/game/data/items.ts:395` |
| `recipe_iron_chest` | Web + SQL | `arm_iron_chest` | armourer; L5 | `web/src/game/data/items.ts:396` |
| `recipe_iron_hands` | Web + SQL | `arm_iron_hands` | armourer; L5 | `web/src/game/data/items.ts:397` |
| `recipe_iron_legs` | Web + SQL | `arm_iron_legs` | armourer; L5 | `web/src/game/data/items.ts:398` |
| `recipe_iron_feet` | Web + SQL | `arm_iron_feet` | armourer; L5 | `web/src/game/data/items.ts:399` |
| `recipe_steel_head` | Web + SQL | `arm_steel_head` | armourer; L7 | `web/src/game/data/items.ts:400` |
| `recipe_steel_chest` | Web + SQL | `arm_steel_chest` | armourer; L7 | `web/src/game/data/items.ts:401` |
| `recipe_steel_hands` | Web + SQL | `arm_steel_hands` | armourer; L7 | `web/src/game/data/items.ts:402` |
| `recipe_steel_legs` | Web + SQL | `arm_steel_legs` | armourer; L7 | `web/src/game/data/items.ts:403` |
| `recipe_steel_feet` | Web + SQL | `arm_steel_feet` | armourer; L7 | `web/src/game/data/items.ts:404` |
| `recipe_hound_head` | Web + SQL | `arm_hound_head` | armourer; L7 | `web/src/game/data/items.ts:405` |
| `recipe_hound_chest` | Web + SQL | `arm_hound_chest` | armourer; L7 | `web/src/game/data/items.ts:406` |
| `recipe_hound_hands` | Web + SQL | `arm_hound_hands` | armourer; L7 | `web/src/game/data/items.ts:407` |
| `recipe_hound_legs` | Web + SQL | `arm_hound_legs` | armourer; L7 | `web/src/game/data/items.ts:408` |
| `recipe_hound_feet` | Web + SQL | `arm_hound_feet` | armourer; L7 | `web/src/game/data/items.ts:409` |
| `recipe_draught` | Web + SQL | `cons_draught` | alchemist; L1 | `web/src/game/data/items.ts:411` |
| `recipe_greater_draught` | Web + SQL | `cons_greater_draught` | alchemist; L8 | `web/src/game/data/items.ts:412` |
| `recipe_rot_tonic` | Web + SQL | `cons_rot_tonic` | alchemist; L8 | `web/src/game/data/items.ts:413` |
| `recipe_ash_staff` | Web + SQL | `wpn_ash_staff` | bench; L3 | `web/src/game/data/items.ts:415` |
| `recipe_oak_staff` | Web + SQL | `wpn_oak_staff` | bench; L6 | `web/src/game/data/items.ts:416` |
| `recipe_ironwood_staff` | Web + SQL | `wpn_ironwood_staff` | enchanter; L9 | `web/src/game/data/items.ts:417` |
| `recipe_amethyst_staff` | Web + SQL | `wpn_amethyst_staff` | enchanter; L12 | `web/src/game/data/items.ts:418` |
| `recipe_grave_staff` | Web + SQL | `wpn_grave_staff` | enchanter; L15 | `web/src/game/data/items.ts:419` |
| `recipe_ember_shard` | Web + SQL | `mat_ember_shard` | enchanter; L8 | `web/src/game/data/items.ts:420` |
| `recipe_ember_sword` | Web + SQL | `wpn_ember_sword` | enchanter; L9 | `web/src/game/data/items.ts:421` |
| `recipe_hunting_bow` | Web + SQL | `wpn_hunting_bow` | bench; L2 | `web/src/game/data/items.ts:423` |
| `recipe_oak_longbow` | Web + SQL | `wpn_oak_longbow` | bench; L4 | `web/src/game/data/items.ts:424` |
| `recipe_horn_recurve` | Web + SQL | `wpn_horn_recurve` | bench; L6 | `web/src/game/data/items.ts:425` |
| `recipe_ironwood_warbow` | Web + SQL | `wpn_ironwood_warbow` | bench; L8 | `web/src/game/data/items.ts:426` |
| `recipe_ember_bow` | Web + SQL | `wpn_ember_bow` | enchanter; L10 | `web/src/game/data/items.ts:427` |
| `recipe_bread` | Web + SQL | `cons_bread` | cook; L1 | `web/src/game/data/items.ts:429` |
| `recipe_roast` | Web + SQL | `cons_roast` | cook; L1 | `web/src/game/data/items.ts:430` |
| `recipe_stew` | Web + SQL | `cons_stew` | cook; L5 | `web/src/game/data/items.ts:431` |
| `recipe_steel_spear` | Web + SQL | `wpn_steel_spear` | blacksmith; L7 | `web/src/game/data/items.ts:432` |
| `recipe_blackiron_mace` | Web + SQL | `wpn_blackiron_mace` | blacksmith; L10 | `web/src/game/data/items.ts:433` |
| `recipe_graveiron_dagger` | Web + SQL | `wpn_graveiron_dagger` | blacksmith; L14 | `web/src/game/data/items.ts:434` |
| `recipe_gi_shield` | Web + SQL | `arm_gi_shield` | armourer; L14 | `web/src/game/data/items.ts:435` |
| `recipe_bone_broth` | Web + SQL | `cons_bone_broth` | cook; L1 | `web/src/game/data/items.ts:437` |
| `recipe_hunter_bracers` | Web + SQL | `arm_hunter_hands` | bench; L1 | `web/src/game/data/items.ts:438` |
| `recipe_meat_skewer` | Web + SQL | `cons_meat_skewer` | cook; L1 | `web/src/game/data/items.ts:439` |
| `recipe_jerky` | Web + SQL | `cons_jerky` | cook; L1 | `web/src/game/data/items.ts:440` |
| `recipe_marrow_pie` | Web + SQL | `cons_marrow_pie` | cook; L1 | `web/src/game/data/items.ts:441` |
| `recipe_stone_hatchet` | Web + SQL | `wpn_stone_hatchet` | bench; L1 | `web/src/game/data/items.ts:442` |
| `recipe_oak_shield` | Web + SQL | `arm_oak_shield` | bench; L1 | `web/src/game/data/items.ts:443` |
| `recipe_ironwood_spear` | Web + SQL | `wpn_ironwood_spear` | blacksmith; L1 | `web/src/game/data/items.ts:444` |
| `recipe_boar_roast` | Web + SQL | `cons_boar_roast` | cook; L5 | `web/src/game/data/items.ts:445` |
| `recipe_home_oak_buckler` | Web + SQL | `arm_home_buckler` | base_workbench; L1; S1 | `web/src/game/data/items.ts:296` |
| `recipe_home_blade` | Web + SQL | `wpn_home_forged_blade` | base_forge; L1; S1 | `web/src/game/data/items.ts:297` |
| `recipe_home_axe` | Web + SQL | `wpn_home_forged_axe` | base_anvil; L8; S2 | `web/src/game/data/items.ts:298` |
| `recipe_home_salve` | Web + SQL | `cons_home_salve` | base_alchemy; L1; S1 | `web/src/game/data/items.ts:299` |
| `recipe_home_vest` | Web + SQL | `arm_home_hardened_vest` | base_rack; L1; S1 | `web/src/game/data/items.ts:300` |
| `recipe_home_ember_spear` | Web + SQL | `wpn_home_tongspear` | base_forge; L8; S2 | `web/src/game/data/items.ts:301` |
| `recipe_home_balm` | Web + SQL | `cons_home_balm` | base_alchemy; L5; S2 | `web/src/game/data/items.ts:302` |
| `recipe_home_trail_boots` | Web + SQL | `arm_home_hound_boots` | base_rack; L6; S2 | `web/src/game/data/items.ts:303` |
| `recipe_home_ironband` | Web + SQL | `arm_home_band_shield` | base_workbench; L5; S2 | `web/src/game/data/items.ts:304` |
| `recipe_home_rivet_iron` | Web + SQL | `arm_home_rivet_legs` | base_anvil; L1; S1 | `web/src/game/data/items.ts:305` |
| `recipe_home_charcoal` | Web + SQL | `mat_coal` | base_furnace; L1; S1 | `web/src/game/data/items.ts:306` |
| `recipe_home_bronze_bar` | Web + SQL | `mat_bronze_bar` | base_furnace; L1; S1 | `web/src/game/data/items.ts:307` |
| `recipe_home_brick` | Web + SQL | `mat_brick` | base_furnace; L1; S1 | `web/src/game/data/items.ts:308` |
| `recipe_home_glass` | Web + SQL | `mat_glass` | base_furnace; L1; S1 | `web/src/game/data/items.ts:309` |
| `recipe_home_steel` | Web + SQL | `mat_steel` | base_furnace; L6; S2 | `web/src/game/data/items.ts:310` |
| `recipe_home_silver_bar` | Web + SQL | `mat_silver_bar` | base_furnace; L7; S2 | `web/src/game/data/items.ts:311` |
| `recipe_home_gold_bar` | Web + SQL | `mat_gold_bar` | base_furnace; L9; S2 | `web/src/game/data/items.ts:312` |
| `recipe_home_plank` | Web + SQL | `mat_plank` | base_sawmill; L1; S1 | `web/src/game/data/items.ts:313` |
| `recipe_home_bronze_pick` | Web + SQL | `wpn_home_bronze_pick` | base_workbench; L1; S1 | `web/src/game/data/items.ts:314` |
| `recipe_home_bronze_shield` | Web + SQL | `arm_home_bronze_shield` | base_workbench; L1; S1 | `web/src/game/data/items.ts:315` |
| `recipe_home_bronze_sword` | Web + SQL | `wpn_home_bronze_sword` | base_anvil; L1; S1 | `web/src/game/data/items.ts:316` |
| `recipe_home_bronze_mace` | Web + SQL | `wpn_home_bronze_mace` | base_anvil; L1; S1 | `web/src/game/data/items.ts:317` |
| `recipe_home_bronze_head` | Web + SQL | `arm_home_bronze_head` | base_anvil; L1; S1 | `web/src/game/data/items.ts:318` |
| `recipe_home_bronze_chest` | Web + SQL | `arm_home_bronze_chest` | base_anvil; L1; S1 | `web/src/game/data/items.ts:319` |
| `recipe_home_bronze_hands` | Web + SQL | `arm_home_bronze_hands` | base_anvil; L1; S1 | `web/src/game/data/items.ts:320` |
| `recipe_home_bronze_legs` | Web + SQL | `arm_home_bronze_legs` | base_anvil; L1; S1 | `web/src/game/data/items.ts:321` |
| `recipe_home_bronze_feet` | Web + SQL | `arm_home_bronze_feet` | base_anvil; L1; S1 | `web/src/game/data/items.ts:322` |
| `recipe_home_steel_pick` | Web + SQL | `wpn_home_steel_pick` | base_anvil; L7; S2 | `web/src/game/data/items.ts:323` |
| `recipe_home_blackiron_pick` | Web + SQL | `wpn_home_blackiron_pick` | base_anvil; L11; S2 | `web/src/game/data/items.ts:324` |
| `recipe_home_silver_sword` | Web + SQL | `wpn_home_silver_sword` | base_anvil; L8; S2 | `web/src/game/data/items.ts:325` |
| `recipe_home_silver_spear` | Web + SQL | `wpn_home_silver_spear` | base_anvil; L8; S2 | `web/src/game/data/items.ts:326` |
| `recipe_home_silver_shield` | Web + SQL | `arm_home_silver_shield` | base_anvil; L8; S2 | `web/src/game/data/items.ts:327` |
| `recipe_home_silver_head` | Web + SQL | `arm_home_silver_head` | base_anvil; L8; S2 | `web/src/game/data/items.ts:328` |
| `recipe_home_silver_chest` | Web + SQL | `arm_home_silver_chest` | base_anvil; L8; S2 | `web/src/game/data/items.ts:329` |
| `recipe_home_silver_hands` | Web + SQL | `arm_home_silver_hands` | base_anvil; L8; S2 | `web/src/game/data/items.ts:330` |
| `recipe_home_silver_legs` | Web + SQL | `arm_home_silver_legs` | base_anvil; L8; S2 | `web/src/game/data/items.ts:331` |
| `recipe_home_silver_feet` | Web + SQL | `arm_home_silver_feet` | base_anvil; L8; S2 | `web/src/game/data/items.ts:332` |
| `recipe_home_gold_greatsword` | Web + SQL | `wpn_home_gold_greatsword` | base_anvil; L11; S2 | `web/src/game/data/items.ts:333` |
| `recipe_home_gold_head` | Web + SQL | `arm_home_gold_head` | base_anvil; L11; S2 | `web/src/game/data/items.ts:334` |
| `recipe_home_gold_chest` | Web + SQL | `arm_home_gold_chest` | base_anvil; L11; S2 | `web/src/game/data/items.ts:335` |
| `recipe_home_gold_hands` | Web + SQL | `arm_home_gold_hands` | base_anvil; L11; S2 | `web/src/game/data/items.ts:336` |
| `recipe_home_gold_legs` | Web + SQL | `arm_home_gold_legs` | base_anvil; L11; S2 | `web/src/game/data/items.ts:337` |
| `recipe_home_gold_feet` | Web + SQL | `arm_home_gold_feet` | base_anvil; L11; S2 | `web/src/game/data/items.ts:338` |
| `recipe_home_amethyst_ring` | Web + SQL | `trk_home_amethyst_ring` | base_jeweller; L4; S1 | `web/src/game/data/items.ts:339` |
| `recipe_home_sapphire_amulet` | Web + SQL | `trk_home_sapphire_amulet` | base_jeweller; L8; S1 | `web/src/game/data/items.ts:340` |
| `recipe_home_ruby_amulet` | Web + SQL | `trk_home_ruby_amulet` | base_jeweller; L11; S2 | `web/src/game/data/items.ts:341` |
| `recipe_home_gold_circlet` | Web + SQL | `arm_home_gold_circlet` | base_jeweller; L12; S2 | `web/src/game/data/items.ts:342` |
| `recipe_home_ruby_blade` | Web + SQL | `wpn_home_ruby_blade` | base_jeweller; L12; S2 | `web/src/game/data/items.ts:343` |
| `recipe_home_amethyst_tonic` | Web + SQL | `cons_home_amethyst_tonic` | base_alchemy; L4; S1 | `web/src/game/data/items.ts:344` |
| `recipe_home_ruby_elixir` | Web + SQL | `cons_home_ruby_elixir` | base_alchemy; L10; S2 | `web/src/game/data/items.ts:345` |
| `recipe_home_miner_pie` | Web + SQL | `cons_home_miner_pie` | base_furnace; L1; S1 | `web/src/game/data/items.ts:346` |
| `recipe_home_camp_roast` | Web + SQL | `cons_roast` | base_campfire; L1; S1 | `web/src/game/data/items.ts:348` |
| `recipe_home_flatbread` | Web + SQL | `cons_home_flatbread` | base_campfire; L1; S1 | `web/src/game/data/items.ts:349` |
| `recipe_home_camp_stew` | Web + SQL | `cons_stew` | base_campfire; L5; S2 | `web/src/game/data/items.ts:350` |
| `recipe_home_spit_haunch` | Web + SQL | `cons_home_spit_haunch` | base_campfire; L5; S2 | `web/src/game/data/items.ts:351` |
| `recipe_home_hearth_feast` | Web + SQL | `cons_home_hearth_feast` | base_furnace; L8; S2 | `web/src/game/data/items.ts:352` |
| `recipe_stone_knife` | C# / Unity | `wpn_stone_knife` | Hand, Bench; None rank 0 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:234` |
| `recipe_stone_pick` | C# / Unity | `wpn_stone_pick` | Bench; None rank 0 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:241` |
| `recipe_copper_pick` | C# / Unity | `wpn_copper_pick` | Bench; None rank 0 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:248` |
| `recipe_copper_sword` | C# / Unity | `wpn_copper_sword` | Bench; None rank 0 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:255` |
| `recipe_iron_sword` | C# / Unity | `wpn_iron_sword` | Forge; Blacksmithing rank 2 | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:262` |
| `recipe_cookie_blade` | C# / Unity | `wpn_cookie_blade` | Forge; None rank 0; not craftable | `Packages/com.veyrmarch.content/Runtime/SliceCatalog.cs:271` |
| `recipe_bandage` | C# / Unity | `cons_bandage` | Hand, Campfire; Cooking rank 0 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:90` |
| `recipe_stone_hammer` | C# / Unity | `wpn_stone_hammer` | Bench; Blacksmithing rank 0 | `Packages/com.veyrmarch.content/Runtime/ExtendedCatalog.cs:98` |
