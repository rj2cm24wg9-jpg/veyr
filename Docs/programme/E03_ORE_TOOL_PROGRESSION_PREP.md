# E03 · Ore and tool progression prep

[Astra ticket 19](https://app.notion.com/p/43c9e6f3587b813692c6dca801d057d7) · [equipment specification](https://app.notion.com/p/43b9e6f3587b8117b905ddc54d00733b) · [Round 6 terrain specification](https://app.notion.com/p/43b9e6f3587b81269165cec548e31dd9)

Audit of main `cb866a3fe6b39af73717a909012827a72ee5b993`. Full E03 depends on E02 and W05. Devin owns terrain and registry implementation. AWS6_CAVE_ORE_PLAN.md lines 5–7 mark that plan as unapproved. All new gates, rates and recipes below are **proposals for review**. No assets or content required.

## Current data

Paths in this section are relative to `web/src/game/data`. The [test](../../web/src/game/data/e03-ore-tool-progression.test.ts) separates three main-data checks from four proposal models.

**Tool key.** Stone 2, Copper and home Bronze 3, Iron and Cookie 4, home Steel 5, Fangbreaker and home Black Iron 6, Soulbreaker 7. See items.ts lines 125–129, 146–148, 193, 235–259 and 292–295. The combined PLAY_ITEMS catalogue includes home picks. The hint in mining.ts lines 80–83 searches ITEMS only. A tier match in data cannot establish that a home station or pick is usable in every mode.

For each seam, every listed pick at or above its gate qualifies. All lower picks, empty hands and non-picks fail. Game.ts lines 3571–3586 check the equipped moveset before applying numeric power. Matching power removes one hit point, higher power removes two. Swings equal the ceiling of hits divided by damage. Only the transition to zero pays. **Each non-stone row also pays one mat_stone.** Stone pays only its listed three units.

| Seam | Gate | Hits | Primary output | Units |
|---|---:|---:|---|---:|
| Stone | 2 | 3 | mat_stone | 3 |
| Copper | 2 | 4 | mat_copper | 3 |
| Tin | 2 | 4 | mat_tin | 3 |
| Coal | 3 | 4 | mat_coal | 3 |
| Amethyst | 3 | 5 | gem_amethyst | 1 |
| Iron | 4 | 5 | mat_iron | 3 |
| Silver | 4 | 5 | mat_silver | 2 |
| Gold | 4 | 6 | mat_gold | 2 |
| Black iron | 6 | 6 | mat_black_iron | 2 |
| Sapphire | 6 | 7 | gem_sapphire | 1 |
| Ruby | 6 | 7 | gem_ruby | 1 |
| Grave iron | 7 | 7 | mat_grave_iron | 2 |

Source evidence covers mining.ts lines 10–28, 39–73 and web/server/schema.sql lines 1416–1455. All twelve have placements and valid catalogue outputs. The bundle checks found no duplicate IDs, negative quantities or invalid hit counts. The SQL records per-character strikes and depletion. The seed generator (web/server/gen-seed.mjs line 231) uses one 150-second reset for every seam. The face boolean describes placement. There is no host occupancy, excavation history or common/rare renewal policy in that seam record.

## Progression findings on main

- **Iron blocks a pure seam-and-craft route.** Hand nodes supply flint, wood and fibre (world.ts lines 132–135). Stone Pick needs 3/2/1 respectively. Copper Pick consumes that pick, two wood and four copper, requiring two copper seams (items.ts lines 369, 377). Bronze also reaches only 3. Iron Pick consumes three iron (line 379), while ordinary iron seams and gather nodes already require 4 (mining.ts line 14, world.ts lines 137–140, 150). The model stops here without outside supplies.
- **Other routes exist.** The solo cellar wall grants five iron at tier 3 (mining.ts lines 2–4, 106). Cookie rewards a tier-4 pick (bosses.ts line 32). The shop stocks iron and an Iron Pick (shops.ts line 27), and warlord loot includes iron (world.ts line 26). No universal gameplay deadlock was demonstrated.
- **Late shortcuts and dependencies.** Steel reaches 5. The tier-6 home pick costs four black iron, itself gated at 6. Fangbreaker instead uses Boe's Fang, two steel and two wood (items.ts lines 323–324, 381, 390 and bosses.ts line 36). Soulbreaker comes from the Grave King (bosses.ts line 55). Verify repeatable recovery and adequate supply per player before making any boss drop mandatory. Combat drops also provide black and grave iron (world.ts lines 30–32, 37–39).
- **Inconsistent resource gates.** Four Waste gather nodes use kind blackiron and award mat_grave_iron at 6 (world.ts lines 159–160), while its seam requires 7 (mining.ts line 16). Loose stone is tier 0 (world.ts line 135), solid stone seams tier 2. Decide whether each source difference is intentional. Preserve existing saves and distinguish loose pickups from solid cells. No production fix here.
- **Missing terrain contract.** items.ts line 103 defines mat_stone and lines 308–309 reuse it for bricks and glass. The other five generic terrain IDs below are absent from PLAY_ITEMS. No current cell-specific hardness or visibility can be inferred from item tier or vein-wall loot.

## Proposed W05 gate table

| Natural target | Minimum | Allowed | Denied | Candidate output |
|---|---:|---|---|---|
| Soil | 0 | Hands or any pick | Other equipment | mat_soil |
| Sand | 0 | Hands or any pick | Other equipment | mat_sand |
| Clay | 2 | All picks | Hands and non-picks | mat_clay |
| Stone | 2 | All picks | Hands and non-picks | mat_stone |
| Gravel | 0 | Hands or any pick | Other equipment | mat_gravel |
| Rock | 3 | Copper, Bronze or higher picks | Hands, non-picks, Stone Pick | mat_rock |

Use one unit per ordinary removed cell for initial tuning. Exposed deposits use the seam table. Hidden deposits require a separate legal host removal before the ore gate applies. With the same tool in ordinary rock, minimum power is max(3, ore gate). Never grant ore for merely revealing it. Require reachable exposed copper before rock, including at least four copper units per starter route. A legacy node and a cell representing the same deposit share one depletion identity.

**Proposed craft-only escape route.** The finite test pays actual recipe quantities, including consumed tools, smelting and planks (items.ts lines 313–314, 323–324, 369–381). Give Copper access to a distinct starter deposit supplying three iron. Iron can then mine ordinary iron for steel. Give Steel access to a starter deposit supplying four black iron. After crafting Black Iron, allow a test-only tier-7 upgrade consuming that pick, four more black iron and two planks. These starter sources need renewable supply in eligible hosts or an equivalent accessible fallback for later players. They must never override ordinary seam gates globally. Review this option against existing shop and boss routes. No new item is registered.

## Proposed integration contract and release checks

1. **E02 identities.** Resolve stable material, inventory item and placement IDs, permitted tool family, power, hardness, hits, per-strike stamina, yield bundle, rarity, renewal class, recipe inputs, station tier, level, recovery source and provisional visual reference. Reject unknown IDs, zero or fractional quantities, duplicate output keys and a required tool whose ingredients are unreachable before its gate.
2. **W05 placement.** Record world seed, generator version, stable deposit ID and generation, cell coordinates, depth band, host, vein size, exposure, remaining hits, original occupancy, excavation tombstone, player placement, plot and protection revision. Verify routes on multiple seeds from spawn to station, starter copper, later gates and safe exit. Preserve legacy entrances, discoveries and quests.
3. **Renewal.** Trial 150 seconds for common and 900 for rare from server depletion time. Recheck current eligibility under lock. Refresh only ore availability in an eligible depleted natural solid host or reserved unused solid deposit. Never write terrain occupancy. Reject voids, ever-dug cells including backfill, player blocks, bases and protected cells including castles, quest locations, essential roads and boss arenas. Repeated ticks cannot award inventory. Review rarity mapping, timing and exhaustion fallback.
4. **Inventory and authority.** Use the Q06/W03 receipt proposal subject to review. Persist one UUID per logical strike until acknowledgement. Authenticate owner, membership and fresh session. Lock world, member, character and affected chunks in canonical order. Bind (world, character, edit UUID) to canonical target, action, generation and expected versions. Replay the stored result before mutable checks. Reject changed payloads. For new strikes validate position, reach, tool, protection, stamina and capacity for the entire bundle including stone. Refusal costs nothing. Commit hits, cost, inventory, cell change, versions, receipt and ordered delta together. Never pay both a legacy node and its replacement.
5. **Verification gate.** Run two clients on independent DB connections with ample stock and a last hit. Race different IDs on one version, retry one ID after lost acknowledgement and reconnect, and test a stale generation after renewal. Require one payout, one charge and one sequence increment per accepted final hit. Check wrong tool, full inventory, stale session, protected plots, rollback, replay mismatch and watermark recovery. Confirm inventory and terrain converge in solo and realm saves. Exercise all six materials, placement, crafting, hidden and exposed deposits, both cameras and mobile controls in the later implementation.

## Test limits

Run from web with `node --test src/game/data/e03-ore-tool-progression.test.ts` or the normal `npm test` glob `src/**/*.test.ts`. The reachability model assumes level, station and zone access and renewable quantities. The finite path models a material budget with synthetic starter sources and an upgrade. Pack capacity uses units, without real stacking. Renewal enumerates 64 state combinations per rarity. No terrain simulation, gameplay, browser, hosted DB, concurrency or actual server receipt behaviour is established by these tests.
