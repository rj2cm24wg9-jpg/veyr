# Development log

## A refused texture decoder no longer leaves the traveller white (25 Dec)

- Found on the live site after #271: once, after a reload, the traveller stood there as a plain white figure and the console held "Couldn't load texture blob" errors. Refusing the two files of the texture decoder (`/basis/basis_transcoder.js` and `.wasm`) on a return visit gives exactly that picture. Three keeps a decoder download that failed for as long as the loader lives, and its glTF loader then hands over models without their textures instead of failing.
- `decoderReady()` in `engine/ktx2.ts`: every loader of compressed textures waits for its decoder, asks again three times when it is refused, and otherwise fails, so that the stand-in stays instead of a white model. The next model asks afresh.
- `again()` in `engine/again.ts`, used by `loadGobkit()`: the traveller's body, other players' and the scenery that share this loader are asked for again over two minutes, so one bad moment does not cost a player their looks for the whole visit.
- `public/sw.js`: a file the host refuses (status 400 and up) comes from the kept copy when there is one. The build now lists the decoder first among the files the worker keeps, and `check:bundle` fails if it is missing there.
- Tested: `npx tsc --noEmit`; `npm test` (8,596 tests, 8,595 pass, 0 fail, 1 skipped); `npm run seed` (no diff); `check:assets`, `check:normals`, `check:bundle`; `npm run bench:validate`; `e2e/smoke.mjs`. New tests: `sw.test.ts`, `ktx2.test.ts` (three's own loader against a host that refuses) and `again.test.ts`. In a headless browser: decoder refused once, the body is painted; refused until the player had stood in the world for a while, the painted body arrived by itself 23 s after the host relented; never served, the stand-in in its tan coat. No white model in any of them.
- Not tested: why the host refused those files on the live site is not known, so that this was the cause there is a close match, not proof. No real phone or graphics card.

## Digging anywhere in the starter land, Single Player (25 Dec, on a branch, not live)

- **What a player gets.** The ground of the starter land can be dug in every direction, 45 m down: earth with bare hands, rock and ore with a pick. What comes out goes into the pack and can be put back, ground can be levelled at the height the player stands at, lamps can be hung, and everything is there after a reload. Loose ore in the grass marks the top of a vein. In both views, with mouse and keys, touch or controller. Shared worlds cannot be dug yet: they have no way to agree on a hole.
- **With a controller, and on a television.** RT digs with a pick in hand; a sword strikes, except more than 2 m down, where every blow is for the rock. X digs as E does. LB with the D-pad puts ground back (left, held), changes it (right) and levels (up), and below ground LB and A climb out in place of the steed. All of it can be rebound, and buttons a player chose earlier stay theirs. The panel is then a list to read, which joins LB's own list while LB is held. Each blow shakes the controller a little, rock more than soil.
- **Where things are.** `world/digField.ts`: the blocks, what may be done to them, the save format. `data/strata.ts` and `world/geology.ts`: what the ground is made of, worked out from the world's id and never saved. `world/digProtection.ts`: ground that may not be dug, and the words that say why. `engine/digMesh.ts` and `engine/digTexture.ts`: the cut surface and its shader. `play/digging.ts`: the player's side. `net/dig-save.ts`: the hole and what came out of it, saved in one transaction. `ui/Mining.tsx`: the panel.
- **For anyone who puts something on this ground.** A hole dug on Low is still there on High. A thing that only some presets draw, that has no collider, or that can be gone for a while needs a line in `STANDS` or `PROPS` in `digProtection.ts`, with words that make sense where it is not to be seen. Plants that should go with the turf carry `userData.plants` (type `Plants` in `engine/kit.ts`). The land's ground weights (`splat`) add up to 1; more than that means turf worn down round a hole.
- **New ids, for approval.** Items `mat_soil`, `mat_sand`, `mat_clay`, `mat_gravel`, `mat_granite`, `mat_slate`, `mat_basalt`; recipes `recipe_home_sand_glass`, `recipe_home_granite_brick`, `recipe_home_slate_brick`, `recipe_home_crucible_steel`, `recipe_gravel_flint`. The items are the catalogue's Terrain entries D2101 to D2104 and D2106 to D2108 (it says Topsoil where the game says Soil; Limestone, D2105, is not in the ground yet). No existing id has changed. The generated SQL files hold the new rows and have been run nowhere. The five depth names the panel shows (`LAYERS` in `data/strata.ts`) are working names, saved nowhere, and wait for approval too.
- **Tested before main's Xbox mode (#283) was merged in.** `npx tsc --noEmit`; `npm test` (8,747 tests, 8,746 pass, 0 fail, 1 skipped); `npm run seed` (no diff); `npm run build`, `check:bundle` (Game 862 kB of 900), `check:assets`, `check:normals`. In the real game, headless: `scripts/mining-dig.mjs` (both views, desktop and phone size) and `scripts/mining-start.mjs` (a new miner's first hour from an empty bag, desktop and touch, in several fresh worlds), no page errors, on the dev server and on a finished, minified build. Every square metre of the land asked on Low and on Medium: 70,562 of 98,832 may be dug from the grass, the same on both. Low draws 40 to 50 calls and at most 185,000 triangles along those routes, 78 calls and 190,000 triangles at the rim of a pit, no shadows; a dug block redraws in under 1 ms. The whole land was then looked at on Low, 168 places, four ways round, by day and at night (1,344 views at phone size). All this slice adds to land nobody has dug is the loose ore, one call and at most 3,600 triangles while some of it is in view, and it takes no view over a limit. By day the dearest views are 117 calls and 246,000 triangles. At night two go over the 250,000 triangles with or without the ore: (-8, 128) looking south, 260,000, and (64, 128) looking west, 254,000.
- **Finished on 25 Dec, with main merged up to #293.** On the final code: `npx tsc --noEmit`; the whole `npm test` (8,852 tests, 8,851 pass, 0 fail, 1 that skips itself); `npm run seed` without a diff; `npm run build`; `check:bundle` (Game 863.6 kB of 900); `check:assets`. On a finished, minified build: `scripts/mining-dig.mjs` on desktop and phone size in both views, and `scripts/mining-start.mjs` with keys and with touch, six routes, no page errors. With a simulated controller: `scripts/xbox.mjs --part mining`, 21 of 21, and `--part play`, 27 of 27. A second reader found seven faults in the controller part, all mended: a list that LB opened late, buttons that did two things at once, and the supper card lying over the digging panel among them. The panel and the card were then looked at on nine screen sizes.
- **Left for whoever merges it.** Approval of the new ids and names above. No pull request is open for it.
- **This is where digging in `web/` ends for now.** Since 25 Dec Godot is the primary engine and Xbox the first target (`native-godot/`); the web game is the fallback and the reference. Caves, and everything else about mining, building, crafting and survival, go on there.
- **For anyone who takes pictures on Medium or above.** The test hook `renderMin(n)` also skips the drawing of the sky that lights the shade there (`createSkyEnv` in `engine/ibl.ts`), which happens once and is then kept until the hour has moved by 0.6. Shade then comes out nearly black in the picture, though not in the game: a shaded pit wall measured 6 of 255 this way and 42 as a player sees it. Before the picture, call `renderMin(1)` and move the hour by 0.7 and back. Low is not affected.
- **Not tested.** No real phone and no real graphics card: phone checks were a desktop browser at phone size, and the counts are not a frame rate.
- **Not done in the web game.** Digging in shared worlds (W03), caves, the deeper layers' own dangers, tool wear, boss gates on dug ore. Digging gives no experience, so the Copper Pick (level 2) still wants a fight or a task first.

## Graphics overhaul, stage one, is live (25 Dec)

- Pull request #271, merge commit `a544a854`, production deployment `dpl_22dkFf1EvU3kmwgyZKDpDcUhwtaR`, live since 25 Dec 02:00 UTC. To go back: `dpl_EFpVAVohH9zJQsVqrFdykbL3CEB6` (main `49b2af1a`).
- What a player sees: five quality settings that pick themselves on a first visit and can be changed in Settings; a graded sky, height fog and near and far shadows; layered ground, dense grass that bends, new trees and forest floor; timber, plaster, thatch and stone with real surfaces, lit interiors; a creek and river with foam and depth; rain that wets the ground; a redrawn HUD and menus in one dark-medieval style, with safe areas for phones.
- Checked on the live site: the new build is served, a new character enters the world, a hit lands on a wolf, position and bag survive a reload, an offline reload still plays. That run also found the fault above.
- Counts (headless, so never a frame rate): Low stays inside 120 draw calls and 250,000 triangles in all six benchmark views and draws no shadows.
- Not tested: frame rate on a real phone or graphics card. On GitHub the long browser jobs were cancelled when the pull request was merged, so they did not finish there; "location notice and map" is red for a reason older than this work (it expects an overlap that neither layout has).

## Combat flag accepted: daggers (18 Dec)

- `cb09` (CB-09) joins `ACCEPTED` in `web/src/ui/flags.ts`: daggers use their own quick moveset (`systems/combat/dagger.ts`), step instead of rolling (quickstep: 0.34 s, 0.24 s invulnerable, 0.6× stamina), and a backstab on an unaware foe hits ×2 instead of the ×1.25 opening. A stored `veyrmarch.ff.cb09` = "0" brings back the old shared chain on a device.
- No numbers changed: the values were already in the game behind the flag. `dagger.test.ts` holds the card's acceptance: light and heavy DPS within ±12% of the sword at the same tier, and less stamina per second.
- Tested: `npx tsc --noEmit`, `npm test` (1615 pass, 0 fail on main 56d3f9f; `flags.test.ts` pins the default), `npm run seed` (no diff), `npm run build`. In-browser run on a test build (`VITE_MP_TEST=1`, `?bench=1`) with the flag "1" and "0": a copper sword and a steel dagger each swung three lights and a heavy at bandits in the hunt. With the flag on the dagger's blows landed as `dagger.light2` (48, an opening) and `dagger.heavy` (40); with it off they landed as the old `dagger.light1` chain (18 to 23). Repeated on the default-on build after the rebase: flag on, the dagger landed all four (lights 23, 24, 24, heavy 40); flag "0", lights 20 to 23 and heavy 30. On main 56d3f9f: flag on, lights 23, 23, 42 (an opening) and heavy 40; flag "0", lights 18 to 23. No page errors in any run.
- Not tested: in the first flag-on run, two of the dagger's four swings missed bandits that moved, because the dagger's reach is short (+0.4 m); that is the card's "commit to closeness". The quickstep and a deliberate backstab from behind were not played in the browser. No hand play-through on a touch device; not checked online.

## Combat flag accepted: movesets (18 Dec)

- `movesets` (CB-02) joins `ACCEPTED` in `web/src/ui/flags.ts`: sword, mace and spear each use their own reach, arc, damage, stamina and tempo from `systems/combat/movesets.ts`. Dagger plays as sword; axe and greatsword play as mace until CB-09..11. A stored `veyrmarch.ff.movesets` = "0" brings back the old shared chain on a device.
- No numbers changed: the moveset values were already in the game behind the flag.
- Tested: `npx tsc --noEmit`, `npm test` (1574 pass, 0 fail after rebase on e727099; `flags.test.ts` pins the default), `npm run build`. In-browser run on a test build (`VITE_MP_TEST=1`, `?bench=1`) with the flag on and set to "0": copper sword, blackiron mace and iron spear each swung three lights and a heavy at bandits in the hunt. With the flag on, blows landed as `sword.*`, `mace.*` and `spear.*` (mace light 40 and heavy 56 against the sword's 14 to 26). No page errors in either run.
- Not tested: the test hook restarts the chain on every swing, so light2 and light3 were not played in the browser (`movesets.test.ts` covers the chain). With the flag on, the spear's heavy thrust (arc 0.9) missed a moving bandit in a crowd of three; that is the spear's narrow, weak-in-a-crowd design. No DPS or stamina measurement in play; no hand play-through on a touch device.

## CH2-05: after the Grave King, the objective never goes blank (18 Dec)

- Found by playing past the king: with the main road walked and Caldus's side work done, the objective line was empty and the HUD tracker vanished after "Keep exploring".
- `roadDone(book, content)` and `OPTIONAL_BOSSES` (bosses no quest names; today Bram) in `systems/quests.ts`; `afterRoad()` in `Game.ts`, used when `nextWork` has nothing. If Bram still stands in this world, the line reads "Face Bram · Hearthfen & the Giant Forest · … Not needed for the road." with a marker on his ring (or the way toward it). Once he is down too, it reads "The Grave King is dust · The road goes on in a later chapter. Until then the realm is yours to roam." with no marker.
- `src/game/systems/quests-after-road.test.ts`; `scripts/chapter2-flow.mjs` fells the king, closes the ending, and reads the three after-road beats (15 beats). `CH2_SHOTS=<dir>` saves the two tracker screenshots (checked by eye for this change).
- Checked: 1570 tests, 0 fail; tsc; build; check:bundle; seed unchanged; chapter2-flow 15 beats; starter-flow 13 beats.

## CH2-04: Finlay to Caldus, the handover (18 Dec)

- Found by playing from Finlay's throne: once he fell online the objective read "Speak to the quest giver · they have work for you" with no marker. Caldus lives in the Wasteland's zone file, which the objective did not load, so `NPC_HOMES` in `Game.ts` had no entry for him.
- Caldus's definition moves to `world/zones/waste_npcs.ts` (re-exported from `waste.ts`) and joins `NPC_HOMES`. The objective now reads "Speak to Brother Caldus · The Undead Wasteland" and marks the stair down at the Keep's south end.
- Second defect, found on the same run: a boss prize that arrived while a talk was open replaced the talk, so the offer's end never ran and the quest was not taken (in a party, someone else's killing blow could do this). The prize now waits for the talk to end, and a quest talk that carries on (`carryOn`) keeps its time while the prize is on screen.
- `src/game/data/quest-givers.test.ts`: every quest giver and step NPC has a home the objective can find (fails on `q_wasteland` and `q_last_rites` without the fix).
- Test-only: `/dev/story` takes `at` (quests in hand at a step); the `refresh` test hook applies the saved character (bag, level, quest book), not just the bag. `scripts/chapter2-flow.mjs` now starts at the throne, fells Finlay through `vm_boss_hit`, and follows the marker down: 12 beats.
- Checked: 1559 tests, 0 fail; tsc; build; check:bundle; seed unchanged; chapter2-flow 12 beats; starter-flow 13 beats.

