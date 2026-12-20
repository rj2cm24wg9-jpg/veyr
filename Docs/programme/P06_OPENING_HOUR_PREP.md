# P06 · Opening-hour preparation

Order 30 · Astra · baseline `0dc5edd`. Test-only plan for a fresh character with no imported gear, gifts or admin grants. Full acceptance depends on P04, P05, P07, E04 and B03.

The proposed observation order is spawn → gather → mine ordinary material → reveal and mine hidden ore → refine → upgrade → shelter → return. These are evidence checkpoints for a supervised run. They do not impose new restrictions on sandbox play.

## Readiness finding

**The complete hour is unverified.** A conditional solo route balances on paper. It requires Cookie's gate, 1,700 earned XP, a hidden seam that main does not expose through the proposed rockfall sequence, enough wood and an authorised build site. The clock below is a proposed test budget. No timed player run or screenshot capture took place.

Use a separate observation for **revealing and extracting the hidden deposit**. The Kingdom cellar supplies enough coal for both steel batches by itself. Owning the dagger cannot establish that the player found the hidden ore. Likewise a loose stone in the bag cannot establish that the player mined a solid face.

## Route and evidence

Paths are relative to `web/src/game` unless stated otherwise. The proposed clock runs continuously from first control through safe return. Include travel, mistakes, menus, combat, crafting, death and recovery. Also record launch-to-control time separately. The fixture conservatively counts all budgeted minutes as active noncombat hunger time.

| Checkpoint | Minutes / finish | Evidence required in the integrated run | Blocker and recovery |
|---|---:|---|---|
| Spawn | 3 / 03 | New identity, clean codex, no imported gear. Verify Hearthfen spawn near (1.5, −22) from `world/layout.ts:13`, safe movement and access to Tanic. | P07 must expose the next action without external coaching. Record occluded prompts, unsafe spawns and missing routes. Do not teleport. |
| Gather | 9 / 12 | `data/world.ts` NODE_DEFS and MOB_LOOT, `data/quests.ts:79`, `data/items.ts:365,369`. Gather 5 flint, 5 wood and 3 fibre. Handcraft knife, show Tanic, use Hearthfen bench for Stone Pick. Dress one wolf and three rabbits for the guaranteed bone and meat used here. Cook three roasts at the glade camp. | P05 hunger and funded food retries. Confirm access to wildlife, camp and tools, including healing-item capacity. If the book is blank, hold all ingredient types together, scan and check station separately. |
| Ordinary material | 6 / 18 | Equip Stone Pick. Record target, swings, stock and pickup. Fixture uses one stone and three copper seams, then level-2 Copper Pick at Mara's Forge. Reserve four copper for Mara. | P04 overflow, E03 tool gate. Loose tier-zero stone is a control. Main's authored seams are yield proxies for integrated excavation. Regather or collect overflow before spending. Keep the pick equipped for strikes. |
| Hidden ore | 9 / 27 | Verify Cookie, Green Gate, Kingsroad, quarry descent, safe exit, upper and deep seals, then a previously concealed coal deposit, reveal event, depletion and credit. Verify cellar access separately. | Highest schedule risk. `q_bell → q_cookie → q_gate` and the `over_kingdom` gate precede the mine. Budget includes outstanding story time. If access is impossible, record the first failed predicate and elapsed time. Do not award a pass using visible coal. |
| Refine | 6 / 33 | At Holt's Smithy in Kingdom, discover Steel Ingot, reach level 6 (1,200 XP), spend four iron and two coal in two batches. Check stock after each. | E03 ordinary iron needs tier 4. The tier-3 solo cellar is the modelled bridge. E04 learning requires simultaneous ingredient types. No unearned levels or gifted ore. |
| Upgrade | 5 / 38 | Level 7 (1,700 XP) and Holt's blacksmith. Spend two steel and one bone on one Steel Dagger. Equip it, use it and retain its identity after reload. | E04 visibility does not imply sufficient quantities. Confirm a legitimate remaining bone, station, level and spare capacity. Distinguish a second intended craft from an acknowledgement retry. |
| Shelter | 10 / 48 | Travel back to an authorised site, stage supplies, place floor, doorway, three walls, supported roof and bed. Walk through the doorway both ways. | B03 claim and persistent excavation history, P04 pack load. Reject occupied or protected cells without charges. Preserve an escape path. The grid test checks price and legal snaps only. |
| Return | 5 / 53 | Leave the shelter, reach a known safe landmark, return to the same shelter, quit and reload twice. Compare world, character, route, depletion, equipment, bed, pieces, balance and receipts. | Confirm the bed was actually bound if used. On uncertain acknowledgement refresh authoritative state before repeating. Check tunnel clearance after rejoin and renewal. |
| Contingency | 7 / 60 | Measure any additional recovery or delay. | An eight-minute hidden-stage overrun makes 61 minutes. Keep the missed checkpoint in the report. |

