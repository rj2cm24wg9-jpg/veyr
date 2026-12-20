# Held-Docs Test-Mapping Verification — Terrain / Mining

**Source under review:** `web/src/game/data/mining.test.ts`
**Symbols referenced:** `ORES`, `SEAMS`, `VEINS`, `broken`, `mineCenter`, `mineTierAt`, `mineWidth`, `pickFor`, `seamDamage`, `seamDrops`, `veinRefusal`, `zoneBand` (from `./mining.ts`); `GRAVES` (from `./naming.ts`); `FINDS` (from `./explore.ts`); `ZONES` (from `./zones.ts`); `ITEMS` (from `./items.ts`); `tryCraft` (from `../rules.ts`).

---

## 1. Existing test → claim mapping

| # | Test name (verbatim) | Terrain/mining claim covered |
|---|---|---|
| 1 | `every ore wall sits in an outdoor land, clear of other finds, and pays in real items` | Veins are unique by `id`; placed in outdoor zones (`ZONES[v.zone].indoor === false`); positioned inside zone bounds with margin; no spatial collision with `FINDS` or `GRAVES`; every loot entry references a valid `ITEMS` entry with positive count. |
| 2 | `some pick in the game can break every wall, and each wall names one that does` | Every vein is breakable by at least one pick whose `tier >= v.tier`; the vein's `needs` array includes at least one such pick by name. |
| 3 | `a wall refuses a weaker pick and no pick, and old saves have none broken` | `veinRefusal` returns a message for tier 0 (no pick) and tier < vein tier; returns `null` when tier is sufficient; `broken()` returns `false` for `undefined` save data and `true` when the vein id is present. |
| 4 | `ore seams require their pick tier, take several impacts and pay their configured ore and stone` | Every ore in `ORES` has `hits >= 3` and a valid `item`; a matching-tier pick exists; `seamDamage` returns 0 below tier, 1 at tier, 2 above tier; `seamDrops` returns empty below tier, correct ore+stone tuple at tier. |
| 5 | `ore seams are unique and the mine's rare deposits are deeper and inside the galleries` | `SEAMS` ids are unique; seams span ≥ 5 zones; mine seams fall within `mineCenter`/`mineWidth` corridor; graveiron seams sit deeper (higher z) than iron seams. |
| 6 | `ore from one iron and one coal seam can be smelted at the smith` | Combined drops from iron + coal seams at tier 4 can be crafted via `tryCraft` at `blacksmith` station into `mat_steel`; rejects `forge` station. |
| 7 | `every ore names a pick to go and make, and it is a pick that can break it` | `pickFor` returns a pick name for every ore tier; that pick has `"pick"` moveset and tier ≥ ore tier; `seamDamage` > 0 with that pick; spot-checks `pickFor(2)` = `"Stone Pick"`, `pickFor(4)` = `"Iron Pick"`, `pickFor(99)` = `null`. |
| 8 | `a tier asks for the plain pick before a soulbound reward when both reach it` | For tiers 2, 3, 4, 6 the pick returned by `pickFor` is soulbound only when no non-soulbound pick of sufficient tier exists. |
| 9 | `each land's band spans its ores, and the mine is the one place that runs from the cheapest to the deepest` | `zoneBand("citadel")` is `null`; mine band covers global min and max ore tiers; mine ores are sorted by ascending tier; non-mine zones do not exceed the mine's high tier (or stay ≤ 6). |
| 10 | `the mine asks more of a pick the deeper it goes, in the order the lodes are laid` | `mineTierAt` returns `null` for shallow z; returns increasing tier requirements with depth; deepest z matches `ORES.graveiron.tier`; late-mine max tier exceeds early-mine max tier. |

---

## 2. Claims with full coverage (no action needed)

- Vein spatial safety (outdoor, bounded, collision-free) — test 1.
- Vein loot validity — test 1.
- Vein breakability and `needs` correctness — test 2.
- `veinRefusal` accept/reject logic — test 3.
- `broken` backward-compat with old saves — test 3.
- `seamDamage` tiered scaling — test 4.
- `seamDrops` composition (ore + stone) — test 4.
- Seam uniqueness and multi-zone spread — test 5.
- Mine gallery corridor bounds (`mineCenter`, `mineWidth`) — test 5.
- Graveiron depth ordering — test 5.
- Smelting recipe integration (`tryCraft`) — test 6.
- `pickFor` completeness and tier correctness — tests 7, 8.
- `zoneBand` tier span and sort invariant — test 9.
- `mineTierAt` depth progression — test 10.

---

## 3. Identified coverage gaps

| Gap | Claim not yet tested | Relevant symbols |
|---|---|---|
| G1 | Seams placed in non-mine outdoor zones also respect zone bounds and avoid `FINDS`/`GRAVES` collisions (test 1 checks veins only, test 5 checks mine corridor only). | `SEAMS`, `ZONES`, `FINDS`, `GRAVES` |
| G2 | `seamDrops` at above-tier pick (damage = 2) — current test only asserts drops at exact tier. | `seamDrops` |
| G3 | `veinRefusal` message content for exact-tier acceptance is only null-checked; no negative check that the message is absent from a string return. | `veinRefusal` |
| G4 | No test that every seam's `ore` key is a valid key of `ORES`. | `SEAMS`, `ORES` |
| G5 | No test that `mineTierAt` covers every mine seam's z (i.e. no seam sits outside the tier ladder). | `mineTierAt`, `SEAMS` |

---

## 4. PROPOSAL — new test names (exact)

> All items below are **PROPOSAL**. They add coverage without weakening existing tests.

| Gap | Proposed test name |
|---|---|
| G1 | `every seam sits inside its zone bounds and clear of finds and graves` |
| G2 | `a stronger pick yields the same drops from a seam as the exact-tier pick` |
| G4 | `every seam references a valid ore type` |
| G5 | `mineTierAt covers every mine seam depth` |

G3 is low-risk and does not warrant a dedicated test at this time.

---

## 5. Acceptance checks

- [ ] Every test name in §1 exists verbatim in `web/src/game/data/mining.test.ts`.
- [ ] Every symbol cited in §1–§3 is exported from the paths listed at the top.
- [ ] No coordinates, ids, or API surfaces have been invented; all values reference test-file literals.
- [ ] Proposed tests (§4) reference only symbols already imported in the test file.
- [ ] No existing assertion is weakened or removed.
- [ ] Document is ≤ 120 lines and transfer-ready for the primary lane.