## CH2-03: short hand-ins point at a source (18 Dec)

- Found by playing Last Rites through: with 1 of 4 grave dust the marker sat on Caldus, so the player was walked back to him empty-handed.
- `lootKinds(items)` in `data/world.ts` (from `MOB_LOOT`); `stepTarget()` in `Game.ts`: a `give` step whose item count is short points at the nearest node with the item or living foe that drops it in this zone, else the NPC as before.
- `scripts/chapter2-flow.mjs` plays Last Rites to the end (five zombies, both hand-ins, short and topped up): 10 beats. `scripts/starter-flow.mjs` now waits for the bag to show 4/4 before talking to Mara, since the marker rightly stays on the veins until then (assertions unchanged).
- Checked: 1558 tests, 0 fail; tsc; build; check:bundle; chapter2-flow 10 beats; starter-flow 13 beats.

## Combat flags accepted: poise, hit reactions, riposte (17 Dec)

- PR #126 turned `poise` and `reacts` on for everyone (`ACCEPTED` in `web/src/ui/flags.ts`); this change adds `riposte` (CB-04). A stored `veyrmarch.ff.<name>` = "0" turns one off on a device.
- Player-visible: poise bars and staggers, hit flinches, boss poise and Bram's heartwood phase (#126); a parry opens a 0.8 s riposte (next light blow ×2 sword, ×1.6 other families) and a guard broken at 0 stamina staggers the player for 0.9 s (this change). No numbers changed.
- Tested: `npx tsc --noEmit`, `npm test`, `npm run build`, and CI (core, benchmark, MP-T0). `flags.test.ts` pins the default and the off switch.
- Not tested: no hand play-through of a parry or a boss stagger in the live build; no before/after screenshots (behaviour, not visuals).

## CH2-02: follow a quest from the Journal (17 Dec)

- Found by the Chapter II play-through: Caldus gives four side quests beside the main one, but `tracked()` always returned the main quest, so side work had no objective line or marker.
- `followed()` and a `follow` argument on `tracked()`/`journal()` (`systems/quests.ts`); `followQuest` in `Game.ts`, kept in localStorage as `veyrmarch.follow.<charId>` like the hotbar (not sent to the realm); `api.follow(id)`; a Follow/Following button on each live Journal row (`App.tsx`, `styles.css`, 44 px target). A followed quest speaks before the starter path.
- `scripts/chapter2-flow.mjs` takes Last Rites, follows it with the real Journal buttons, fells a zombie (1/5 on the objective), unfollows, and carries on down the main road: 8 beats.
- Checked: 1537 tests, 0 fail; tsc; build; chapter2-flow 8 beats; starter-flow 13 beats; Journal looked at 844x390.

## CH2-01: the Wasteland's opening and the bone gate marker (17 Dec)

- Found by playing Chapter II on the local realm (`web/scripts/chapter2-flow.mjs`, new): a character with Chapter I done goes down from the Keep and follows the objective to the Grave King's door.
- `q_wasteland` opens with "reach waste" then "talk caldus", but Caldus gives it in the Wasteland, so the player was sent to find the man in front of them. `carriesOn()` (`systems/quests.ts`) recognises that shape; `Game.ts` reopens the talk once the realm has moved the quest to the talk step. Client only: quest definitions and the seed are unchanged. Only `q_wasteland` has the shape today (`quests-carry.test.ts`).
- `stepTarget()` now resolves a flag step through `WORLD_FLAGS.needsMob` to the foe (or its spawn, or the way to its land).
- `/dev/story` on the local dev server (test harness only) starts a character with named quests done and some experience.
- Checked: 1509 tests, 0 fail; tsc; build; chapter2-flow 6 beats; starter-flow 13 beats.

## 2026-10-06 — T001 Repository audit

- Task: T001
- What changed: Audited an empty GitHub repository. Recorded contradictions already settled by the architecture bible and the programme. Copied the source documents into `Docs/` and marked them as copies.
- Files: `PROJECT_AUDIT.md`, `README.md`, `DEVELOPMENT_LOG.md`, `KNOWN_ISSUES.md`, `TECHNICAL_DEBT.md`, `CHANGELOG.md`, `Docs/**`
- Tests run: none. T001 requires none.
- Results: Repo had zero commits before that one.
- Performance numbers: none.
- Next legal task at the time: T002, blocked on the editor.
- Commit: `91b3449`

## 2026-10-06 — Simulation, content, and automated tests

- Task: programme rules that do not need the editor. T006, T017–T021, T030–T032, T048, T054–T061, and the content behind them. Unity tasks are not closed.
- What changed: Pure C# `Veyr.Content` and `Veyr.Sim`. Slice catalog for items, recipes, nodes, bestiary, eleven bosses, ten regions, named cast, quests, Ember, camp pieces, settlement tiers, events. World simulation for move rejection, gather, craft, combat, Cookie and Boe grants, seals, atomic saves. Console harness `Veyr.Loop`.
- Files: `Packages/com.veyrmarch.*`, `sim/**`, `tools/Veyr.Loop`, `ProjectSettings/ProjectVersion.txt`, `Packages/manifest.json`, `Assets/_Project/INTEGRATION.md`
- Tests run: `dotnet test sim/Veyr.Tests.Sim/Veyr.Tests.Sim.csproj` on .NET SDK 8.0.425.
- Results: 47 passed, 0 failed. Loop harness printed a knife id reused on replay and a wolf dying in three hits of 10.
- Performance numbers: none. No scene, no device.
- Decisions recorded:
  - Stone knife stations are Hand and Bench. The design bible names Hand. The first ten minutes and the programme also name the bench.
  - Iron nodes require `seal_cookie` and Cookie's Pick. A copper pick is rejected. That follows programme T059, not the material table row that says a copper pick mines iron.
  - Copper sword inputs (5 copper, 1 wood, 1 flint, bench) are slice tuning. The bible names the sword and does not give the counts.
  - Damage, health, and speeds are data in the catalog. They are not a feel pass.
  - Fists do not block. A shield does. Greatsword rank 4 may block clumsily.
  - The Green Gate reads `seal_cookie`. The Core is not consumed and does not re-lock the gate.
- Not done: any Unity compile, any scene, any device frame time, client adapters, NGO, corpse object in the world (the drop rule is tested; the body on the ground is not).
- Next legal task: open the repo in Unity 6.3 LTS and compile the packages. Then T002 can be marked, and client adapters can be written against a real editor.

## 2026-10-06 — Systems past the first slice, still without the editor

- Task: sim portions of combat depth, dungeon rules, magic schools, net envelopes, and content audit. Unity tasks stay open.
- What changed: Status buildup and cleanse. Enemy telegraphs (wolf pounce slower than goblin rush, elite slower still). Cookie dungeon layout with a stable seed, a trap tell, and a weight door. Loot that will not mint a second unique. Survival durability, unique dulling, greatsword versus shield, hunter move and knight dodge cost. Seven magic schools plus Open the Tear behind `seal_guardian`. Corruption tax, haunt, and rite backfire. Protocol rejection, 90 second reconnect, interest filter. Dialogue advance, corpse record, local haptics setting, catalog fingerprint. `Veyr.Check`. Input action map and prefab spec, neither opened by Unity.
- Tests run: `dotnet test sim/Veyr.Tests.Sim/Veyr.Tests.Sim.csproj` on .NET SDK 8.0.425.
- Results: 64 passed, 0 failed, after the new tests were added to the previous 47.
- Performance numbers: none. No scene, no device.
- Decisions recorded:
  - Status buildup is 30. Tick damage and durations are tuning. Campfire cleanses bleed, burn, frost, and silence.
  - A light chain is three swings inside 15 ticks. The third hit is ×1.15.
  - Durability is off in Adventure. Survival and Hardcore chip. Uniques dull to 90% and never break. Counts are 20 and 40.
  - A copper trinket multiplies lightning mana by 0.85. Cookie confuse is a 10% humanoid roll. Combat-rank sum past 24 takes a soft tax.
  - Corruption above 50 raises shop prices by 25%. At 80 a haunt may spawn. At 100 the next rite backfires for 20 and drops corruption to 80.
  - Corpse records last 10 minutes. There is still no mesh.
  - Lethal wind-up is 8 ticks when a hit could kill a fresh 80 HP player. Finster's circle is 100 ticks.
  - Slice scene ids that may ship are Boot, Forest_Blockout, Cookie_Nursery. Kingdom is data only.
- Not done: any Unity compile, any scene, any device frame time, NGO, a visible corpse, bow four-piece damage.

## 2026-10-06 — Playable browser client

- Task: a game you can open on a phone. Unity stays out of this build. No Unity scene was created. No Unity task was marked done.
- What changed: `web/` is a Vite + React + Three.js client. It plays Hearthfen, the forest, gather, craft, combat, the nursery castle, the weight door, Cookie, the three unique rewards, the Green Gate, and the wheat road to a shut fortress. Touch stick, strike, dodge, block, use, pack. Saves in localStorage.
- Tests run: rules unit tests in the client; a browser pass that walked, turned, gathered, crafted a knife, killed a wolf, entered the castle, opened the weight door, killed Cookie once, and stood on the Harrenvale road with the gate open.
- Results: that loop completed. Walk speed read 4.2. Holding A while moving forward increased yaw. Holding D decreased it.
- Decisions recorded (browser slice, not catalog changes):
  - Wolf bite is 12, not the catalog 4, so the telegraph is worth a dodge.
  - Bandage heals 28.
  - Stump shield can also be crafted: 3 wood + 1 fibre at the bench. It is also a world pickup.
  - Ember's mana pool is 20.
  - The browser steps at 1/60. The sim's conceptual rate is still 20 Hz.
  - The nursery is offset to x=400 so it does not sit inside the forest.
  - Keyboard sprint is Shift. A full stick sprints. Walking with WASD does not.
  - Light chain matches the sim: three swings inside 0.75 s, third hit ×1.15.
- Not done: Unity, a second player, the rest of the kingdom, a public URL until Vercel is linked.



## 2026-10-06 — Port Veyr.Sim and Veyr.Content to Unity's compiler (P0)

- Task: T003 prerequisite. Found during the takeover audit: the sim and content packages could not compile in Unity 6. They used C# 10–12 (`required`, collection expressions, file-scoped namespaces, `record struct`, raw strings), .NET 8 implicit usings, and .NET 5+ APIs (`System.Text.Json`, `SHA256.HashData`, `Convert.ToHexString`, `File.Move` overwrite, `IReadOnlySet`, `Enum.GetValues<T>`). The earlier "64 tests pass" was true on .NET 8 only.
- What changed: All runtime and test sources rewritten to C# 9 / .NET Standard 2.1 with no behaviour change. `IsExternalInit` polyfill per assembly. In-house `JsonNode` / `JsonWriter` replaces `System.Text.Json` (explicit field writes, IL2CPP-safe, exact `ulong` seeds). `Hex.Sha256` replaces the .NET 5 hashing helpers; the catalog fingerprint is byte-identical.
- Save store: temp file is flushed with `Flush(true)` before the rename. The rename uses `File.Replace`. Two previous generations are kept as `.1` and `.2` (the bible asks for previous snapshots retained). Before, `.bak` was overwritten with the new file on every write, so no previous copy existed. Read order: current, finished temp (kill before rename), `.1`, `.2`.
- Tests changed: `TornSaveFallsBackAndAFinishedTempIsKept` now writes two generations and also covers kill-before-rename and a torn temp. `CookieGrantsOnceOpensTheGateAndSurvivesReload` saves the character twice (immediate unique save plus the dirty-timer save) before tearing the file. Neither test was weakened: the old version only passed because the backup was a copy of the newest write.
- Build enforcement: `sim/Directory.Build.props` builds the Unity-shared libraries as `netstandard2.1`, C# 9, implicit usings off, nullable off (files opt in with `#nullable enable` as in Unity), warnings as errors. `sim/Veyr.Tests.UnityCheck` compiles the test sources against NUnit 3.5, the version Unity's `com.unity.ext.nunit` forks.
- `global.json` accepts any 8.0 SDK feature band (was pinned to 8.0.425, which this container does not have).
- Test asmdef uses the current Test Framework form (`UNITY_INCLUDE_TESTS`, `nunit.framework.dll`, TestRunner references) instead of the deprecated `optionalUnityReferences`.
- Tests run: `dotnet test sim/Veyr.Tests.Sim` → 64 passed, 0 failed. `dotnet build sim/Veyr.Tests.UnityCheck` → 0 errors. `Veyr.Loop` exit 0, `Veyr.Check` audit clean, fingerprint `82FC867A…6E06`.
- Not verified: a real Unity compile. This build reproduces Unity's language version and API surface; it is not the Unity compiler.
- Next legal task: 20 Hz world step (T006/T007 sim side).

## 2026-10-06 — T006/T007 sim side: 20 Hz world step and movement authority

- Task: T006 (sim clock), the sim half of T007, and the authority shape Phase 2 needs ("input produces `PlayerIntent`, not direct transform authority").
- Found: `WorldSimulation.Tick(intent, actor)` advanced the world clock once per actor, so two players made the world run at 40 Hz. Mob stagger and i-frames never counted down because only the ticked player was updated. Hurtbox history for mobs was only written by hand from tests. A half-pushed stick moved at full speed. The hunter set's 1.05 move bonus was clamped away.
- What changed:
  - `Submit(actor, intent)` queues per player; two intents before a step merge (newest movement, buttons kept). `Step()` records every actor's pose for rewind, applies players in join order, ticks statuses for every actor and every boss, then advances the clock and day once. `Tick` and `TryMove` are now Submit plus Step, so tests and harnesses use the same path.
  - Position claims: a client that moves its own CharacterController sends where it ended. `Movement.ValidateClaim` keeps a per-body budget refilled at the cap (dodge speed during the dodge burst), banks at most 0.5 s, and borrows the 0.15 m slack instead of granting it every tick. It refuses NaN, a jump over 6 m ("teleport"), a fall faster than terminal, sustained climb beyond the jump apex ("climb"), and any path through a closed blocker.
  - `WorldGeometry` blockers: ground-plane walls the sim enforces whatever the client's physics does. A gate blocker opens through `WorldFlags.GateOpen`. A body inside a blocker may always leave.
  - `SimEventLog`: Dodged, MoveRejected (with the authoritative position), Hit, Parried, Killed, Respawned, ItemGranted, SealSet, Rejected. Hosts drain it; it caps at 4096 so a host that never drains cannot leak.
  - `ActorBody` gains Y, Yaw, SpawnY, DodgeTicks, MoveBank, Ascent, LastSeq. `MoveTuning` gains dodge, jump, gravity, terminal fall, slack, and bank values.