### What the numbers mean

- **Main guidance diverges.** `systems/starter.ts:39–67` prioritises Sera, pick, Mara and a Copper Sword. It stops away from Hearthfen, after castle discovery, at level 5 or with a sufficient edge. It does not enforce this route. Tanic's opening quest pays 80 XP, short of level 2's 100. The fixture checks recipe thresholds using supplied XP evidence. It never demonstrates how quickly a player earns it.
- **Finite sources.** `data/mining.ts:39–44,67–74` and `Game.ts:3571–3589` give a tier-2 Stone Pick three swings for stone and four per copper seam. One stone seam and three copper seams yield six stone and nine copper. Four copper, two wood and the Stone Pick become one Copper Pick. Reserving four for Mara leaves one copper. The model moves the reserve out of the bag without executing the quest. Adding the guided Copper Sword would require five copper, another flint and wood. Rebudget that detour.
- **Iron and coal.** `data/mining.ts#VEINS` gives five iron, five coal and 70 crowns from `v_king_cellar` with tier 3. The tier-3 coal seam adds three coal and one stone. Main's separate solo wall is not shared-world evidence. An Iron Pick itself costs three iron. Test Cookie's tier-4 reward or an independently validated shared source separately. Do not silently use either in the solo trace.
- **Food.** `systems/hunger.ts` starts at 80. Without food, hunger empties at minute 32 outside combat or minute 20 in continuous combat. Three roasts at minutes 18, 33 and 48 leave 31.5 at minute 53 and 14 after seven further quiet minutes. Combat, extra meals, full healing inventory and time spent paused change the result. Full HP and hunger are different gates. Include an interrupted meal with stock remaining.
- **Shelter.** `systems/homestead.ts#price` totals 23 wood, two stone and two fibre. Five starting wood nodes at three units each leave ten after tools. Another 13 units require renewal or another source. Main's nominal node respawn interval is 150 seconds. Eligibility, travel time and contention still matter. The test assumes 13 renewed units. It never credits an unlimited source.
- **Pack pressure.** `rules.ts#packLoad` counts 17 material units before the wood haul, so 23 more exactly reaches 40. If Mara's copper is still carried, the total is 44. Stage ten wood, place floor, doorway and one wall, then bring 13. This remains within 40 on the modelled inputs. Incidental loot can remove that margin.
- **Expected remainder.** One Stone Knife, one Copper Pick, one Steel Dagger, five stone, one copper, six coal, one iron and 70 cellar crowns. All tracked wood, fibre, flint, bone, meat, meals, ingots and the Stone Pick are consumed. This is the route subledger. Actual quest rewards, boss loot, incidental rolls and starting items must be reconciled separately.

## Read-only findings and regression targets

No prep branch was merged. Main is the only source imported by the tests. Proposed branch behaviour must be checked on the candidate build.

