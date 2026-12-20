# E04 · Discovery and crafting prep

[Equipment specification](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b) · tracker order 20 · main `cb866a3fe6b39af73717a909012827a72ee5b993`

**Result.** All 80 town recipes have a material and station path without homestead crafting under the source assumptions below. Adding solo stations reaches all 56 home recipes and discovers all 30 building pieces. Two output discrepancies remain in the local helper. Full E04 depends on E03 and Devin's terrain work. This audit changes tests and documentation only.

## What the seven tests establish

Run `node --test src/game/data/e04-discovery-crafting.test.ts` from web. The [test file](../../web/src/game/data/e04-discovery-crafting.test.ts) matches the existing npm test glob. Paths below start in web/src/game unless otherwise stated.

### A finite starter route

The test uses unsealed tier-zero Hearthfen node capacities and the real book and crafting functions. It assumes the listed levels and stations have been reached. No item is credited merely because its recipe exists.

| Step | Cost and balance | Main evidence |
|---|---|---|
| Hand and workbench | Two flint and one wood for the knife. Three more flint, two wood and one fibre for the Stone Pick. | data/world.ts 132–135, data/items.ts 365, 369 |
| Upgrade at level 2 | Two authored overworld copper seams supply six copper. Four copper, two wood and the Stone Pick become one Copper Pick. Two copper remain. | data/mining.ts 12, 41, 67–74, data/items.ts 377 |
| Reserve Mara's hand-in | Three remaining overworld copper seams add nine. Reserve four for Mara, then spend five on the level-3 Copper Sword along with one wood and one flint. Two copper remain. | data/quests.ts 181–185, systems/starter.ts 59–67, data/items.ts 376 |
| Bridge to iron and steel | The solo kingdom cellar needs tier 3 and yields five iron and five coal. Three iron and two wood make the level-5 Iron Pick. Two iron and one coal refine into one steel at level 6. Four coal remain. | data/mining.ts 2–4, 106, data/items.ts 379, 381, data/zones.ts 143–149 |

The hand-in is an inventory reservation using consume. The test does not turn in a quest. It uses authored seam drops and assumes access to their locations. E03's iron gap remains if limited to ordinary seams. The Iron Pick itself needs tier-4 iron. Realm alternatives include Cookie's Pickaxe, warlord drops and shop iron (data/bosses.ts 32, data/world.ts 26, data/shops.ts 27). The solo cellar cannot serve as a realm prerequisite.

### Discovery and dependency graph

Game.ts 5245–5267 and systems/recipe-book.ts 14–29 require at least one of every ingredient type **at the same scan** across bag and available home chests. Picking up and spending ingredients separately leaves a recipe hidden. Learning persists in codex.rc after stock falls, including a JSON round trip. Learning does not check quantities. A visible Stone Pick with one of each ingredient still fails the material check. An upgrade can become hidden if the player spends its prerequisite before ever holding the other inputs alongside it.

The graph starts from positive loot, rewards, caches and shop listings, then iterates tool-gated nodes, seams, discovery and craft outputs until no new items appear. Oak and ironwood require axe tiers 2 and 4 (data/world.ts 163–168, Game.ts 1770–1785). The town pass excludes home recipes. The solo pass requires discovery of each station piece and the materials for tier-2 upgrades (data/base-stations.ts 1–12). An unresolved cycle without an external source would leave recipe IDs in the failure report.

This is an optimistic check of ingredient types. It assumes source access, sufficient currency, repeatable quantities, levels, travel, encounters, storage and seal clearance. It cannot prove simultaneous affordability of every branch, recovery after losing a unique drop, or map reachability. The graph found no unresolved prerequisite under those assumptions. The starter budget separately checks quantities.

### Consumption and reuse

- The helper test splits each ingredient into individual units, checks every missing-input variant for an unchanged bag and verifies one funded batch per town recipe. No repeated ingredient IDs were found.
- Local PGlite loads the pinned schema and seed. Each town RPC runs at its seeded station with spare material units retained. The test checks exact per-input balances and output quantity. Each home recipe runs through craftAtHomestead in a transaction with a seeded station, carried inputs where applicable and one extra unit of every input in storage. It checks persisted chest and bag counts (web/src/net/homestead-save.ts 20–59).
- A separate shared-material test places a furnace using its actual build cost. Two stone seam bundles provide six more stone. Missing coal rolls back the attempted brick craft. Adding two coal permits two batches of four bricks. A wall costs six bricks, leaving two (data/items.ts 308, systems/homestead.ts 133, web/src/net/homestead-save.ts 74–89). Flat height samples are fixtures. No terrain or visual behaviour was exercised.

## Findings to fix separately

| Main discrepancy | Reproduction and impact |
|---|---|
| Smoked Jerky loses two servings in tryCraft | data/items.ts 440 specifies three from two meat. rules.ts 128–131 checks space for one and adds one. The SQL path adds all three (web/server/schema.sql 1612–1615). |
| Owned uniques consume ingredients without a new item | Heartwood Hatchet, Crownbreaker Axe and Fangbreaker (data/items.ts 388–390). rules.ts 122–135 consumes the batch before the soulbound check in addItem at lines 62–79, then returns success with reason owned. SQL rejects before debit (web/server/schema.sql 1602–1609). |

Game.ts 5186–5225 routes the RPC and fallback separately. These are helper-level reproductions. They do not establish how often a player enters the fallback. The two characterization assertions record the exact affected cases on main. Replace those known-gap expectations with full-batch and unchanged-bag assertions when fixes land. No production code or existing test was changed.

## Proposed E04 integration gates

1. Confirm E03 source availability per mode and seed, including accessible starter copper and an iron route independent of solo-only loot. Re-run discovery with the actual station, zone, quest, inventory and level constraints. Decide whether discovery should remember individual ingredients across scans.
2. Carry stable material IDs through collection, refining, station upgrades, placement and salvage. Verify all six terrain categories after E03. Keep one authoritative balance across backpack and storage. Check capacity for the entire output after inputs are reserved. Reject owned uniques before spending.
3. Define repair and tool-upgrade costs, retained identity, modifiers and durability rules before implementation. Test missing components, locked stations, full output inventory and interrupted saves. The pick upgrade here consumes the old tool. No repair behaviour was inferred.
4. One successful call consuming one batch does not protect a funded retry. Repeat Q06/W03 receipt checks with two clients, spare inputs, a lost acknowledgement and reconnect. Require one debit, one output and one progression credit per logical craft. Test changed payload, concurrent build versus craft and rollback. Local single-connection tests give no hosted or concurrent guarantee.

No assets, browser-visible edits, hosted database operations or migrations were required.