- Tests run: `dotnet test sim/Veyr.Tests.Sim` → 81 passed (64 existing, 17 new in `WorldStepTests`). `Veyr.Tests.UnityCheck` → 0 errors.
- A test caught the first version of the budget letting a sustained 9 m/s claim through (slack refilled every tick). Fixed before commit.
- Not done: AI in the step (Phase 6), Unity physics sweep on a dedicated server (Phase 13).
- Next legal task: repair the gather, craft-station, and flank authority holes.

## 2026-10-06 — Repair sim authority holes (gather, station, flank, forged ids)

- Task: repair of existing sim code against architecture §7.2, §8, and §40. Found in the takeover audit.
- Found:
  - `TryGather(actor, "node_flint")` took a node *type*, with no position, reach, or depletion. A client could mine anything from anywhere, forever.
  - `TryCraft(..., StationId.Bench, ...)` believed the client's claim that a bench was there. Programme micro-milestone 5.5 (bench range check) was not met.
  - `TryAttack(..., flank, ...)` took flank from the client, so any client could claim the +20 posture flank bonus.
  - An unknown target, recipe, or actor id threw `KeyNotFoundException`, so a forged message could crash the authority.
  - A staggered attacker could still swing. A material or key could be equipped as the main-hand weapon.
- What changed: `NodeInstance` and `StationInstance` placed in the world with positions. Gathering takes an instance id and checks actor, life, reach (2.5 m plus a 2.5 m vertical allowance), and charges, then the existing seal and tier gates. Nodes have charges (default 3) and a respawn timer (default 90 s) restored in `Step`. Station crafts need a placed station of that kind in reach; the reach check runs after the idempotency replay, so a retried craft after walking away still returns the same item. Flank is `Reach.Flank` from the target's yaw. Unknown ids and self-targeting are refused. Every refusal writes a `Rejected` event with a reason.
- Tests run: `dotnet test sim/Veyr.Tests.Sim` → 93 passed (12 new in `AuthorityTests`). `Veyr.Tests.UnityCheck` → 0 errors. `Veyr.Loop` exit 0.
- Existing tests updated to place nodes and stations instead of naming node types; their assertions are unchanged.
- Not done, logged as debt: swing recovery. The sim has no per-weapon attack interval, so a client can swing as fast as stamina allows (architecture §7.2 "cooldown skip"). It belongs to the Phase 7 combat spike (T027–T028) with the moveset timing.
- Next legal task: `Veyr.Net`, `Veyr.Server` embedded host, and the pure client core.

## 2026-10-06 — T007/T009–T012 pure halves: net contract, embedded host, client core