| Evidence | Route consequence |
|---|---|
| [P04 wiring 1003b87](https://github.com/rj2cm24wg9-jpg/veyr/blob/1003b87/Docs/programme/P04-terrain-inventory-A2.md) | Charlie chose ground overflow for terrain yield. Verify full-pack final blows, owner pickup, reload and exactly one credit. Do not infer a twelve-slot bag or hosted rollout. Check inventory UIDs and equipment across death. |
| [P05 e9d0fb1](https://github.com/rj2cm24wg9-jpg/veyr/blob/e9d0fb1/Docs/programme/P05_SURVIVAL_PREP.md) | Funded duplicate food calls can consume twice. A stack UID alone cannot identify a meal. Recheck combat exhaustion, reload resetting fatigue, optimistic bedroll success and shared clock behaviour on return. |
| [E03 cc2848b](https://github.com/rj2cm24wg9-jpg/veyr/blob/cc2848b/Docs/programme/E03_ORE_TOOL_PROGRESSION_PREP.md) | Distinguish carried and equipped tools, loose and solid stone, iron self-dependency and legacy versus seam gates. Later Black Iron self-dependency and Grave Iron tier disagreement remain regression checks outside this hour. |
| [E04 e78334e](https://github.com/rj2cm24wg9-jpg/veyr/blob/e78334e/Docs/programme/E04_DISCOVERY_CRAFTING_PREP.md) | Recheck split discovery scans, quantity, wrong station, funded retries and local/SQL parity. Smoked Jerky produces one locally versus three specified. Already-owned uniques may consume inputs locally. These are exclusions from the test menu, not fixes. |
| [W05 descent 95e37a9](https://github.com/rj2cm24wg9-jpg/veyr/blob/95e37a9/Docs/design/w05-underground-prep.md) and [E04 refining 07fc8d5](https://github.com/rj2cm24wg9-jpg/veyr/blob/07fc8d5/Docs/design/e04-refining.md) | Solo gated coal and the two Holt recipes provide a candidate integration path. Verify old saves below a seal can escape. Do not assume gate state, recipe receipts or underground topology exist on pinned main. |
| [B03 a0f6f13](https://github.com/rj2cm24wg9-jpg/veyr/blob/a0f6f13/Docs/programme/B03_UNDERGROUND_BASE_PREP.md) | Check claim rights and revisions per cell, stable UUIDs, one whole winner for overlapping placement, rollback and tunnel persistence. A timer or released claim cannot refill an excavated tunnel. |

## Retest after each progression batch

1. Record exact head, feature flags, seed, mode, device, input and prior save version. Start a fresh identity per run. Keep a separate pre-batch save at each checkpoint. Test solo and two independent local-realm clients separately. Repeat the whole route after final integration.
2. Log each first prompt, action, refusal, success, wall time, active time, XP, hunger, equipped UID, material balances, ground overflow, station and receipt ID. Compare the first divergent checkpoint against the pinned baseline with identical inputs. Classify new failures by the observed difference. Preserve refusal text and logs.
3. Before each step try its successor, then remove one prerequisite. Require an actionable refusal with no debit. Restore it through normal play. Test no local nodes remaining, a full bag, missing station, insufficient XP, spent ingredients, an expired claim and an obstructed return. Count missing recovery or mandatory admin assistance as a soft lock.
4. At every boundary disconnect before send and after commit before acknowledgement. Reload twice and replay the same logical request. Retry with ample inputs, changed payload, stale session and a second player competing for the last unit. Verify exactly one item, skill, quest and depletion change where applicable. Reconcile from storage before accepting a second intent.
5. Die before discovery, after reveal, with refined goods and after setting the bed. Check one death, correct wake, no repeated deposit reward, known route back, same items and hotbar. Include a mine-door wake and an old save below a sealed passage. Confirm the shelter and tunnel still exist after renewal and re-entry.
6. Use Playwright and DevTools on local integrated builds. Inspect desktop and touch screenshots in first and third person for prompt readability, concealed versus revealed ore, station interaction, pickup, shelter entry and return. Trace failed requests and persistent state. Hand HUD issues to P07. No HUD changes belong here.

### Charlie decisions still open

- Confirm whether the first-hour target requires the Kingdom trip, hidden coal and a steel weapon, or an earlier accessible refining and upgrade path. Decide how the guided Copper Sword fits. Keep Cookie and quest gates intact pending that decision.
- Confirm shelter acceptance criteria, allowable solo versus shared alternatives, return landmark and whether a bed binding or underground claim is required.
- Agree the timing success threshold across players, combat, menus, loading, deaths and reconnects. Confirm starter resource availability, repeatable iron access and food/rest tuning with the owning lanes. The proposed seven-minute buffer is unmeasured.

### Local verification

Node 24.22.3 from `web/`. Targeted 14/14 and related 250/250 passed, zero skips or failures.

```sh
node --experimental-strip-types --test server/p06-opening-hour-prep.test.mjs
node --experimental-strip-types --test src/game/systems/{starter,recipe-book,homestead}.test.ts src/game/data/{death,mining,progression.integrity}.test.ts src/game/world/mineLayout.test.ts src/net/{solo-crafts,solo-save}.test.ts server/{rpc,survival-cook}.test.mjs
```

The fixture exercises real recipes, discovery, prices, placement checks, seam drops, load, wake selection and hunger. It uses a synthetic checkpoint receipt per character/world and JSON round trips. It assumes accepted source events, XP, successful claim permission and traversal. A real implementation needs per-action durable receipts and transactions. This cannot establish process durability, multiplayer races, geometry, real-time pacing or freedom from soft locks in the live game. No asset sourcing or graphics work was required.
