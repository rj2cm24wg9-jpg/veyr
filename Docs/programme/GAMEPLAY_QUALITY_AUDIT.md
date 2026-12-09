# Veyrmarch gameplay quality audit

Written 29 November 2026. Third audit; **V4 re-verification the same day in §10** (corrections to §1 and §4 are listed there rather than silently edited). Production re-verified the same day: Vercel deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` still serves `devin/veyrmarch-overhaul` @ `eb6ca56`. No commits on any branch since the first audit.

**Method.** Code and data were read directly:

- `web/src/game/data/*.ts` (quests, items, recipes, shops, zones, bosses, progression, marks, talents, explore, renown, codex);
- `web/server/seed.sql` (loot tables, spawns, nodes);
- `web/src/game/play/*` (mobs, bosses);
- the controller, combat, quest, ending and multiplayer paths in `Game.ts`;
- `App.tsx`;
- the design and art bibles.

The game was opened in headless Chrome on the first day (see the AAA plan §2.5). That reached the world but did not play the campaign. **Nobody has played the campaign end to end for this audit.** Pacing figures below are computed from the data, not observed. Where a judgement is about feel, it is marked *judgement*.

**Classification.** 1 fully implemented and tested · 2 implemented, not adequately tested · 3 partial · 4 documentation only · 5 missing · 6 implemented but weak or repetitive. A system can carry two marks (for example 2/6).

## 1. System-by-system classification

| System | Class | Evidence | What it does to the player |
| --- | --- | --- | --- |
| Player movement | 2/6 | `Game.ts` `playerUpdate`: exponential acceleration (k = 1 − e^(−10dt) speeding up, −14 slowing), sprint drains stamina only in combat, water slows to 70%, circle collision (`env.col.resolve`, radius 0.42), height from `groundAt` | Responsive and simple. No jump, no slope response, no stairs or steps (height snaps to ground). The camera does step in on collision (`updateCamera` samples `env.col.hit` every 0.3 m) and respects interior ceilings. The bible lists jump |
| Dodge / roll | 2 | 0.46 s action, 0.32 s invulnerability, 20 stamina (V5 correction; V3/V4 said 9), direction from stick or back-step; "Ghoststep" Mark lowers the cost; slow motion on a clean roll | Fair and readable. Same roll for every weapon and every armour weight |
| Block / parry | 2 | Parry window 0.22 s (+ Still Hand Mark), staggers the attacker 1.3 s, hit-stop 120 ms; block cuts 70% with a shield, 40% without | Good foundation. No guard meter; no guard break on the player; parry works the same against everything except bosses' unparryable attacks |
| Light/heavy/combo | 2/6 | `attack()`: 3-hit light chain, one heavy, one charge, stamina cost from the weapon. `resolveSwing()` hits every foe inside a radius-and-arc at **one instant** (`P.hitAt`) | Hits can land where the blade visibly is not. Every weapon family uses the same moveset; the family only changes arc and reach |
| Weapon identity | 6 | 24 weapons, 8 families. Families differ by damage, range and stamina numbers only. Spear and mace exist only at iron tier, the axe at iron and grave-iron | A mace plays like a sword with different numbers. Players have no reason to switch families after the first good sword |
| Hit feedback | 2 | Hit-stop 55/90 ms, shake, sparks, numbers, crit flash, blade trail | Good for a browser game. No surface-specific impacts, no directional hit reactions (KayKit has one `Hit_A`) |
| Target lock | 2 | `toggleLock` / `updateLock`; strafe at walking pace; releases on death | Works (harness only). No target switching |
| Enemy AI | 2/6 | `mobs.ts`: 27 kinds with real variety in data (strafing, shields `guard`/`front`, ranged `keep`, hyper-armour, reel, mass, fleeing deer), state machine idle → chase → tell → active → recover. Pack: alerts, turn-taking, cowards retreat | Better than it looks. But straight-line chase, no perception (aggro radius only), no searching, no cover, no night behaviour; most fights are "approach and swing" |
| Bosses | 2 / 6 for the Grave King | Cookie (`boss.ts`, 3 phases: waddle/peck/slide → spin/beam/slam → perch/climb/call), Boe (`boe.ts`, play → collar → ear-wings, pounce, dive, fetch, lick), Finlay (`finlay.ts`, guard/riposte → helm off → rite). **The Grave King (`graveking.ts`, 23 lines) is `new Finlay(...)` recoloured**, with a crown and new phase names | Three distinct fights. The final boss of the available campaign is a repeat of the previous one. Biggest single gameplay defect |
| Quest system | 1/6 | `data/quests.ts` + `vm_quest` on the server; step kinds `cflag`, `have`, `reach`, `flag`, `boss`, `kill`, `give`, `talk`; tests B7, B8 | Robust engineering. Of the 18 quests, 11 sides are "kill N" or "give N" errands. The main quests are mostly "reach, kill N, boss" |
| Main story | 3 | 7 main quests: `q_bell` → `q_cookie` → `q_gate` → `q_collar` → (`q_oath` side required) → `q_causeway` → `q_keep` → `q_wasteland` | The world has a voice (Tanic, Voss, Phem, Caldus lines are good) but no through-line. The Tear, the Wardens, Tanic's secret and the Unmarked's identity are never developed |
| Campaign ending | 3 / 6 | `Ending` in `App.tsx` shows "TO BE CONTINUED" with text about **Finlay** kneeling. It is triggered after `q_wasteland` too (`Game.ts` ~4786), so the Grave King's victory ends with the Finlay text | The last thing a player sees is wrong |
| Character progression | 2/6 | `progression.ts`: cap 25, 39,200 XP; +9 HP, +3 stamina, +3% damage per level | Level-ups are numerically small and invisible in play |
| Marks | 2 | `marks.ts`: 10 marks × 3 ranks from evidence; tests | The best idea in the game. Effects are passive percentages, so they are felt only in numbers |
| Talents | 2/6 | `talents.ts`: 4 trees, 1 point per level; tests. Conflicts with GAME_DIRECTION; matches the bible's "points from levels" | Generic +% nodes; sits beside Marks without a relationship (D1) |
| Inventory and equipment | 2 | Slots main, off, head, chest, hands, legs, feet, trinket; modifiers (Keen, Heavy, …); 2 set bonuses (Pack Runner, Black Knight's Oath) | Functional. Sets and modifiers are flat percentages |
| Crafting | 1/6 | 58 recipes in `items.ts`, stations (hand, bench, forge, blacksmith, armourer, alchemist, enchanter, cook) checked by the server | Each tier is the same recipe with a better metal. No choices, no quality, no experimentation |
| Gathering and mining | 2/6 | Nodes with charges and regrow; picks by tier; 5 mining walls (solo) | Hold-to-collect. Iron Pick sold at Holt's (`hv_holt`), so Cookie's Pickaxe is not a key. **Soulbreaker (Grave King reward, tier 7) opens only the Wasteland ossuary wall** (`v_waste_ossuary`, single player only): every grave-iron node is tier 6, already reachable with the Fangbreaker |
| Shops and economy | 2/6 | 7 shops, sell rate 0.3; crowns from quests (2,670 total), bosses (1,880), coin drops | No sink after Harrenvale's steel; no shop in the Wasteland or Citadel, so late crowns have nothing to buy |
| Dialogue and NPCs | 2 | ~45 named NPCs with routes and lines; `after: { flag }` lines change after bosses (`kingdom_npcs.ts`); Marks remarks (`renown.ts` `SAID`) | Real reactivity exists. Names collide: Holt, Elspeth and Maree are both Hearthfen villagers (`npcs.ts` v1–v3) and Harrenvale characters |
| Exploration and secrets | 2/6 | 22 finds (caches and rune stones), rumours, Places journal, 5 mining walls, graves (naming). Solo only | Caches are small loot boxes at points. Few spaces to discover; nothing changes how you play |
| Maps and navigation | 2 | Minimap, compass, objective line with distance, shrine map, fast travel | Clear. The world map is a shrine list, not a map you can read |
| Multiplayer | see MP design | Realms, shared bosses, runner model; Chapter II shut online | Playable together through Chapter I; nothing requires teamwork |
| Saves | 1/2 | Server inventories, PGlite solo with migration tests, save to file; Codex local | Solid; Codex does not follow characters across devices |
| Death and respawn | 2 | Wake at shrine or door; deaths count toward Much-Buried | Low stakes. Online, unlimited wakes into running boss fights |
| Zone transitions | 1 | Door-checked portals, `chapterShut`, edge roads, lazy zone builders | Works; loading pauses with a bar |
| Cold open | 2 | Solo new characters lose to a dead knight on the Kingsroad, wake in Hearthfen (`76594fa`) | Good instinct. Not shown online |
| Tutorial | 2 | Hint system (`showTip`), objective line, Tanic's first quest | Text hints over play; the bible asks for teaching through play |
| Jump | 4 | Bible §11.1 lists jump and jump attacks | Not implemented |
| Status effects | 4 | Bible §11.4: bleed, poison, burn, frost, rot, curse… | Not implemented (Rot Tonic heals; rot does nothing) |
| Ranged weapons | 5 | Bible lists bow and crossbow | None |
| Black Knight, Mire Mother | 4 | Bible §22.3, §22.4 | Not in the game. The campaign was re-ordered (see §3) |
| Endgame | 3 / 5 | Boss rematches (solo), Marks to rank III, bestiary, deeds | Nothing new after the Grave King; levels 21–25 require grinding respawns |

## 2. The questions the owner asked

| Question | Answer | Evidence or reasoning |
| --- | --- | --- |
| Is the opening engaging? | Partly. The cold open is the right idea. After it, the first ask is "Speak to Tanic" then "make a weapon": an errand, not a hook | `q_bell` steps: `cflag:tanic > have:<any weapon> > cflag:tanic` |
| Is the tutorial understandable? | Probably, for controls. *Judgement:* it teaches by text, not by situation. Parry and lock are never taught by a fight that needs them | Hint system; no encounter that requires parry before Finlay |
| Is combat fun after 30 minutes? | *Judgement:* it stays fair, but plays the same: one moveset, foes that walk at you, no reason to change weapon | §1 rows on weapons and AI |
| Does every zone feel different? | Visually yes. Mechanically no: each zone is foes plus nodes plus a quest giver. The bible's regional mechanics (Law, knee-deep water, Naming, Toy Aggro) are missing except Naming (solo) | Zone builders; bible §6 "Unique mechanic" lines |
| Are resources worth collecting? | Until steel. After that, materials feed one recipe each. Herbs feed draughts. Grave dust and tallow feed one recipe | Resource map in the quest/progression map doc |
| Does equipment feel rewarding? | The first boss unique (Cookie's Blade, 22 dmg) is matched by the Iron Axe (23) sold one zone later. Smacko and Finlay's Longsword are strong. Black Knight armour (legendary, chest 17) is beaten by craftable Grave Iron (epic, chest 26) one zone later | `items.ts` |
| Do NPCs feel memorable? | The writing is good and specific. Few have arcs: Elspeth (Boe) and Voss (the ledger line) are the exceptions | `kingdom_npcs.ts` `after` lines |
| Do quests create interesting experiences? | The main quests do at their bosses. The side quests are errands | §1 |
| Do bosses feel distinct? | Cookie, Boe and Finlay: yes. The Grave King: no | `graveking.ts` |
| Is there a satisfying ending? | No. "TO BE CONTINUED" with the wrong boss's text | `App.tsx` `Ending` |
| Worthwhile activities after the ending? | Rematches (solo), Marks, bestiary. No new places, foes or rewards | — |
| Does co-op create teamwork? | No mechanic requires it. Bosses split attacks, so co-op is easier (MP design §4.1) | — |

## 3. Canon and structure conflicts

| ID | Conflict | Evidence | Recommendation |
| --- | --- | --- | --- |
| K1 | **Finlay vs Finster.** The bible's final boss is *Finster*: blonde, stocky, black field-captain armour, long sword, "Smell my fingers", fought at the Tear (§22.11). The game's *Finlay, Captain of the March* has the same look, line and rite, and is fought at the Black Keep as the third boss. The commit that built him (`898c21c`) cites "design bible: the Black Keep", but no Black Keep exists in the repository's bible. An owner brief outside the repository may be the source | `finlay.ts`, `bosses.ts`, bible §22.11 | **Owner decision D15.** Proposal in the campaign design §9: Finlay *is* Finster under his own first name. At the Keep he is beaten but not destroyed, and walks into the Tear. The final audience stays his. No renaming of shipped content |
| K2 | **Black Knight and Mire Mother absent.** The bible's Kingdom seal boss (Black Knight) and Mire seal boss (Mire Mother) are not in the game. Boe (bible: optional) is on the critical path through `q_collar` | `quests.ts` `q_collar` main; bible §22.2 "DECIDED … does not gate the Kingdom" | **D16.** Accept the implemented order for the current chapters. Make Boe's critical-path role explicit in the docs. Keep the Black Knight's oath story as a Keep side story (the knight who waited for Finlay). Defer the Mire Mother to a later Mire expansion |
| K3 | **Grave King identity.** Bible: "the king who ordered the March and died in it. He still takes roll." Phases: court of bones, personal duel, mass call; naming graves reduces adds. Implementation: Finlay's duel reskinned | `graveking.ts` | Rebuild to the bible (boss sheet in the campaign design §7.4) |
| K4 | **Boss pick progression.** Bible: each Warden's pick opens the next ore. Implementation: Iron Pick is sold; the Soulbreaker opens one ossuary wall (solo only) and no nodes; the Crown Shard has no use | `shops.ts` `hv_holt`, `seed.sql` nodes | Restore the rule (campaign design §6) |
| K5 | **Duplicate NPC names** across Hearthfen and Harrenvale (Holt, Elspeth, Maree) | `npcs.ts` v1–v3 | Rename the Hearthfen villagers |
| K6 | **Ending text** describes Finlay after the Grave King | `App.tsx` | Replace with the chapter epilogue (campaign design §8) |

## 4. Pacing and economy, computed from data

**XP route** (one clear of each zone's spawns, every quest, every boss):

| Point in the campaign | Cumulative XP | Level | Gate |
| --- | --- | --- | --- |
| After Cookie and Chapter I sides in Hearthfen | ~1,100 | 4 | — |
| Before the Keep (Kingdom, Hunt, Kennels, Mire cleared once, all sides) | ~7,100 | 12 | `q_keep` needs 11 ✓ |
| After Finlay | ~11,900 | 15 | `q_wasteland` needs 15 ✓ (no slack) |
| After the Grave King (Wasteland, Citadel cleared once) | ~25,400 | 21 | — |
| Level cap 25 | 39,200 | 25 | ~13,800 XP of respawn grinding with no new content |

The gates are hard: `vm_quest` raises *"You need to be level % for that"*, and the objective line then says *"Reach level N … foes on the roads give experience"* (`Game.ts` `objective`).

Read this as follows:

- The level gates are tight. A player who skips side quests hits `q_keep`'s level 11 or `q_wasteland`'s level 15 without the XP, and the only fix is repeating foes. That is the classic grind bottleneck.
- The last four levels have no content to earn them.

**Crowns.**

- **Income:** about 2,670 from quests and 1,880 from bosses, plus coin drops that grow steeply late (necromancer 60, standard bearer 160, grave confessor 220).
- **Spending:** concentrated in Harrenvale (a steel kit ≈ 12 steel × 40 = 480 crowns, plus the 320-crown steel sword) and Liss's boat-shop.
- **Late game:** no shop sells anything worth buying after the Mire, so crowns pile up.

**Equipment curve** (main-hand damage):

- stone knife 10;
- copper sword 14;
- iron 19–23 (sold);
- Cookie's Blade 22 (unique, outclassed at once);
- steel 26–35;
- Smacko 28;
- black iron 33;
- Finlay's Longsword 40;
- grave iron 39–44 (crafted);
- Grave King's Blade 52.

Spear and mace stop at iron. Daggers stop at steel. The Grave King's Blade arrives when there is nothing left to use it on.

## 5. What the game does well (keep and build on)

1. **Tone.** Cookie, Boe, Finlay, the nursery, the collar bell, "Smell my fingers": "absurdity with teeth" is real and rare.
2. **Fair, readable combat.** Telegraphs (`tell`), roll with invulnerability, parry with hit-stop, target lock.
3. **Three genuinely distinct bosses** (Cookie, Boe, Finlay) with phases and personality.
4. **Marks**: identity from evidence, the bible's third pillar made real.
5. **NPC reactivity**: post-boss lines and Mark remarks already exist.
6. **Server-authoritative persistence** and robust quest steps.
7. **Painted key art and the title screen.**

## 6. What holds it back (ranked by player impact)

1. The final available boss is a reskin, and the ending is wrong.
2. Combat has one moveset and an instant hit test, so weapons do not matter and fights blur together after an hour.
3. No through-line story: the Tear, the Wardens, Tanic, the Unmarked are set up in the bible and absent in play.
4. Errand side quests and a level gate that forces grinding.
5. Rewards that are obsolete on arrival (Cookie's Blade, the Black Knight set), and picks that do not open anything.
6. Zones without their own mechanic.
7. No reason to play after the Grave King.
8. Co-op is easier than solo and asks nothing of the group.

## 7. Highest-return improvements

| Rank | Change | Why | Size | Doc |
| --- | --- | --- | --- | --- |
| 1 | Rebuild the Grave King to the bible; write the real chapter ending | Fixes the end of the game | M | Campaign design §7.4, §8 |
| 2 | Swept hits + per-family movesets + poise | Makes every fight better | L | Campaign design §4 |
| 3 | Re-pace levels and rewards (XP curve, gates, uniques that stay relevant through upgrades) | Removes grind and dead rewards | M | Quest/progression map §5 |
| 4 | Through-line: Tanic's reveals, Finlay's story, the Unmarked's grave, the Crown Shard | Gives the player a reason | M | Quest map §2 |
| 5 | Replace errands with six authored side stories | Fewer, better quests | M | Quest map §3 |
| 6 | One signature mechanic per region | Zones play differently | M–L | Campaign design §5 |
| 7 | Enemy roles and simple perception | Fights vary | M | Campaign design §6 |
| 8 | Endgame loop built on existing systems (rematches, Marks, elites, a hard mode) | Reasons to return | M | Campaign design §10 |
| 9 | Co-op mechanics per boss | Teamwork | M | MP design §4.4 |

## 8. Remove or simplify

| Item | Action | Reason |
| --- | --- | --- |
| "TO BE CONTINUED" ending | Replace | Wrong and unsatisfying |
| Generic bounty board (`BOUNTIES`) | Replace with named **Hunts** (one per zone, a named elite with a story line) | Kill-count boards are the repetition the owner asked to avoid |
| "Give N" errands (`q_penn`, `q_mara`, `q_coal`, `q_stew`, `q_hides`) | Rewrite as short stories, or fold their rewards into the authored side stories | Collection padding |
| Iron Pick in Holt's shop | Remove from stock (characters that own one keep it) | Restores the boss-pick rule |
| Four separate Talent trees | Fold into Disciplines gated by Marks (D1) | Two parallel progression systems confuse |
| "One secret, mini-boss, puzzle, landmark per zone" checklist (first plan) | Replace with a curated list of exceptional places (campaign design §5) | Owner's instruction: fewer, better |
| Jump | Do not add a free jump. Add a context **vault/drop** at authored ledges only | Saves animation, collision and camera cost; keeps phone controls simple |
| Status-effect list from the bible | Implement only **rot** (Mire), **burn** (Ember, fire), and **dread** (Wasteland) | Each one earns a mechanic; eight is too many for a phone |
| Duplicate NPC names | Rename the Hearthfen villagers | Confusing |

## 9. Gameplay quality report (how improvement is measured)

Produced at each milestone as `Docs/perf/GAMEPLAY_QUALITY_<date>.md`.

**Sources.**

1. Human playtest forms (E2E spec §3).
2. Bot runs (correctness and timings only).
3. **Opt-in anonymous telemetry** after D17.

**Telemetry rules.**

- It sends only game events: session start/end, quest step reached, death, boss attempt/result, item crafted/bought, place found, revive, disconnect.
- Each event is keyed by a random per-character id. No name, IP, device fingerprint or free text.
- Events go to a `vm_telemetry` table with a 90-day retention.
- It is off by default in single player until the player opts in. It can be turned off in Settings at any time.

No number in a report is presented without its source and sample size. No figure is ever invented.

| Area | Measurements | Source | Healthy direction |
| --- | --- | --- | --- |
| Opening | Time and taps from title to first movement; time to first kill; time to first quest complete | Telemetry, playtests | Down |
| Tutorial | Share of testers who used roll, block, parry, lock-on in the first 30 min without prompts; "knew what to do next" answers | Playtests | Up |
| Combat | Hits landed / swings; parry successes per fight; deaths per hour by act; damage taken per encounter; "fun" score after 30 and 90 min | Telemetry, playtests | Fun stable or rising after 90 min |
| Progression | Time to level 5/10/15/20; time between meaningful upgrades (a weapon or armour tier, a Mark rank, a reforge) | Telemetry | No gap over 45 min of play without an upgrade |
| Exploration | Places found per act; rumours followed; optional content completed | Telemetry | Up, without completionist grind |
| Quests | Completion rate per quest; median time per step; abandonment points | Telemetry | Main quests ≥ 90% completion among players who start them |
| Bosses | Attempts, time to win, deaths per attempt, phase durations, solo vs party | Telemetry + encounter log (MP-50) | Within the E2E bands |
| Economy | Crowns earned and spent per act; items bought; unspent crowns at each act end; materials hoarded vs used | Telemetry | Spending tracks earning; unspent ≤ 3,000 |
| Multiplayer | Sessions with ≥ 2 players; revives per fight; disconnects per hour; party success rate | Telemetry + MP soak | Party success 50–80% on first attempts |
| Endgame | Players who start a post-game activity; completions per activity | Telemetry | Up |

**Not measured or optimised.** Session length, daily return rate, or anything that rewards keeping people playing longer for its own sake.


## 10. V4 re-verification (29 November 2026, `eb6ca56`)

Every V3 finding was re-checked against the code, or by running it. Where V3 was wrong, the correction is listed here. Where V3 was right, it stays.

| Topic | V3 said | V4 verified | Evidence |
| --- | --- | --- | --- |
| Movement speeds | Campaign §6.1 targets 2.2 / 5.2 / 7.0 m/s | Code: run 4.2 (named `walk`), sprint 6.4 (`content.ts` `SPEEDS`; `cap 7` is unused — V5); turn 12 rad/s; dodge 0.46 s with 0.32 s i-frames, 20 stamina (V5 correction); parry 0.22 s; stamina regen 32/s (10 while blocking). The V3 targets are withdrawn; tuning starts from the code (gameplay design §13.1) | `content.ts`, `Game.ts` `playerUpdate` |
| Camera collision | "None" (first audit) | Exists: boom 5.8 m outdoors (5.4 indoors, 7.2 portrait, 7.4 in boss fights) with 0.3 m collision stepping | `Game.ts` ≈ lines 2955–2996 |
| Soulbreaker | "Opens nothing" | Opens `v_waste_ossuary` (solo only) | `data/mining.ts` |
| XP route (§4) | ~11,900 XP after Finlay, gate "met with no slack" | Holds only with all side content. **Main quests with one clear of each zone (k = 1) give 10,237 XP after Finlay: 263 short of [**V5 correction:** this omitted the required `q_oath`; the real margin is +37 at k = 1, −760 at 75% and −1,438 at 50% (§11)] `q_wasteland`'s 10,500.** With half the foes, about 2,000 short. Act-end levels on the main path: 5 / 10 / 14 / 20; with all content: 6 / 11 / 16 / 21 | Simulation from data (quest map §5.1); CP-08, EC-07 |
| Main path final level | "17–19" | 18–20 (k = 0.5–1) | Same |
| Crowns | ~4,550 from quests and bosses | All content, cumulative by act: 340 / 1,804 / 3,902 / 7,706 | Same |
| Renderer cost | "~250 calls, ~740k triangles" | Hearthfen square at Low, 1280×720: 254 / 779,425 / 36 programs. Medium: same geometry, 108 programs | `Docs/perf/BENCH_BASELINE_2026-11-29.md` |
| Zone memory | Not examined | **New finding.** Textures 292 → 785 and programs 36 → 54 across six zone loads, with no unload code. Long phone sessions are at risk (PERF-03) | Same; `Game.ts` `ensureZone` has no dispose path |
| Materials | 71 / 16 / 21 / 30 | 56 Lambert / 15 Phong / 13 Standard / 24 Basic constructions | `grep "new …Material"` over `web/src` |
| Grave King | "A re-skin" | `graveking.ts` (23 lines) constructs `new Finlay(...)` with other colours and the same state machine | `play/bosses/graveking.ts` |
| Ending | Finlay text after the Grave King | Confirmed: `Ending` shows Finlay's text and "TO BE CONTINUED" after `q_wasteland` | `App.tsx` |
| Randomness | Not examined | **New finding.** `Game.ts` calls `Math.random` 32 times, including in gameplay outcomes, so refactors cannot be checked for identical behaviour without a seed (T-00) | `grep` |

**What was not verified.**

- Frame times on any real device: none was available, and headless frame times are not evidence.
- High-tier and other-viewport benchmark counts: the runs did not finish under SwiftShader.
- Any multiplayer session: none was run.
- Any human feel judgement.

The V4 scores in §1 are unchanged, because no score depended on a corrected fact except movement. Movement stays at 2/6: its weakness is the lack of committed attack turning and walk control, not the speeds themselves.

## 11. V5 re-verification and corrections (29 November 2026)

**Repository state, re-checked.**

| Item | State |
| --- | --- |
| Production | `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56` (Vercel) |
| `devin/veyrmarch-overhaul` | `eb6ca56` |
| `main` | `fac5197`, which fast-forwards into the overhaul branch |
| Other branches | `claude/lucid-rubin-95ao1j` is an old ancestor and already contained in the overhaul branch |
| PR #1 | Open, unchanged, head `eb6ca56` (GitHub API) |
| Checks run here | `tsc --noEmit` clean; `npm test` 80 of 80 pass; `npm run build` succeeds (run in this session) |
| CI | One workflow (`.github/workflows/ci.yml`) on `main` pushes and PRs only |

**Corrections to V4 (each verified in code or by running it).**

| V4 statement | Correct | Evidence |
| --- | --- | --- |
| Dodge costs 9 stamina | **20 stamina** (× talent and Mark modifiers), needs ≥ 12. The 9 is an unused `hitAt` argument | `Game.ts` ≈ line 3940 |
| Run 4.2 is "walk"; cap 7 | 4.2 is the run speed under a misleading constant name. `SPEEDS.cap` is never read | `content.ts`; `grep` |
| Touch dead zone 0.08 | 0.12 (touch), 0.18 (pad) | `ui/Controls.tsx`, `Game.ts` `PAD_DOWN` |
| Keyboard: LMB/RMB attack, J journal | No RMB binding; LMB click = light only; J is attack | `Game.ts` `onKeyDown`, `Controls.tsx` |
| `q_wasteland` 263 XP short on the main path | +37 with every foe killed once. V4 omitted the required `q_oath`. −760 at 75% and −1,438 at 50% of foes | `Docs/design/sim/` |
| Boss expected levels L5/L10/L14/L20 | Fight-start levels L3/L8/L11/L16 (typical profile). V4 used act-end levels | Same |
| EC-07 smooths Act IV | Changes no gate; withdrawn | Same |
| Medium = Low counts | The Medium count method is unreliable for multi-pass frames | `Docs/perf/README.md` §3 |
| G-13 "instance and merge foliage" | Foliage is already chunk-merged (`ChunkBatch`). The excess triangles are dense merged forest without LOD; the remaining calls are buildings, props and actors | `engine/kit.ts` |
| Grave King naming is unapproved lore | The bible (§6.4, §22.5) approves the roll, the hesitation, the three phases and "naming graves reduces adds". Only the spoken lines, the dais-naming and the ending variant are proposals | `MASTER_GAME_DESIGN_BIBLE.md` |
| Normal-foe XP in co-op | Only the last hitter gets it. A teammate's claim returns `dup` | `Game.ts` `claimKill`, `vm_loot` |

**Measurable quality criteria.** The gate checks these; the evidence type is in brackets.

| System | Criterion | Evidence |
| --- | --- | --- |
| Movement | Time to 95% speed ≤ 0.25 s; stop ≤ 0.15 s; foot slide < 5 cm | Automated |
| Combat | 0 false hits in 200 swings per family (CT-01); family DPS within ±12% of the sword; ≥ 4/5 "more satisfying" (CB-08) | Automated and human, reported separately |
| Enemies | Every attack tell ≥ 0.35 s with a sound; ≤ 2 attackers per player | Automated |
| Bosses | Every phase check in gameplay design §13.6; "distinct from the others" ≥ 4/5; "I understood why I died" ≥ 4/5 | Automated and human |
| Progression | No main-quest lock; act-end levels inside the quest map §5.1 bands ± 1 | Automated (bot + simulator) |
| Controls | No binding conflicts (CL-07); every action on all three devices | Automated |
| Performance | Per-pass budgets on every view (counts); p95 frame time on reference devices | HEADLESS / DESKTOP for counts; DEVICE for times |
| Presentation | Low "looks intentional" ≥ 3/5; HUD has no overlaps at 390×844 and 844×390 | Human; automated |

**Outstanding issues not fixed by planning.**

1. No real-device measurement exists (D6).
2. Medium and High counts are unmeasured.
3. Multiplayer has not been run live.
4. Human feel judgements do not exist yet.