- Task: the parts of T007 (boot tick via adapter), T009 (joystick and look), T010 (move model), T011 (camera maths), T012 (dodge button and flick), and T014 (frame numbers) that do not need `UnityEngine`. The MonoBehaviours that wrap them are the next commit.
- New assemblies (all `noEngineReferences`, all built here under Unity's C# 9 / .NET Standard 2.1 limits):
  - `Veyr.Net` (`Packages/com.veyrmarch.net`): `IntentMessage`, `ActorSnapshot`, `WorldSnapshot`, `ISimEndpoint`, `SessionContext`, protocol version. Plain structs; no netcode package until Phase 13.
  - `Veyr.Server` (`Packages/com.veyrmarch.server`): `EmbeddedHost`, the offline authority. Fixed 20 Hz steps from real time, at most 5 per frame, with dropped time counted. Intents are bound to the host's actor, never read from the message. Interest-filtered snapshots reuse one list. `LocalSession.Start` builds world, body, host, and context.
  - `Veyr.Client.Core` (`Packages/com.veyrmarch.clientcore`): floating `VirtualStick` (follows the thumb past the rim, dead zone, rim = sprint), `LookDrag` (degrees per screen height, invert), dodge flick (fast short swipe; the camera turn the flick caused is handed back to undo), `HoldOrToggle` (accessibility sprint/block), `IntentMath` (camera-relative stick), `IntentSender` (one send per tick, taps latched between ticks), `PredictionMotor` (walk/sprint/dodge/jump from the sim's `MoveTuning`), `OrbitRig` (profiles explore 5 m, combat 4 m, indoor 3 m, boss 7 m, FOV 60, body left of centre, pull in at once, ease out, lift over the head rather than into the body), `FrameStats`, `QualityProfile` Low/Medium/High (720/900/1080p, shadows 0/1/2 cascades, draw 100/160/160 m), `QualityChooser`, `ThermalGovernor` (40 ms for 10 s steps down once, never up), `SafeArea`, `Reconciler`.
- Sim: the move budget now refills every tick for every living player, so a late packet may cover two ticks. `LocalSettings` gains the accessibility and control options from design §33 and architecture §39 (text and UI scale, subtitles, hold/toggle sprint and block, flick, sensitivity, invert, shake, flash, tell window clamp 1–1.25, control offset, overlay), schema still 1 with defaults.
- Tests run: `dotnet test sim/Veyrmarch.sln` → `Veyr.Tests.Sim` 94 passed, `Veyr.Tests.Core` 35 passed. `Veyr.Tests.UnityCheck` (all three test folders, NUnit 3.5) → 0 errors.
- Notable test: `PredictionAgreesWithAuthorityTests` runs the client motor at 24, 30, and 60 fps for 12 s with sprinting, dodging, and jumping, sends claims through the host, and asserts the sim refused none. A 14 m/s motor is refused and snapped back.
- Assembly note: `Veyr.Client.Core` is an addition to the architecture's assembly list. It is the engine-free half of `Veyr.Client`, split out so it can be tested without the editor. `Veyr.Server` is engine-free for now; the dedicated Unity process adds its adapter in Phase 13.
- Next legal task: Unity project files, `Veyr.Client` and `Veyr.App` adapters, and the editor scene builder.

## 2026-10-06 — T002/T003/T008–T012/T014 Unity runtime adapters (not yet opened in Unity)

- Task: the Unity half of Phase 1–2: assemblies `Veyr.Client` and `Veyr.App`, package manifest, input map, and thin MonoBehaviours around the tested core.
- What changed:
  - `Packages/manifest.json` declares URP 17.3.0, Input System 1.14.0, Test Framework 1.6.0, uGUI 2.0.0 and the modules used. The local `com.veyrmarch.*` folders are embedded packages and are no longer listed as `file:` dependencies (Unity loads embedded packages from `Packages/` on its own). `testables` lists the three tested packages. URP, Test Framework, and uGUI are editor-bundled packages; if 6000.3 bundles a different patch, Package Manager uses its own.
  - `Veyr.Client` (`Assets/_Project/Code/Client`): `TouchControls`/`TouchZone`/`TouchButton` (uGUI pointer events into `VirtualStick` and `LookDrag`), `PlayerInputReader` (touch plus the action map; hold-light becomes heavy at 0.35 s; scripted-input hook for tests and soaks), `LocalPlayerController` (CharacterController driven by `PredictionMotor`, one claim per tick, snap on refusal, smooth small drift), `OrbitCameraRig` (sphere cast that ignores the player's colliders, profile blending, body fade), `QualityService` (runtime copy of the tier's URP asset, render scale to 720/900/1080p, 30 fps cap, draw distance per layer with a `Landmark` layer to the horizon, thermal step-down), `FrameOverlay` (frame, median, p95, run median, CPU/GPU from FrameTimingManager, memory, tier, tick), `DeviceLog` (CSV per second plus a whole-run summary on pause and quit, in persistentDataPath/device_logs), `SafeAreaFitter`, `VitalsHud`, `LocalisedLabel`, `SettingsService`, `SessionEvents`.
  - `Veyr.App` (`Assets/_Project/Code/App`): `GameBootstrap` (Boot composition root), `SessionDriver` (persistent, advances the embedded host after the player has sent, pauses on suspend), `SceneRoot` (explicit references per scene; a scene played without Boot reuses or creates a dev session).
  - Input map: `Sprint` action added (design §33 hold-or-toggle), gamepad bindings for Block, Ability, LockOn, QuickItem, Sprint; a Keyboard&Mouse scheme for editor play.
  - `Veyr.Client.Core` gains `FrameHistogram` (whole-session median without storing frames), `UiText` (interface strings by key), `QualityProfile.HorizonDistance`. `Veyr.Sim` gains `Scatter` (seeded jittered grid) and `WorldGrid` (64 m chunks, 128 m tiles). `Veyr.Net` gains `IHostDiagnostics`.
- Compile check without Unity: `tools/unity-api-stubs` declares the slice of the Unity API these files use, written to match Unity's signatures. `sim/UnityCheck.Client` and `sim/UnityCheck.App` compile the real sources against them under C# 9 / .NET Standard 2.1, with references copied from each asmdef, so `Veyr.Client` cannot reach `Veyr.Server`. A deliberate typo was caught; the real sources build with 0 errors and 0 warnings. This is a type check against a hand-written API, not a Unity compile.
- Tests run: `dotnet test sim/Veyrmarch.sln` → 98 + 36 passed. `dotnet build sim/Veyrmarch.sln` → 0 errors, 0 warnings.
- Not verified: anything at runtime in Unity. Behaviour of CharacterController, uGUI raycasts, URP asset switching, FrameTimingManager on a phone. ENV-1 stays open.

## 2026-10-06 — T005/T013 editor setup and scene generator, play-mode smoke tests

- Task: T002 (project settings), T005 (Boot scene in the build list), T013 (Dev_Move scene), the play-mode half of T007/T010/T011. Scenes are generated by editor code instead of hand-written YAML, because a `.unity` file nobody opened would be a fake.
- What changed (`Assets/_Project/Code/Editor`, assembly `Veyr.Editor`):
  - `VeyrSetup`: menu Veyrmarch > Setup (run all, or steps 1–3) and Veyrmarch > Validate Project. Batch entries `Veyr.EditorTools.VeyrSetup.BatchSetup` and `BatchBuildAndroid` with exit codes.
  - `ProjectSetup`: company and product, bundle id `com.veyrmarch.slice`, landscape only, linear colour, IL2CPP and ARM64 on Android, Vulkan then GLES3, iOS 15, frame timing stats on, Active Input Handling = Both, layer 8 = `Landmark`. Idempotent.
  - `RenderingSetup`: one Universal renderer and three URP assets (Low: no shadows, no MSAA; Medium: one cascade 35 m; High: two cascades 50 m, MSAA 2x, soft shadows), the `VeyrQualityAssets` set, Medium as the default pipeline. URP fields without public setters are set through their serialized names with a warning if one is missing.
  - `SceneBuilder` + `HudBuilder` + `MeshKit` + `Palette`: Boot.unity (bootstrap, ink background) and Dev_Move.unity. Dev_Move is the grey forest blockout for the first phone test: six 128 m ground tiles, the Hearthfen pad and spawn, a road north, about a thousand seeded trees (seed 7, 7.5 m spacing, clearing at the pad) combined into one trunk mesh and one canopy mesh per 64 m chunk, three giant trees, a giant root arch over the road and a climbable root ramp, Cookie's castle hill with one nursery-red tower and a frost peak on the Landmark layer, a camera course (L wall, 1.6 m corridor, 2.6 m low arch, 20° and 35° ramps, 0.3 m stairs, 1 m ledge, pillar), and edge walls. Honey sun, trilight ambient, exponential fog in the art-bible palette. The HUD: stick zone left, look zone right, combat cluster bottom-right, Use bottom-centre, vitals and overlay top-left, all inside the safe area. PF_Player, PF_CameraRig, PF_Hud saved as prefabs.
  - `ProjectValidator`: Unity 6 version, scenes and build order, input actions and schemes, tier assets and default pipeline, Landmark layer, input handling, IL2CPP, ARM64, landscape, frame timing stats, no `Assets/Resources`.
- `Assets/Tests/PlayMode` (`Veyr.Tests.Play`): Boot loads and binds Dev_Move with one player and one session and about 20 ticks per real second; a scripted stick walks over 4 m with no server snaps and the sim body within 0.6 m; the camera stays out of the capsule while orbiting against a wall; reloading Dev_Move keeps one session.
- Found by review before commit: the icosphere winding faced inward, and the stair treads rose 0.6 m (over the 0.4 m step offset). Both fixed. Boot had no AudioListener.
- Compile check: `sim/UnityCheck.Editor` and `sim/UnityCheck.Play` build the sources against the API declarations and NUnit 3.5 with 0 errors and 0 warnings.
- Not verified: none of this has run. The generator, the scenes it makes, and the play-mode tests need the Unity 6 editor (ENV-1).

## 2026-10-06 — Split Dev_Move and Forest_Blockout; review fixes

- Task: T013 and the Phase 3 device note need an empty-scene frame number ("median ≤ 33 ms on the mid device in an empty scene"), and the bibles say the forest is the performance test. One scene could not serve both.
- What changed: the generator now writes `Dev_Move` (ground, pad, road, camera course, horizon landmarks) and `Forest_Blockout` (the same plus the seeded forest, giant trees, root arch and ramp). `Forest_Blockout` is the name already listed in `SliceBuild.PlayerScenes`. Build list: Boot, Dev_Move, Forest_Blockout. A developer "Next test" button (top-right) ends the session and loads the other scene, so one phone build measures both.
- Review fixes before any run: gamepad look had the pitch sign opposite to touch and mouse. Generated meshes for both scenes shared one folder and were deleted and recreated per build, which would have broken the first scene's mesh references; each scene now has its own folder under `Assets/_Project/Generated/`.
- Tests run: `dotnet build sim/Veyrmarch.sln` → 0 errors, 0 warnings. `dotnet test` → 98 + 36 passed.

## 2026-10-06 — Documentation, CI, and the checkpoint 1 stop

- Task: T001 audit refresh, T004 (ignore and LFS already present), documentation gate J, and the stop at checkpoint 1.
- What changed: `PROJECT_AUDIT.md` rewritten from verified state. `ARCHITECTURE.md` added (assembly map, dependency rules, departures from §3.1). `README.md` now points at Unity as the product and the browser build as a reference. `KNOWN_ISSUES.md`, `TECHNICAL_DEBT.md` (TD-002 removed: the client adapters landed in 5690b65 and 861edbc; TD-008 to TD-013 added), `CHANGELOG.md`, `Assets/_Project/INTEGRATION.md`, and `Docs/assets/SLICE_PREFAB_SPEC.md` updated. `Docs/device/PHASE3.md` is the human's script for first open, setup, the phone build, the 10-minute walk, and the report table.
- CI: `.github/workflows/ci.yml` runs the .NET build (shared libraries under Unity's limits, Unity assemblies against the API declarations), all edit-mode tests, the content audit, the loop harness, and the web build. The same commands were run locally in Release: 0 errors, 0 warnings, 98 + 36 tests passed, audit clean, loop exit 0.
- Performance numbers: none. No device.
- Next legal task: T015/T016 on a mid Android phone by a human (checkpoint 1). The agent stops here. Phase 4+ Unity work waits for the checkpoint report or a written waiver from Charlie.

## 2026-10-06 — Web build becomes the playable milestone

- Task: Charlie changed tonight's priority: a playable VEYRMARCH on Vercel, opened on an iPhone. Unity work is paused at checkpoint 1, not removed.
- What changed: `web/` rebuilt from a box prototype into a procedural Three.js game with a React interface. Terrain, Hearthfen, the Giant Forest, Cookie's hill and castle interior, the Broken Kingsbridge, the Green Gate, and a Kingdom vista. Skinned procedural characters with code-driven poses. Villagers on routes. Combat with soft lock, hit-stop, parry, roll i-frames, stamina, Ember. Seven enemy types with ground telegraphs. Cookie in three phases with an intro, back-stitch, fire weakness, a death sequence and the three uniques. Touch stick, drag-to-look, thumb buttons, safe areas, no page zoom or scroll. Three save slots, character creator, bag and crafting by station (hand, workbench, forge), barter, day and night, synthesised audio. Automatic graphics step-down below ~24 fps.
- Files: `web/src/game/**`, `web/src/ui/**`, `web/src/App.tsx`, `web/src/styles.css`, `web/index.html`, `web/public/**`, `README.md`.
- Tests run: `npm test` in `web/` (9 rules tests, all pass), `npm run build`. Scripted browser playthroughs in headless Chromium with software WebGL at 844×390 with touch: talk to Tanic, gather, craft the knife, learn Ember, kill a wolf, enter the castle, solve the weight door, kill the rocking horse, open the nursery, defeat Cookie through all three phases, receive Blade, Pickaxe and Core plus `seal_cookie`, leave, open the Green Gate, reach Castellan Voss and the ending. Touch stick, button taps, bag, pause, death and wake, save then reload and Continue.
- Results: the full loop completes. Bugs found and fixed on the way: Cookie launched out of the arena when back-stitched mid-slam; a zero-length boss state divided by zero; several meshes rendered black for lack of a colour attribute; bandages did not stack; a gather and dodge race in the test exposed only harness timing.
- Performance numbers: draw calls per frame from `renderer.info`, measured in the browser: 74 to 195 depending on view (928 before batching). About 0.8 million triangles in the densest forest view. No phone frame time yet: the agent has no iPhone, and software WebGL frame times mean nothing.
- Decisions recorded:
  - Cookie has 280 health in the browser (the sim has 180). Phone players have no lock-on and the fight should last long enough to see all three phases.
  - Copper sword, copper pick and a new iron sword are forged at Mara's forge, not the bench.
  - Cookie takes half damage while perched on the music box, except from fire. The slam's dizzy landing is the punish window.
- Deployment: production deployment `dpl_DqGs6MED73e7C9VFri2DydCfN31B` built READY from this branch and is aliased to `veyrmarch.vercel.app`. The agent could not load the URL: the container's network policy blocks `*.vercel.app` and the Vercel connector's page fetch was refused for the team scope.
- Next: Charlie plays it on an iPhone (checkpoint). Then tune feel and frame rate from that report.

## 2026-11-29 — Transformation audit and plan (docs only)

- Task: AAA-ambition audit, master plan, Devin mandate, asset pipeline, reuse research, backlog.
- What changed: documents only. No game source, configuration, environment, database or deployment was changed.
- Files: `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md`, `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md`, `Docs/programme/TRANSFORMATION_BACKLOG.md`, `Docs/programme/REUSABLE_CODE_RESEARCH.md`, `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md`.
- Verified: production deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` serves `devin/veyrmarch-overhaul` @ `eb6ca56`; `main` (`fac5197`) is an ancestor of it (98 commits behind).
- Tests run: `npm test` in `web/` — 80 pass, 0 fail. `npm run build` passes; game chunk 1,207.7 kB (352.8 kB gzip).
- Not run: .NET tests (no SDK in the environment), Unity, real devices, gamepad, audio. The game was opened in headless Chrome with software WebGL only, which proves flow, not frame rate or feel.
- Open owner decisions: D1–D7 in the plan §11.

## 2026-11-29 — Second audit: multiplayer, co-op difficulty, plan corrections (docs only)

- What changed: documents only. New `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` and `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md`; the plan, mandate, backlog and pipeline doc revised (multiplayer workstream from Phase 0, release gate, decisions D8–D14, risks, frame-time and PR #1 corrections).
- Evidence: code reading of `eb6ca56` (`web/src/net/*`, `play/remote.ts`, `Game.ts` net paths, `server/schema.sql`, `seed.sql`, `rpc.test.mjs`). The 26 server tests pass on PGlite as part of `npm test`.
- Not run: no multi-client session (local or Supabase); no access to the live database; PR #1 check results not readable.

## 2026-11-29 — Third audit: gameplay, campaign, combat, progression, endgame (docs only)

- Verified: production still `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`; no new commits on any branch.
- New: `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md`, `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`, `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md`, `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md`.
- Revised: the plan (§6B, §10 order, §11B decisions re-audited), backlog (Workstream G, game-complete gate), mandate (§5B), multiplayer design (trust model §2.0, server-written topic, bounded HP, stricter boss eligibility, campaign co-op §11), multiplayer test spec (SEC-15..18), asset pipeline (§11).
- Key findings from code: the Grave King is Finlay's duel recoloured (`graveking.ts`); the ending shows Finlay's text after the Grave King; level gates are hard server checks; Soulbreaker opens one solo-only wall; Iron Pick sold in Harrenvale; duplicate NPC names.
- Not run: no campaign playthrough; pacing and economy figures are computed from data.

## 2026-11-29 — V4: graphics, gameplay and player-experience specification (docs only)

- **Verified:** production is still `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.
- **New documents:**
  - `Docs/programme/DEVIN_V4_HANDOVER.md`
  - `Docs/perf/BENCH_BASELINE_2026-11-29.md`
  - `Docs/perf/bench-reference-2026-11-29.mjs` (session script, not wired in)
- **Revised documents:**
  - **Graphics spec:** `ASSET_AND_GRAPHICS_PIPELINE.md` rewritten.
  - **Plan:** §10.0 stages, §11 single decision register (all unapproved), §2.2/§8.3 measured counts, §13.
  - **Backlog:** Parts A–E, with 18-field cards, the stage map, the gate and ID history.
  - **Mandate:** §6 stage order.
  - **Gameplay design:** §13.
  - **Quest map:** §5.1 simulation, §10 data contract.
  - **MP design:** §4.3 correction, §12 authority matrix.
  - **MP test spec:** header.
  - **E2E spec:** §6–§12.
  - **Gameplay audit:** §10 re-verification.
- **Run (headless Chrome with SwiftShader):** renderer counts for six named views at Low 1280×720, Low 844×390 and Medium 1280×720. These are counts only; frame times from these runs are not evidence.
- **Not run or not completed:**
  - The High run and the 390×844 and 1920×1080 runs (SwiftShader too slow; the High run was stopped with no results).
  - No real device, no multiplayer session and no gameplay test.
  - `npm test` was not re-run, because no source changed since the first audit.
- **Campaign figures:** computed by a simulation over the shipped data files.
- **New findings:**
  - No zone resources are ever released (PERF-03).
  - Medium uses 108 shader programs against 36 at Low.
  - `Game.ts` makes 32 `Math.random` calls (T-00).
  - V3 material counts were mentions, not constructions.

## 2026-11-29 — V5: complete planning package (documentation only)

- **Inspected.**
  - The supplied archive. The loose files are older drafts; the nested V4 zip equals commit `8444c3b`; the bundle needs the base history.
  - The repository: `eb6ca56` on `devin/veyrmarch-overhaul`, `main` `fac5197`, PR #1 open and unchanged.
  - Vercel production: `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.
- **Run in this session.**
  - `tsc --noEmit`: clean.
  - `npm test`: 80 of 80 pass.
  - `npm run build`: OK.
  - The campaign simulator (`Docs/design/sim/`): reproducible.
  - The backlog generator checks: 239 active tasks, no errors.
- **Not run.** No device, no Medium/High benchmark, no live multiplayer, no live database query.
- **New documents.**
  - `Docs/perf/README.md` (benchmark package)
  - `Docs/design/sim/` (simulator and results)
  - `Docs/programme/backlog-src/` (backlog data and checks)
  - `DEVIN_V5_HANDOVER.md`
  - `V5_PACKAGE_CONSISTENCY_REPORT.md`
- **Rewritten.** The plan (V5) and the backlog (generated). V4 copies were moved to `Docs/programme/history/`.
- **Revised.**
  - Graphics spec: per-pass budgets, materials, Low tier, NPCs, environments, assets, KayKit migration.
  - Gameplay design: §13 V5, with movement, the controls map, combat validation and bosses; §9A story approval.
  - Quest map: §5.1 re-simulated.
  - MP design: §13 trust table, release plan and Chapter II checklist.
  - E2E spec, audit §11, mandate.
- **Corrections found.**
  - Roll costs 20 stamina, not 9.
  - `SPEEDS.cap` is unused.
  - V4's "263 XP short" omitted `q_oath`. The real figures are +37 / −760 / −1,438 by profile.
  - EC-07 changes no gate, and is withdrawn.
  - Boss fight-start levels are L3 / L8 / L11 / L16.
  - Medium benchmark counts are unreliable.
  - Foliage is already chunk-batched.
  - Numeric shader cache keys multiply programs.
  - Normal-foe XP goes to the last hitter only in co-op.
  - The Grave King naming pay-off is approved in the bible.

## 2026-11-29 — Stage 0 implementation so far, and the V5 hand-over

- **Done on `feature/P0-07-ci-and-playwright` (PR #2, not merged, not deployed).**
  - CI on `devin/**` and `feature/**`, with the asset check, the decision check and a browser smoke test.
  - A local Playwright harness (`web/scripts/lib/harness.mjs`), `bench.mjs`, `smoke.mjs`.
  - Asset register and third-party notices; fonts served from the origin.
  - Seeded `rng()` with `?seed=N` and a combat log hook.
  - Performance overlay in Settings > Developer and `__veyr.perfLog`.
  - 38 save checkpoints captured from this build and a test that loads and continues each one.
  - `DECISIONS.md` with D1–D21 open.
- **V5.** The V5 `Docs/` tree replaced the V4 one. The backlog gained a verified status table (§A.5). The mapping of earlier work is in `Docs/programme/V5_RECONCILIATION.md`.
- **Tested.** `tsc`, `npm test`, `npm run build`; `tour`, `boss`, `play`, `lock`, `smoke` under SwiftShader.
- **Not tested / not passing.** `qa.mjs` and `bossfight.mjs` ran out of time under SwiftShader. No real device. No multiplayer session. Bench figures are HEADLESS counts only.
- **Production.** Unchanged: `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.

### 2026-11-29, later: Stage 0 gaps closed

- **Done on PR #2.** CP-02, CP-06, CP-08, EC-00, P0-04, P0-05, P0-06; one solo save written by the game's own "Save to file" (E2E-02, partial); release checklist and pull request template (Q-01, awaiting first use); P0-03a evidence posted on PR #1 (CI run, rollback `dpl_Gid31SjZcZ6ZRnfgBn3qfVfcSGtk` @ `e8bc3ff`; no smoke output for that head).
- **Harnesses.** `qa.mjs` (2 min) and `bossfight.mjs` (5 min, Bo'e killed through three phases) both finish with no errors at `--quality low --w 960 --h 540` under SwiftShader. The earlier time-outs were at the default High tier.
- **T-00 still open.** Two `qa.mjs --seed 1` runs gave the same rolls in a different order; which swing lands depends on real frame time. Needs the fixed step from BENCH-01.
- **Server change awaiting approval.** CP-08 edits `vm_quest` in `schema.sql`; the live realm is untouched.
- **Production.** Unchanged: `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.

### 2026-11-29, 16:09 GMT: Stage 0 released to production

- **Merged.** PR #2 and PR #7 into `devin/veyrmarch-overhaul`, then PR #1 into `main` at `10afe53`. Owner instruction: "yes take everything to main and once everything is ready get live on vercel".
- **Production.** `dpl_GcH9p1gpivcae7WgoSdxxBrLroyz` on project `veyrmarch`, built from `main` @ `10afe53`, READY, aliased to `veyrmarch.vercel.app`. Bundle `assets/index-BbI4VSBP.js` (was `assets/index-Cfzyp6nz.js`). Created with `create_deployment`; merging to `main` does not deploy this project by itself.
- **Rollback target.** `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.
- **Tested on production.** `node scripts/smoke.mjs --url https://veyrmarch.vercel.app/`: 12 of 12, run twice (release session and lead session). A solo save made on a local build of `eb6ca56` loaded in the new build with position, bag and opened cache intact.
- **Not tested.** No realm character on production. No real device. "Public matchmaking is off" rests on the client having no matchmaking code, not on a live test.
- **Database not applied.** The live realm still has the old `vm_quest` and quest levels, so online players below level 10 / 14 are still refused The Black Keep / The Grave King. The owner must run `web/server/schema.sql` then `web/server/seed.sql` in the live project.
- **Not in the release.** PR #5 (multiplayer driver) and PR #6 (per-pass benchmark), both drafts.
- **Release checklist.** Filled in as a comment on PR #1.

### 2026-11-29, evening: V6 graphics audit and overhaul plan (Claude; documentation only)

- **Why.** The owner judges the game's look as Roblox-like and asked for an AAA graphics audit and plan (references RDR2 / GTA VI, adapted to dark medieval fantasy).
- **Found.** No visual change since V5 (post-V5 work was Stage 0 tooling). Causes ranked: two chibi character systems (KayKit GLBs and code-built rigs), box buildings, canvas textures, vertex-colour terrain, Lambert without IBL, a lifted-shadow grade, a high centred camera. Low is over the V5 budget in 14 of 17 views; programs and textures grow across zone loads (Low 36 → 57 programs, 292 → 1,114 textures; Medium 108 → 119 programs). Key and zone art provenance is unrecorded.
- **Delivered.** `Docs/graphics/` A–J, evidence screenshots, a generated 43-task backlog (18 fields, Phases A–F) with a validator, decisions D22–D27 (open).
- **Recommendation.** Stay on three.js; spike WebGPU before deciding; start engine-portable asset production now; first spend only after the free Hearthfen vertical slice passes VQ #1.
- **Not done.** No code change, deploy, purchase or production change. No real-device measurement; High not captured (SwiftShader). Commission prices are estimates.
- **Production.** Unchanged: `dpl_GcH9p1gpivcae7WgoSdxxBrLroyz` @ `10afe53`.

## 2026-11-29 — AUD Recorded music (mandate Part 3)

- Task: AUD, the two owner-supplied ElevenLabs pieces.
- What changed: a manifest-driven recorded soundtrack beside the synthesised one. Veyrmarch Chronicle on the title and in the world rotation; The Forgotten Kingdom as exploration music. Gesture-gated, streamed, one piece at a time, 2 s crossfades, no restart on zone change, menus, death or return to title; dungeons, bosses and the ending keep their synthesised themes. Music has its own on/off switch. Neither piece is hard-looped (see `Docs/audio/AUDIO_MANIFEST.md`).
- Files: `web/src/audio/**`, `web/public/audio/music/**`, `Docs/audio/**`, `web/scripts/music.mjs`, `web/src/game/engine/audio.ts`, marked `AUD` blocks in `web/src/game/Game.ts` and `web/src/App.tsx`, `web/package.json`, `.github/workflows/ci.yml`, `Docs/art/ASSET_REGISTER.csv`.
- Tests run: `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run check:assets`, `node scripts/music.mjs` (HEADLESS Chromium, software-rendered).
- Rights: `main` gained the asset gate while this was in progress. The four delivery files are registered `confirmed` on `Docs/audio/RIGHTS_ELEVENLABS.md` (owner's ElevenLabs Starter receipt, the owner's statement of when the tracks were generated, and the clauses of ElevenLabs' Music Terms). The Opus files are in Ogg (`.opus`) because the gate's `audio` class does not list `.webm`.
- Not done: nobody has listened to it. Levels, crossfade feel, the choice of piece per scene, iOS Safari and every real device are unverified. The pieces were measured (loudness, silence, envelope, spectrum), not heard.

### 2026-12-06: GX-B02 (KTX2 pipeline, flag off) released to production

- **Production.** `dpl_Eb8hmWTynvScxVu4PCXhBtiJtarv` on project `veyrmarch`, built from `main` @ `af10113` (PR #30), READY, aliased to `veyrmarch.vercel.app`. Bundle `assets/index-vp9n5zth.js` (was `assets/index-DYfqEUCz.js`). Created with `create_deployment`; the merge alone had not changed the alias.
- **Rollback target.** `dpl_GXLF8ZjMsef9rbDsjz2rnqGtU2Gb` @ `da82d1f` (PR #33).
- **Served.** `/basis/basis_transcoder.js`, `/basis/basis_transcoder.wasm` and the `/textures/*.ktx2` files return 200 from `veyrmarch.vercel.app`.
- **Tested on production.** `node scripts/smoke.mjs --url https://veyrmarch.vercel.app/`: 12 of 12. `node scripts/measure-ktx2.mjs --url https://veyrmarch.vercel.app/ --runs 1` (HEADLESS, software-rendered; not device performance): flag off 44.62 MB in 35 scene textures, no KTX2 requests; flag on 19.29 MB, 6 KTX2 loads, 0 failures; transcoder blocked, all 6 fall back to the embedded images.
- **Not tested.** No save from the previous build was loaded in this one (this release changes no save code). No realm character, no real device, no visual review of the KTX2 atlases. GX-B02 stays `partial`.

### 2026-12-06: BENCH-01/BENCH-02/P0-08 (PR #6) and GX-A03 (PR #42) released to production

- **Production.** `dpl_8rm7ZsxJaEWGJ76qqCggzcHd7nm7` on project `veyrmarch`, built from `main` @ `9db72cf` (PR #42, on top of PR #6 @ `18b04cc`), READY, aliased to `veyrmarch.vercel.app`. Created with `create_deployment`; the merges alone had not changed the alias.
- **Rollback target.** `dpl_4RA6jCuduzaFQTVMjMGiixKxnr8F` @ `8b1e114` (PR #35).
- **What ships.** Per-pass calls/triangles in the benchmark and Settings > Developer overlay; `?bench=1`, `?freeze=1`, `?fixed=1` test modes; mesh category/owner tags. GX-A03: one skeleton per character, actor/zone/collider/foliage disposal, model-template release, numberless shader keys; idle zone unloading only with `localStorage["veyrmarch.ff.zoneUnload"] = "1"` (off by default, solo only, `over` and `castle` never unload).
- **Tested on production.** `node scripts/smoke.mjs --url https://veyrmarch.vercel.app/`: 12 of 12 (HEADLESS, software-rendered).
- **CI.** `browser reference client` fails its desktop location-notice check on `main` @ `18b04cc` and on PR #42 @ `0201d90` (desktop stage 6m20-6m30 vs 2m11 on the last green run @ `8b1e114`). It passed 6 of 6 local runs at `18b04cc` and `f2325bb`. Cause not confirmed. `main` later added a kingdom warm-up visit before the timed entry (`3d38e22`, `f25de09`, merged with PR #38).
- **Not done (accepted by the owner).** Low programs 34 against a budget of 28 (GX-A06); visual equivalence after unload not proven (thresholded pixel diffs only); 20-minute phone soak not run; with the flag on, an untouched abandoned boss resets when its zone reloads and `grave_king.fight` increments. BENCH-01, BENCH-02, P0-08, GX-A02 and GX-A03 stay `partial`.

## 2026-12-06 — GP-quests: party missions shared by the realm

- Task: GP-quests (PR #38)
- What changed: Five side quests (the Castellan's Oath, Wolves at Dusk, the Missing Patrol, Feral Hounds, the Bell Witches) are shared by the realm. Taking one gives it to every eligible party member; kills in the same land advance the same step for all; each character is paid once, under a lock; late joiners and reconnects get the party's quests at the party's step (`vm_quest_sync`). The main road and hand-over quests stay personal. `web/scripts/zone-notice.mjs` now warms the kingdom before timing the location notice (first entry stalls desktop frames ~10 s on SwiftShader).
- Files: `web/server/schema.sql`, `web/server/migrations/GP-shared_quests.sql`, `web/server/migrations/GP-heal_cap.sql`, `web/server/migrations/MP-03_runner_lease.sql`, `web/server/rpc.test.mjs`, `web/server/seed.sql`, `web/src/game/Game.ts`, `web/src/net/api.ts`, `web/src/game/data/quests.ts`, `web/src/game/systems/quests.ts`, `web/src/game/systems/quests.test.ts`, `web/src/App.tsx`, `web/scripts/zone-notice.mjs`
- Tests run: `npx tsc --noEmit`, `npm test`, `node --experimental-strip-types --test server/rpc.test.mjs`, full CI (at f25de09 before this main sync).
- Results: TypeScript clean; npm test 228/228; rpc.test.mjs 62/62, including migration API-list consistency; full CI at f25de09 passed 6/6 checks. Post-sync CI was not watched per scope.
- Owner SQL: `web/server/migrations/GP-shared_quests.sql`, after `GP-heal_cap.sql`; until it is run, quests behave as today.
- Not done: `vm_loot` checks proximity but not that the caller made the kill (MP-07).

## 2026-12-06 — MP-05: realm-issued peer sessions

- Where available, realm-issued presence IDs replace client-chosen IDs. Stage A receivers drop bundles unless the sender has matching presence and a current realm session. Realms without session support keep the legacy path.
- `web/server/migrations/MP-05_peer_sessions.sql` is additive, repeatable, and has not been applied to the live realm. Session IDs are public labels, not authenticated broadcast senders.

## 2026-12-06 — GP-base-stations: crafting at home

- Added a Workbench, Forge, Anvil, Alchemy Table and Tanning Rack with gathered-material build and upgrade costs. New optional solo recipes require the matching station and tier and can draw from plot chests. Existing town recipes, main-quest requirements and backup framing are unchanged.
- Base stations are single-player only; online recipes explain the lock. No realm changes. Realm ownership, proximity and atomic chest crafting are tracked in [#57](https://github.com/charliebrock2004/veymarch/issues/57).

## 2026-12-06 — GP-building: Hearthfen homestead

- Added a fenced Single Player plot south-east of Hearthfen: snap-grid building, partial salvage, chest storage, bedroll respawn, campfire and crafting bench. Plot and inventory changes are saved together per character. The existing village, shared realm and quest rules retain their own systems.

## 2026-12-06 — P0-13: The game loads faster

- Task: P0-13
- What changed: Moved the Castle dungeon (`world/dungeon.ts`), Cookie boss (`play/boss.ts`), synthesised music engine (`engine/music.ts`), and `KTX2Loader` behind dynamic `import()`, and split `three` into a dedicated Vite manual chunk (`three-*.js`). Added adjacent-zone/boss preloading in `Game.ts` (`preloadAdjacent()` on zone entry) so zones load before the player reaches them without stalling play. Updated `vite.config.ts` to inject all built JS/CSS/font chunks into `dist/sw.js` `PRECACHE` for background offline caching after title interactive, and added `{ ignoreVary: true }` in `sw.js` so precached assets serve cleanly offline after a single visit. Added `npm run check:bundle` (`web/scripts/check-bundle.mjs`) to enforce `Game-*.js < 900 kB` minified and verify the SW precache manifest in CI.
- Files: `web/vite.config.ts`, `web/public/sw.js`, `web/src/game/Game.ts`, `web/src/game/engine/audio.ts`, `web/src/game/engine/ktx2.ts`, `web/scripts/check-bundle.mjs`, `web/package.json`, `.github/workflows/ci.yml`
- Build sizes (`npm run build`):
  - Before (`main`): entry `index-*.js` 355.44 kB (108.11 kB gzip); `Game-*.js` 1,306.02 kB (392.68 kB gzip).
  - After: entry `index-*.js` 355.52 kB (108.11 kB gzip); `Game-*.js` 435.48 kB (159.58 kB gzip, −66.7% minified); `three-*.js` 769.59 kB (197.02 kB gzip); lazy chunks `music-*.js` 14.75 kB (4.71 kB gzip), `boss-*.js` 24.11 kB (7.29 kB gzip), `dungeon-*.js` 8.00 kB (3.37 kB gzip), `three-ktx2-*.js` 54.21 kB (22.52 kB gzip).
- First-load JS before title interactive (HEADLESS Chromium, SwiftShader — not device performance):
  - Before (`main`): 508,113 B transferred (`index` 108,545 B + `Game` 393,341 B + `codex` 6,227 B).
  - After: 472,402 B transferred (`index` 108,557 B + `Game` 160,069 B + `three` 197,549 B + `codex` 6,227 B; −35,711 B / −7.0%).
- Tests run: `npx tsc --noEmit`, `npm test` (228/228), `npm run build`, `npm run check:assets` (49/49, 0 failures), `npm run check:bundle`, `smoke.mjs` (12/12), `endings.mjs` (4/4), `music.mjs` (31/31), `music-fight.mjs` (12/12), plus a 1-visit offline reload + offline `loadZone("castle")` / `loadZone("kingdom")` check (HEADLESS).
- Not done: real-device first-load timing (all timings above are HEADLESS SwiftShader).

## 2026-12-06 — P0-11: saved zone restoration

- World entry now loads the saved zone before using its coordinates. File import, Single Player Continue and online entry share this path; only an unknown or locked zone falls back to Hearthfen. No save format changed.
- Browser smoke now imports all three solo fixtures through Save/Load and checks exact zone and coordinates, bag and recorded progression.
## 2026-12-06 — CB-00: combat contract

- Task: CB-00 (branch `feature/CB-00-combat-contract`)
- What changed: `web/src/game/engine/anim/markers.ts` answers `hitWindow`, `trail`, `sfxAt`, `steps`, `speed` per clip, from an N-02 `clips.json` (via `setClips`/`loadClips`, converted to action time with the `poseAdventurer` scrub) or else today's fixed fractions. `web/src/game/systems/combat/types.ts` holds `AttackDef`/`Moveset` (gameplay design §13.3) and `HitEvent` with a shape check. `Game.ts` takes the hit time of light 1-3, heavy, cast and both gathers from `hitWindow` (same numbers). Additive: T-02 is not done, so combat stays in `Game.ts`.
- Tests run: `npx tsc --noEmit`, `npm test` (235/235, 7 new), `npm run build`, `npm run check:assets`, `node scripts/smoke.mjs` (12/12), `qa.mjs --seed 1 --fixed --quality low --w 960 --h 540` on main and on this branch (HEADLESS).
- Results: seeded combat logs byte-identical before and after (6 blows, `4 4 6 5 9 6`).
- Not done: trail, sounds and footsteps not switched to the accessor; the `hitAt` lint rule documented only (no ESLint; after CB-01); bosses (BS-00) not on the interface.
## 2026-12-06 — MP-06: bounded shared-realm HP saves

- Heartbeats accept damage and cap healing at server-timed passive regen plus consumed healing items, up to max HP. Overshoots are logged; old RPC signatures are unchanged.
- SEC-10 and migration coverage live in `web/server/rpc.test.mjs`. The additive `web/server/migrations/MP-06_hp_bounds.sql` leaves existing HP in place and was not applied to production.
## 2026-12-06 — U-02 Living title screen

- Kept the registered key art and added a separate drifting haze and canvas embers. The main menu pauses its backdrop when hidden or left and stays static under reduced motion. Portrait keeps menu actions within reach; saves, quests and realm messages are unchanged.
- Verified: TypeScript, 228 tests, production build, asset gate, and 14 smoke assertions. Inspected before/after captures at 1280×720, 390×844 and 844×390; checked menu access and motion lifecycle with `node scripts/title-perf.mjs`.
- Standalone HEADLESS Chromium/SwiftShader, 180 samples each, mean/p95/max in ms: 1280×720 **0.083/0.200/0.800**; 390×844 **0.068/0.100/0.300**; 844×390 **0.104/0.200/0.300**. Measures the backdrop callback only (Three.js draw gated; async raster/compositing excluded), not device frame time. The run concurrent with smoke had one portrait maximum of 4.100 ms (p95 0.100 ms).
- Not verified: physical devices and a connected online realm. No new assets or production changes.
## 2026-12-06 — GP-new-items: mid- and late-game crafting

- Added three weapon upgrades across tiers 5–7, a Grave Iron shield and a healing roast made from a new boar drop. The five recipes use existing stations and all visuals are reused or procedural.
- Regenerated the realm seed. Catalog, realm crafting, and old-save/seed reapply checks passed in `npm test`; EC-00 output was identical before and after. Recipe level gates are tracked separately.
## 2026-12-06 — GP-craft-level: recipes unlock with the character's level

- Task: GP-craft-level (owner request: "only being able to see items in the crafting section depending on what level you are"). No V5 card covers it, so there is no status-ledger row.
- What changed: `RecipeDef.level` (optional, default 1) on 48 of 58 recipes, set from the tier and the `npm run sim` levels of the slowest profile (A): village and flint L1, leather and copper pick L2, copper sword L3, iron L5, steel ingot L6, steel and houndhide and the Fangbreaker L7, greater draught, rot tonic and ember shard L8, Emberforged Sword L9, Black Iron Sword L10, grave iron and Last Rites L14. The craft list shows the unlocked recipes and the next two locked ones greyed with "Unlocks at level N" (`craftList` in `rules.ts`); single player and online refuse an under-level craft, and `vm_craft` refuses it on the realm ("You need to be level N to craft that"). The only main-quest craft (q_bell's Stone Knife) stays L1.
- Files: `web/src/game/data/items.ts`, `web/src/game/rules.ts`, `web/src/game/rules.test.ts`, `web/src/game/Game.ts`, `web/src/App.tsx`, `web/src/styles.css`, `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/seed.sql`, `web/server/migrations/GP-craft_level.sql`, `web/server/rpc.test.mjs`
- Owner SQL: `web/server/migrations/GP-craft_level.sql`, after `GP-heal_cap.sql` and before the new `seed.sql`; until it is run the realm crafts as today.
- Sim: unchanged (the simulator does not read recipes); output identical before and after.
## 2026-12-06 — GP-missions-act1: work around Hearthfen

- Added three optional party jobs: Old Mabry's forest landmarks (L2), Edda's goblin stilt camp (L3), and Captain Bramble's Broken Kingsbridge inspection (L2). Existing quests and saves are unchanged; `npm run seed` mirrors the jobs into the realm.
- EC-00: main-road and Normal profiles unchanged; all three jobs add 210 XP and 46 crowns to Completionist (Act I ends at L7 instead of L6; campaign end stays L22). See `Docs/design/sim/RESULTS_2026-12-06_act1_missions.md`.
- Shared realms advertise availability only after the owner applies `web/server/migrations/GP-missions-act1.sql`; solo includes the missions immediately.
## 2026-12-06 — GP-missions-kingdom: Harrenvale commissions

- Added four level 5–6 side missions: Wenna's *A Fair Toll*, Odo's *The Empty Board*, Holt's *Rivets Before Rain* and Voss's *Lamps on the Road*. Wenna's and Voss's missions are shared; the two deliveries keep their own inventories. No existing quest changed.
- Regenerated the realm seed and covered offers, a legacy checkpoint, and the shared market mission's one-time payout. EC-00's pinned profiles are unchanged; completing all four adds 590 XP and 200 crowns before loot or item costs.
## 2026-12-06 — U-16: Death and respawn screen

- Task: U-16 (branch `feature/U-16-death-screen`)
- What changed: Replaced the minimal death overlay with a painted death and respawn screen styled with U-01 tokens (`/art/panel.webp` + zone banner art, gold double border, crimson-umber wash). Shows "You fell", what felled the player (when known), where they will wake (matching `wake()` exactly via `resolveWakeTarget`), what was kept ("Nothing lost" — gear, crowns, XP and quests stay; no death rules or penalties changed), Much-Buried mark progress, online companion revive notice without obscuring the shared world, and a Wake button working on mouse, touch (>= 44px target), keyboard (`E`, `Enter`, `Space` after 0.45 s), and gamepad (`A` / `Y`) with a double-wake guard and fade-out transition. Hides `.vm-rotate` while dead so portrait phones stay unobstructed. Added `web/scripts/death-screen.mjs` (also wired into CI) and unit tests in `web/src/game/data/death.test.ts`.
- Files: `web/src/game/data/death.ts`, `web/src/game/data/death.test.ts`, `web/src/game/Game.ts`, `web/src/App.tsx`, `web/src/styles.css`, `web/scripts/death-screen.mjs`, `web/package.json`, `.github/workflows/ci.yml`, `Docs/programme/backlog-src/status.py`, `Docs/programme/backlog-src/tasks.json`, `Docs/programme/TRANSFORMATION_BACKLOG.md`, `DEVELOPMENT_LOG.md`
- Tests run: `npx tsc --noEmit`, `npm test` (235/235), `npm run build`, `npm run check:assets` (49/49, 0 failures), `node scripts/death-screen.mjs` (36/36 at 1280×720, 390×844, 844×390, HEADLESS SwiftShader), `node scripts/ui-sheet.mjs` (49/49, HEADLESS SwiftShader).
- Not done: real-device phone and physical gamepad pass; online companion-revive screenshot (verified code path and non-blocking overlay only).
## 2026-12-06 — U-05: region loading screens

- Startup and pending zone travel now show procedural region art, the existing zone lore line and a progress indicator. Cached zones skip the overlay; the existing transition and location notice are unchanged.
- `web/scripts/zone-loading.mjs` checks a held lazy request and immediate removal at readiness, and captures 1280×720, 390×844 and 844×390 in headless Chromium. These are viewport checks, not real-device measurements. No assets, save data or multiplayer messages were added.
## 2026-12-06 — U-11: Painted map with discovery

- Task: U-11
- What changed: A procedural parchment map with fog and inspectable pins. Survey follows the character in solo and online play, skips the cold open, and keeps undiscovered people and shops unnamed. A separate landscape map button preserves the overlapping interaction prompt.
- Files: `web/src/ui/PaintedMap.tsx`, `web/src/ui/mapPaint.ts`, `web/src/App.tsx`, `web/src/styles.css`, `web/src/game/Game.ts`, `web/src/game/data/{chart,codex,discovery}.ts`, fixtures and map tests.
- Tests run: `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run check:assets`, `node scripts/map.mjs` on Vite preview, and `node scripts/map-online.mjs` on a local realm.
- Not done: Physical-device checks and performance budgets; browser screenshots use headless Chromium/SwiftShader.
## 2026-12-06 — GP-missions-ch2: Caldus's Wasteland side missions

- Added The Last Drummer (15), A Way Back (16), and The Unrelieved Watch (17): three party missions from Caldus, using the existing graves, dead river, bone gate and Citadel approach. The offers and progression use the Chapter II road gate; no main steps, existing IDs, save fields, or multiplayer messages changed.
- Regenerated the idempotent realm seed and added quest-data, checkpoint/reseed, and two-player completion tests. EC-00's original profiles are unchanged; taking all three adds 1,550 XP and 290 crowns in the completionist run, which stays level 22. No assets added or realm updated.
## 2026-12-06 — GP-building: Hearthfen homestead

- Added a fenced Single Player plot south-east of Hearthfen: snap-grid building, partial salvage, chest storage, bedroll respawn, campfire and crafting bench. Plot and inventory changes are saved together per character. The existing village, shared realm and quest rules retain their own systems.
## 2026-12-06 — GP-mining: Lanternvein Mine

- Equipped picks crack respawning seams across five zones; deeper ores need stronger picks. Ore and stone land on the breaking blow, and Holt's existing recipe smelts iron and coal into steel. Procedural rocks, rails and props use the existing kit; rock seams are instanced.
- `vm_mine` keeps per-character progress and applies each accepted strike once. `web/server/migrations/GP-mining.sql` is additive and has not been applied to production. Realms without it keep legacy gathering; the new mine remains available in Single Player.
- Checks: mining unit and realm tests, save fixtures and `node scripts/mining.mjs --quality low --w 960 --h 540` (screenshots under `web/scripts/mp/.build/GP-mining/`; HEADLESS SwiftShader, not a device measurement).
## 2026-12-06 — Crafting depth: deep ores, furnace, recipe book

- **New ores:** tin, silver, gold, amethyst, sapphire and ruby, as seams in the Lanternvein Mine. Tin also appears by the Hearthfen quarry and silver on the Kingsroad.
  - The mining migration is regenerated and now also inserts the ore item definitions, so a realm seeded earlier can pay them out.
- **New homestead stations:** a Stone Furnace, a Sawmill and a Jeweller's Bench.
  - The furnace smelts bronze, silver and gold bars. It also makes stone bricks, glass, charcoal, steel and Miner's Pie.
  - The sawmill cuts oak planks.
  - The jeweller sets gems into rings, amulets, a circlet and the Rubyheart Blade.
  - All stations now draw with vertex colours.
- **New gear:** about 40 recipes for single-player-only homestead items:
  - bronze, silver and gilded armour sets;
  - bronze, steel and black iron picks;
  - bronze, silver and gold weapons and shields;
  - gem trinkets, which count towards defence;
  - two potions.
- **New building pieces:** flagstone floor, stone wall, window wall, palisade, barrel (12 slots), strongbox (32 slots), table, chair, torch, lantern post, planter and banner. Each kind is one instanced batch. Walls are now marked by a `wall` flag, and storage pieces declare their slot count.
- **Recipe book:** a recipe or building piece stays hidden until every ingredient has been in the bag or a homestead chest. It then stays listed. The list is kept in the codex as `rc`, an optional field, so old saves load with an empty book. Nothing about crafting rules changed: the realm and the homestead still check materials, stations and level.
- **Fix:** steeds were refused in single player because single player now also runs through the session object.
- **Checks:**
  - `npx tsc --noEmit`, `npm test`, `node --test server/rpc.test.mjs`, `npm run build`, `npm run check:assets`.
  - `npm run sim` is unchanged. The main quest needs no homestead item, and a test now enforces this.
  - `node scripts/crafting-depth.mjs` and `node scripts/homestead-forge.mjs` on Vite dev (HEADLESS SwiftShader).

## 2026-12-07 — AUDIO-01 First free SFX batch

- Task: AUDIO-01.
- What changed:
  - 28 CC0 sound effects from OpenGameArt (Kenney, Fantozzi, TinyWorlds, rubberduck), added as extra takes beside the ElevenLabs takes from PR #75:
    - footsteps on grass, dirt, stone and wood: 3 each, now 5 takes per surface;
    - wood chopping and mining: 3 each, now 5 each;
    - light hits: 2, now 5; heavy hits: 2, now 4;
    - shield block: 2, now 3;
    - UI click: 2, now 3;
    - a new `deny` cue: 2 takes.
  - Takes are picked by `pickTake` in `samples.ts`: random, never the same take twice running.
  - The twelve refusals in `Game.ts` played the shield `block` sound. They now play `deny`: locked or under-levelled recipes, missing materials, trades, a pick or tool that is too weak, pack full, the realm refusing.
  - The pause menu now clicks like the other menus.
  - The ElevenLabs takes, the synth fallback and the loading order are unchanged.
- Files: `AUDIO_ASSET_CREDITS.md` (new), `web/public/audio/sfx/*` (56 files), `web/src/audio/samples.ts`, `web/src/audio/samples.test.ts`, `web/src/game/engine/audio.ts`, `web/src/game/Game.ts`, `Docs/art/ASSET_REGISTER.csv`, `Docs/audio/SFX_MANIFEST.md`, `THIRD_PARTY_NOTICES.md`.
- Licences: every file is CC0 1.0, checked on its own OpenGameArt page and in the pack's licence file where there is one. Nothing is CC-BY or NC. Sonniss and kenney.nl were not used; the reasons are in the credits file.
- Tests run:
  - `npm test`: 315/315.
  - New tests: no immediate repeat and even spread of takes; at least 3 takes for frequent actions; every effect is played by a cue; every non-ElevenLabs take is credited and registered as CC0.
  - `npm run check:assets`: 219 files, 0 failures.
  - `npm run build` and `check:bundle`: pass.
  - Local browser smoke on the production build, with a real click first:
    - no effect is fetched before the gesture;
    - all 85 files decode;
    - walking, chopping, gathering stone, striking a wolf, an unbreakable vein, pause and the bag each play their takes, never the same one twice running.
## 2026-12-07 — CB-00 (combat rework Stage 1): consumers on the timing and hit contract

- **Scope:** the "Missing" note on CB-00 in `Docs/programme/backlog-src/status.py`. The swing trail, swing sound and footsteps still used their own numbers instead of `engine/anim/markers.ts`, and nothing produced a `HitEvent`.
- **What changed:**
  - New `systems/combat/cues.ts`:
    - `trailOn` reads `trail()`.
    - `cuesDue` reads `sfxAt()`, so an authored sound cue plays once when its time passes.
    - `strideFor` and `stepIndex` read `stride()` and `steps()`.
    - `swingHit` builds a `HitEvent` for each connecting blow.
    - `hitFeedback` turns a `HitEvent` into sparks, floater style, hit-stop and shake.
  - `Game.ts` uses these in place of its inline fractions.
  - The last 32 hit events are exposed as `__veyr.hits()`.
  - Named `cues.ts` because the backlog reserves `systems/combat/attack.ts` for T-02.
- **Behaviour is identical:**
  - Unit tests pin the old numbers: trail window, swing sound at the start, footstep cadence against the old `floor(phase / PI)` rule, and the sparks, hit-stop and shake values.
  - Seeded `qa.mjs --seed 1 --fixed` combat logs were compared between main and this branch.
- **Not done:**
  - T-02: swing resolution still lives in `Game.ts`.
  - The `hitAt` lint rule (after CB-01).
  - BS-00 bosses on the marker interface.
  - `HitEvent.poise` stays 0 until CB-03.
---

## 2026-12-09 — J1-1 (Maker's Hands): the realm keeps the craft count

- **Files:** `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/migrations/GP-maker_hands.sql` (generated), `web/server/rpc.test.mjs`.
- **What changed:** `vm_characters` gains `crafts int` and `craft_counts jsonb` (both default 0/`'{}'`); new internal `vm_note_craft(p_char, p_recipe)` increments both under the caller's `vm_lock_char` and returns the new total; `vm_craft` returns `'crafts'` in its result; `vm_char_json` exposes `'crafts'`. `vm_note_craft` is not in the client API list, so the privileges loop revokes it.
- **Owner SQL:** `web/server/migrations/GP-maker_hands.sql`, after `MP-06_hp_bounds.sql` and `GP-craft_level.sql`, then the new `seed.sql`; until it is run the realm crafts as today and counts nothing. Re-run `GP-maker_hands.sql` after any re-run of `GP-heal_cap.sql`, `GP-craft_level.sql` or `MP-06_hp_bounds.sql` — those migrations carry the older `vm_craft`, and the maker's version is the current one.
- **Not done:** J1-2 (`vm_maker_pct`, `mark_maker` config, `vm_use` heal bonus), J1-3 (client rank display), J2 homestead.

## 2026-12-11 — J1-2 (Maker's Hands): the realm adds the verified bonus

- **Task:** issue #50, step J1-2 (after J1-1 above). Server only; no client change.
- **Files:** `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/seed.sql` (generated), `web/server/migrations/build.mjs`, `web/server/migrations/GP-maker_hands.sql` (generated), `web/server/migrations/MP-06_hp_bounds.sql` (generated), `web/server/rpc.test.mjs`.
- **What changed:**
  - New internal `vm_maker_pct(p_crafts)` in the GP-maker block: the Maker's Hands bonus in whole percent, read from `vm_config 'mark_maker'` = `{"at":[8,30,80],"pct":[10,20,30]}`, which `gen-seed.mjs` builds from `MARKS` in `src/game/data/marks.ts`. With no config row it returns 0 (no bonus rather than a wrong one). Not in the client API list, so the privileges loop revokes it.
  - `vm_use` (same signature) reads the character's `crafts` under its lock and heals `round(heal * (100 + pct) / 100)`, then saves `hp` and `hp_heal_overflow` with that amount, so MP-06's next heartbeat keeps the bonus instead of clamping it away. It returns `heal` (what was healed), `base` (the item's heal) and `maker_pct`. No rank or count is taken from the client.
  - `GP-maker_hands.sql` now also carries `vm_use` and the `mark_maker` row, so the bonus works before the new `seed.sql` is run.
  - `build.mjs` `buildHp()` takes the two GP-maker lines out of the `vm_use` it writes into `MP-06_hp_bounds.sql`, and refuses to build if it cannot. MP-06 therefore still runs on a realm without GP-maker and heals the base amount there.
- **Owner SQL:** re-run `web/server/migrations/GP-maker_hands.sql` (safe to run twice; it does not touch existing `crafts`), after `MP-06_hp_bounds.sql`, then the new `seed.sql`. Until it is run, `vm_use` heals the base amount as today. Re-running `MP-06_hp_bounds.sql` afterwards puts the base `vm_use` back: re-run `GP-maker_hands.sql` after it.
- **Behaviour note:** existing realm characters start at `crafts = 0` (compatibility policy P1: crafts recorded only on a device are not imported), so nobody gets a bonus on the realm until they craft there. Today's client still heals from its local codex rank; where that is higher than the realm's, the next heartbeat trims HP to what the realm credited. J1-3 makes the client use the realm's count in shared realms.
- **Not done:** J1-3 (client `makerHeal`, realm rank display, solo backfill), Job 2 (homestead).

## 2026-12-11 — J1-3 (Maker's Hands): the client uses the realm's craft count

- **Task:** issue #50, step J1-3 (after J1-2 above). Client only; no server change (only `rpc.test.mjs` gains client-parity assertions).
- **Files:** `web/src/game/data/marks.ts`, `web/src/game/data/marks.test.ts`, `web/src/game/Game.ts`, `web/src/net/realm.ts`, `web/src/net/solo.ts`, `web/src/net/solo-crafts.ts` (new), `web/src/net/solo-crafts.test.ts` (new), `web/server/rpc.test.mjs`, `web/package.json`.
- **What changed:**
  - `marks.ts`: `makerPct(crafts)` (whole percent), `makerHeal(base, crafts)` = `round(base * (100 + pct) / 100)`, the same integer formula as `vm_use`, and `makerReconcile(...)` to move HP from the heal shown to the heal the realm saved.
  - `Game.ts`: `realmCrafts` holds the realm's count in a shared realm, set from `character.crafts` on entry and on every character refresh, and updated from the `crafts` a craft response carries. Healing, the marks view and the mark banners read it in place of the device codex. When `vm_use` answers with `maker_pct` and a different `heal`, HP is moved to what the realm saved. In solo, or on a realm whose character JSON has no `crafts` (feature detection, policy P5), `realmCrafts` stays empty and everything works from the codex exactly as before.
  - `realm.ts`: optional `crafts` on the character JSON.
  - `solo.ts` / `solo-crafts.ts`: on solo start, each saved codex's `crafts` is raised into its solo character with `greatest()` (policy P2). It never lowers a count, ignores non-UUID ids and bad codexes, and does nothing on a save without a `crafts` column. Shared realms import nothing from the device (policy P1).
- **Tests:** `marks.test.ts` (makerPct boundaries, makerHeal equal to the old float formula for every heal item, integer rounding, reconcile), `solo-crafts.test.ts` (backfill on PGlite), and `rpc.test.mjs` now checks `vm_maker_pct` and `vm_use` against the client's `makerPct` and `makerHeal`.
- **Not done:** Job 2 (homestead, `vm_home_craft`). The homestead craft path already passes its response through the same `crafts` update, so it will follow the realm once that RPC returns `crafts`.

## 2026-12-11 — J2-1 (Homesteads, #57): the realm holds the homestead content

- **Task:** issue #57, step J2-1, the first step of Job 2 (DDR-2). Content and content tables only: no per-character tables, no functions, no client change.
- **Files:** `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/seed.sql` (generated), `web/server/migrations/GP-homesteads.sql` (new, generated), `web/server/rpc.test.mjs`.
- **What changed:**
  - New `-- GP-homesteads begin/end` block in `schema.sql`, holding three content tables:
    - `vm_home_piece_defs`: every piece in `BUILD`, including the stone pieces and the stations. A station row carries its base-station key (`bench` is `base_workbench`) and its upgrade cost.
    - `vm_home_recipes`: `BASE_RECIPES`. Its `station` must name a station piece (foreign key) and its tier must be 1 or 2.
    - `vm_home_recipe_inputs`.
    - All three have row-level security on and are revoked from clients.
  - These recipes are kept apart from `vm_recipes`, so `vm_craft` answers "Unknown recipe" for every home recipe and town crafting is unchanged.
  - `gen-seed.mjs`:
    - seeds `vm_item_defs` from `PLAY_ITEMS` (ITEMS plus BASE_ITEMS) and seeds the three tables;
    - adds `vm_config 'homestead'` = `{x, z, cells, step, reach, station_reach: 2.8, limit: 240, margin: 2, chest_stack: 99}`;
    - checks every homestead reference;
    - writes `GP-homesteads.sql`: the block verbatim, the BASE_ITEMS rows, the content and the config.
  - **Q2-5 decision:** home goods sell in shared realms at `value × sell_rate`, as in solo. The seed's "crowns from nothing" guard now also covers every home recipe. It counts the cheapest way to make a crafted input (bars, planks and coal from shop goods). No recipe makes money today, and gen-seed refuses to build if a later value change makes one profitable. `vm_import_character`'s fixed list still brings no homestead item in from a device save.
  - **Heal cap:** the client's heal list is `PLAY_ITEMS` (`content.ts`), so the realm's `vm_is_heal` now also counts the five home heal items, which the client already counted. The GP-heal parity test now builds its expected list from `PLAY_ITEMS`.
- **Owner SQL:** run `web/server/migrations/GP-homesteads.sql` (safe to run twice; it changes no town rows and no character data), then the new `seed.sql`. The new `seed.sql` needs the homestead tables, so apply them in that order.
- **Not done:** J2-2 (plot tables, geometry helpers, `vm_homestead`), J2-3 to J2-5.

## 2026-12-11 — J2-2 (Homesteads, #57): plot tables and plot geometry in the realm

- **Task:** issue #57, step J2-2, database part only. Server SQL files only; no client file, no client-callable function, no change to any existing function.
- **Files:** `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/migrations/GP-homesteads.sql` (generated), `web/server/rpc.test.mjs`.
- **What changed** (all inside the `GP-homesteads` block):
  - `vm_home_plots`: one row per character, with `rev`. It is the row the later build and craft functions will lock. It is deleted with its character.
  - `vm_home_pieces`: `(character, key)` is unique. Each piece names a kind in `vm_home_piece_defs`, has a turn of 0–3 and a tier of 1 or 2.
  - `vm_home_stock`: one stack per item per chest, 1–99 items. Its piece reference is checked at the end of the statement, so removing a chest that still holds stock is refused, while deleting a plot or character removes its pieces and stock together.
  - All three have row-level security on and are revoked from clients.
  - Internal SQL helpers equal to `systems/homestead.ts`:
    - `vm_home_key` = `pieceKey`
    - `vm_home_point` = `piecePoint` (in world x)
    - `vm_home_inside` = `inside`
    - `vm_home_supports` = `supports`
    - `vm_home_edge`
    - None is in the client API list, and `GP-homesteads.sql` now ends with the privileges pass, so a live realm locks them too.
- **Tests:**
  - Geometry parity for every piece kind × turns −1 to 4 × cells −1, 0, 1, 9, 10, 11.
  - Support parity for every kind around three roofs.
  - Table rules: duplicates, unknown kind or item, turn, tier and stack bounds, a non-empty chest's removal refused, a character's deletion removes its whole plot.
  - RLS is on, and the helpers are not callable by clients.
  - Re-running the migration keeps existing plots and stock.
- **Owner SQL:** re-run `web/server/migrations/GP-homesteads.sql`. It is safe to run twice, and on a realm that already has J2-1 it adds the new tables and helpers. Then run `seed.sql`, which is unchanged since J2-1.
- **Not done (deliberately):** the DDR's J2-2 row also lists the `vm_homestead` read/probe function and its entry in the client API lists (`schema.sql`, `src/net/api.ts`). That is a new client-callable function plus a client-file change, so it is left for the next step.

## 2026-12-12 — CB-16 (Weapon swap): swap between two weapons

- **Task:** CB-16, PR #27.
- **Files:** `web/src/game/systems/combat/weapon-swap.ts`, `web/src/game/systems/combat/weapon-swap.test.ts`, `web/src/game/Game.ts`, `web/src/ui/flags.ts`, `web/server/schema.sql`, `web/server/migrations/CB-16_alt_uid.sql`, `web/package.json`.
- **What changed:** swapping between two weapons, behind `veyrmarch.ff.cb16`.
- **Tests:** `weapon-swap.test.ts` in the merge.
- **Commit:** `5218929` ("CB-16: swap between two weapons (behind veyrmarch.ff.cb16)"), merged as `6d4bcdd`.
- **Owner SQL:** the CB-16 migration joins the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — MP-11 (Engagements): rewards know who actually fought

- **Task:** MP-11, PR #28.
- **Files:** `web/src/game/systems/net/engage.ts`, `web/src/game/systems/net/engage.test.ts`, `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/Game.ts`, `web/src/net/api.ts`, `web/package.json`, regenerated migration files.
- **What changed:** `vm_mob_engage` plus spawn generations, so mob rewards know which players actually fought.
- **Tests:** `engage.test.ts` and `rpc.test.mjs` in the merge.
- **Commit:** `667a8cc` ("MP-11: rewards know who actually fought (vm_mob_engage, spawn generations)"), merged as `bfc2623`.
- **Owner SQL:** schema changes join the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — CB-15 (Finishers): finishers on staggered humanoids

- **Task:** CB-15, PR #29.
- **Files:** `web/src/game/systems/combat/finisher.ts`, `web/src/game/systems/combat/finisher.test.ts`, `web/src/game/Game.ts`, `web/src/ui/flags.ts`, `web/package.json`.
- **What changed:** finishers on staggered humanoids, behind `veyrmarch.ff.cb15`.
- **Tests:** `finisher.test.ts` in the merge.
- **Commit:** `5565e43` ("CB-15: finishers on staggered humanoids (behind veyrmarch.ff.cb15)"), merged as `591d10f`.

## 2026-12-12 — MP-12 (Rewards): one death per foe, personal rewards

- **Task:** MP-12, PR #30.
- **Files:** `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/systems/net/claims.test.ts`, `web/src/game/systems/net/engage.ts`, `web/src/game/systems/net/engage.test.ts`, `web/src/game/systems/net/events.ts`, `web/src/game/Game.ts`, `web/src/net/api.ts`, `web/scripts/mp/driver.mjs`, `web/package.json`, regenerated migration files.
- **What changed:** `vm_mob_killed` and `vm_mob_reward`: one death per foe, with personal rewards.
- **Tests:** `claims.test.ts`, `engage.test.ts` and `rpc.test.mjs` in the merge.
- **Commit:** `44632cd` ("MP-12: one death per foe, personal rewards (vm_mob_killed, vm_mob_reward)"), merged as `3fbcbf3`.
- **Owner SQL:** schema changes join the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — MP-13 (Boss eligibility): standing still in a boss fight no longer pays

- **Task:** MP-13, PR #31.
- **Files:** `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/systems/net/claims.test.ts`, `web/src/game/Game.ts`, `web/src/net/api.ts`, regenerated migration files.
- **What changed:** `vm_boss_rules` with presence tracking, so standing still in a boss fight no longer pays.
- **Tests:** `claims.test.ts` and `rpc.test.mjs` in the merge.
- **Commit:** `1ef5f7b` ("MP-13: standing still in a boss fight no longer pays (vm_boss_rules, presence)"), merged as `3d75a74`.
- **Owner SQL:** schema changes join the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — MP-14 (Revive): downed state and validated revive

- **Task:** MP-14, PR #32.
- **Files:** `web/src/game/systems/net/revive.test.ts`, `web/src/game/systems/net/events.ts`, `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/Game.ts`, `web/src/net/api.ts`, `web/package.json`, regenerated migration files.
- **What changed:** downed state and validated revive, behind `veyrmarch.ff.mpB`.
- **Tests:** `revive.test.ts` and `rpc.test.mjs` in the merge.
- **Commit:** `7558a18` ("MP-14: downed state and validated revive behind veyrmarch.ff.mpB"), merged as `b58891a`.
- **Owner SQL:** schema changes join the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — MP-30 (Encounters): boss encounters scale with the party

- **Task:** MP-30, PR #33.
- **Files:** `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/systems/net/events.ts`, `web/src/game/systems/net/revive.test.ts`, `web/src/game/Game.ts`, `web/src/net/api.ts`, `web/src/net/realm.ts`, `web/scripts/mp/scenarios.mjs`, regenerated migration files.
- **What changed:** `vm_encounter_join` with `n_locked`, grace and a disconnect rule, so boss encounters scale with the party; MPT-15 stands in the arena itself and MPT-07 checks `n` is frozen after 20 s.
- **Tests:** `revive.test.ts`, `rpc.test.mjs` and the `scenarios.mjs` driver setup (MPT-15/MPT-07) in the merge.
- **Commits:** `e7b7d57` ("MP-30: boss encounters scale with the party (vm_encounter_join, n_locked, grace, disconnect rule)"), `ff5c21a` ("MP-30: MPT-15 stands in the arena itself; MPT-07 checks n is frozen after 20 s"), `3e38390` ("MP-30: MPT-15 setup lets A contribute (strict rule) and raises the loop for the larger pool"), merged as `2bcc073`.
- **Owner SQL:** schema changes join the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — MP-31 (Threat): party damage multiplier and threat-based targeting

- **Task:** MP-31, PR #34.
- **Files:** `web/src/game/systems/net/events.ts` (pure `partyDmg` helper and `ThreatTable`), `web/server/schema.sql` (adds `'dmg'` from `vm_party(...)->>'dmg'` to the boss jsonb at lock and on grace raise/step-down), `web/server/rpc.test.mjs`, `web/src/game/systems/net/revive.test.ts`, `web/src/game/Game.ts`, `web/src/game/play/boss.ts`, `web/src/game/play/bossapi.ts`, `web/src/game/play/bosses/finlay.ts`, `web/src/net/realm.ts`, `web/scripts/mp/scenarios.mjs`.
- **What changed:** party damage multiplier and threat-based targeting, behind flag `mpB`.
- **Tests:** 8 new tests (4 from the `for (const n of [1,2,3,4])` loop in `rpc.test.mjs` plus 4 standalone), taking the suite from 786 to 794 (MAINT-28).
- **Commit:** `0ce6066` ("MP-31: party damage multiplier and threat-based targeting (flag mpB)"), merged as `28e15e6`.
- **Not done:** threat is not yet fed from healing, reviving or taunts, and Boe/Bram/Grave King do not use the threat table yet; no driver scenario checks target switching (unit tests only). The intended "one multi-target and one arena-wide attack per phase at n ≥ 2" needs content decisions (MAINT-28, observation 1).
- **Owner SQL:** no standalone migration file (schema.sql change only); joins the outstanding Supabase apply pile (MAINT-28).

## 2026-12-12 — BUILD-HOTBAR-01: build anywhere in the overworld + item hotbar

- **Task:** BUILD-HOTBAR-01 (Codex lane), PR #35.
- **Files:** `web/src/game/systems/hotbar.ts` (new), `web/src/game/systems/hotbar.test.ts` (new), `web/src/ui/Hotbar.tsx` (new), `web/src/game/systems/homestead.ts`, `web/src/game/world/homestead-view.ts`, `web/src/game/Game.ts`, `web/src/App.tsx`, `web/src/ui/Homestead.tsx`, `web/src/net/homestead-save.ts`, `web/src/styles.css`, `web/server/schema.sql`, `web/server/gen-seed.mjs`, `web/server/seed.sql`, `web/server/migrations/GP-homesteads.sql`, `web/server/rpc.test.mjs`, `web/package.json`.
- **What changed:** building anywhere in the overworld plus an item hotbar; homestead geometry is now world-anchored (`vm_home_point`/`vm_home_inside` use world bounds, no plot origin); fixed the onWheel clash with the CB-06 lock wheel.
- **Tests:** 9 new tests (5 hotbar + 4 net homestead), taking the suite from 794 to 803 (MAINT-28).
- **Commits:** `8d1f06a` ("BUILD-HOTBAR-01: build anywhere in the overworld + item hotbar"), `6771112` ("BUILD-HOTBAR-01: fix onWheel clash with CB-06 lock wheel; reconcile J2 homestead SQL with world-anchored building"), merged as `f87e0d4`. The branch was rebased before merging; the old Codex head `dc0ba00` is not an ancestor of main.
- **Not done:** the Supabase re-apply for the new homestead geometry is the parent lane's job from the main chat (MAINT-28).
## 2026-12-12 — MP-10: Chapter II in shared worlds

- **Why it was shut.** The client already gated the Chapter II roads and quests on `online.content`, but the realm never sent a content value, so every shared world read as Chapter I.
- **Live realm, read only.** Fingerprinted the live Supabase database (`veyrmarch`) against a PGlite realm built from `schema.sql` + `seed.sql`: the Wasteland and Citadel zones, their 5 roads, 40 spawns, 8 nodes, shrine, stations, Caldus's patrol, the Grave King row, all 31 quest definitions, the 9 flag rules and 156 item definitions match exactly, and so do the bodies of the functions Chapter II uses (`vm_heartbeat`, `vm_at_portal`, `vm_travel`, `vm_quest`, `vm_quest_met`, `vm_boss_hit`, `vm_boss_fill`, `vm_world_flag`, `vm_loot`, …). Nothing was written to it.
- **Change.** `vm_content()` (in `schema.sql`, and alone in `migrations/MP-10_content.sql` for the live realm) returns 2 when the Chapter II rows are present, or `vm_config 'content_version'` if set (set 1 to shut the roads again without a deploy). The client asks once on entering a shared world (the same pattern as `vm_act1_missions`); a realm without the function answers nothing and stays Chapter I. `CHAPTER2_ONLINE` is gone. Naming the dead stays solo-only (D14 option: ship without it).
- **Checks.** `npm test` (788, all passing): new `MP-10` realm tests (`vm_content` from the rows, override, migration reruns on a pre-MP-10 realm) and a two-player walk-through (the Keep road shut until Finlay falls, then down to the Wasteland, every step of The Grave King checked by the realm, the bone gate only after the Grave Confessor, the Citadel, a shared Grave King kill paying both fighters, the way back out). New harness scenario MPT-23 (two browser clients take the road; the realm accepts their Wasteland positions; each sees the other there).
- **Release (owner-approved, 12 Dec 2026).** Merged `main` @ `e4395fa` (MP-31, BUILD-HOTBAR-01) into the branch first so production keeps them; 805 tests pass on the merge (`9e4ba1b`). Live realm: applied `MP-10_content.sql` (Supabase migration `mp_10_content`; additive, no data changed); `vm_content()` returns 2 and is callable by `anon`. Production: `dpl_HsqAm6KPicQAWHYnvpYvAJgLNhTJ` built from `claude/clever-davinci-w6bp9j` @ `9e4ba1b`. Rollback target: `dpl_BL4WHrhPpMQWDyts8Vio8FVp2EvW` (`main` @ `e4395fa`); or `content_version = 1` shuts the roads without a deploy. Production now runs a commit not yet on `main`: merge this branch before the next deploy from `main`, or that deploy shuts Chapter II online again.

## 2026-12-16 — MP-60: trading and dropping between players (server and net layer, off)

- **Scope.** Server functions and `web/src/net` only. No HUD, no `Game.ts`, no gameplay change. Off unless `vm_config 'trading'` is `true`.
- **Trade.** `vm_exchanges` holds one row per trade (at most one open per character). `vm_xchg_open` (same world and zone, both seen in the last 40 s, within 14 m, neither downed), `vm_xchg_offer` (replaces the caller's offer: up to 8 stacks by uid and count; bumps `version`, clears both acceptances), `vm_xchg_accept` (must name the version seen), `vm_xchg_cancel`, `vm_xchg_status`. When both have accepted one version, a single transaction locks both characters (lower id first) and the trade row, re-checks reach and every offered stack, checks the healing limit for each receiver, takes from both, gives to both (an enchanted piece keeps its `mod`), and compares the pair's per-item totals before and after; a mismatch raises and undoes the call. A replayed accept finds the trade `done`. Trades lapse after 120 s without a change; 200 offer changes or 6 requests a minute are the ceilings.
- **Drop.** `vm_drop` takes the stack at once and writes a `vm_ground` row at the member's saved position; `vm_pickup` locks the row, checks zone and reach (6 m plus movement slack), the dropper's 30 s grace, the 5 min expiry and the healing limit, marks it claimed, then hands it over. 12 live drops a character, 200 a world. `vm_ground_near` lists the caller's zone. An unclaimed stack is destroyed when it expires.
- **Refused everywhere.** Soulbound items, keys, equipped stacks and the alternate weapon.
- **Audit.** `vm_xchg_log` records every trade line, drop and pickup; no function updates or deletes it.
- **Client.** `web/src/net/exchange.ts`: typed calls (`Exchange`) and two pure helpers (`offerWith`, `canAccept`). Not yet used by the game.
- **Database.** Additive: three tables, fourteen functions, eight of them in the client API list (`schema.sql`, `REALM_API`, and the grant lists of the five migrations that carry one). `migrations/MP-60_trading.sql` carries the section word for word for the live realm; it has NOT been applied. Turning it on is a second, separate step (one `vm_config` row).
- **Checks.** `server/exchange.test.mjs` (15) and `src/net/exchange.test.ts` (4). PGlite is one connection, so simultaneous calls are tested back to back; true concurrency rests on the row locks and is not exercised by a test.
## 2026-12-16 — GFX-01: ground surface, Lanternvein Mine cave, Grave King regalia

- **Task:** owner brief "complete graphics and quality overhaul", stage one. Roadmap M5 (terrain surface), Vision Backlog #9/#15 (caves, underground discoveries), #16 (bosses).
- **Files:** `web/src/game/engine/ground.ts` (+test), `engine/terrain.ts`, `world/cave.ts`, `world/caveField.ts`, `world/mineLayout.ts` (+test), `world/zones/mine.ts`, `data/explore.ts`, `engine/models.ts` (`ModelActor.regalia`), `play/bosses/graveking.ts`, `web/scripts/cave01/make_cave_kit.py`, `web/scripts/boss01/make_graveking_regalia.py`, `web/scripts/vq/look.mjs`, three GLBs in `web/public/models`, `Docs/art/ASSET_REGISTER.csv`.
- **What changed:** see CHANGELOG. The mine no longer uses MarchingCubes; the shell is two meshes plus two merged dressing meshes and one water mesh. The walkable mask keeps the old workings exactly and adds the lake and the hollow (client side, inside the zone bounds).
- **Blender:** 4.2.3 LTS, headless, from download.blender.org (TOOLCHAIN.md names 5.3.0; the scripts use nothing newer than 4.2).
- **Tests:** `npm test` 1142 tests, 1140 pass, 1 skipped. The one failure, `engine/bowstaff.test.ts` "the held entries reserve their item ids", fails the same way on `main` without these changes. `check-assets`: 340 files, 0 failures. `tsc` and `vite build` clean.
- **Not verified:** the rebuilt mine and the dressed Grave King were not seen running in the game. The headless capture harness stopped getting past the character list in this session (it does the same on the build without these changes), so the evidence is the tests, the type check, the build, the asset gate and a Blender preview render of the regalia on the rig.
- **Not done:** no frame-time numbers (the bench was not rerun); Low tier is still over budget outdoors; D27 (Grave King concept approval) is still open, and the regalia is an interim dress on the existing rig, not the final model; VFX, UI and tier work from the brief are not started.

## 2026-12-17 — STARTER-01: the first twenty minutes

- **Source.** `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`, stages B and C (10 to 25 minutes). No new quest, item, recipe or server rule: the slice only chooses which existing work the objective line shows, so `seed.sql` and `schema.sql` are untouched.
- **Change.** `web/src/game/systems/starter.ts` (`starterBeat`, pure): once `q_bell` is done and while `q_cookie` is still at its first step, in the overworld, below level 5 and without an edge as good as the Copper Sword, the objective follows `q_wolves` (speak to Sera, then the quest), a Stone Pick if copper is short and no pick is held, `q_mara` (speak to Mara, then the quest), then the Copper Sword once the recipe's level (3) is reached. `Game.ts` `objective()` renders the beat; craft beats mark the nearest node of the first missing material, then the station.
- **Found by playing it.** Since WILDLIFE-01 a wolf counts for `q_wolves` only when its carcass is dressed (or spoils); the objective said "Thin the wolves · 0/5" through seven kills. Kill steps now mark the nearest living quarry, and read "Dress the <animal>" with a marker on the carcass while a fresh one waits.
- **Checks.** `systems/starter.test.ts` (5). `scripts/starter-flow.mjs`: a new character on the local realm, real client: Tanic, knife, Sera, five wolves fought at the marker and dressed, Stone Pick at the bench, Mara, Copper Sword at the forge, then "Find Cookie's Castle"; 13 objective beats in order, no page errors. Materials come from the local server's test helper, crafts go through `vm_craft`; talking, fighting, dressing and quest steps are the game's own.


## 2026-12-18 — GFX-01 fix: the Lanternvein Mine failed to build on live

- **Found on live.** Headless look at veyrmarch.vercel.app after #114: the village drew, the mine was empty fog. Console: `zone mine failed to build TypeError: Cannot read properties of undefined (reading 'r')` in the mine's rock colour.
- **Cause.** `rockAt` blended `ROCK[floor(z / 87 * 2)]`; `buildCaveShell` samples 3 m past the zone bounds, so at z < 0 it read `ROCK[-1]` and the whole build threw. Entering the mine left you in an empty zone.
- **Fix.** Depth clamped to 0..1; the function moved to `world/mineLayout.ts` as `mineRock` so the test can reach it. New test samples every point the shell asks for, padding included.
- **Checks.** `npm test` 1558, 1557 pass, 1 skipped; tsc clean; asset gate 0 failures; local build loads the mine (`loadZone("mine")` true, no build warning).
