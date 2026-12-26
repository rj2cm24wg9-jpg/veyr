# Godot for Xbox: what goes into main, and in which order

**Godot is the main game, Xbox first. The web game is backup and reference (Charlie, 25 December 2026).** The integration lane keeps this
page: the order, the conflicts, the checks. It changes no game file, and it has merged and packaged nothing.

Measured 26 December 2026, 11:31 UTC, with main at `1a765b4f7`. Branches move: compare the heads before relying on a line.

## Today: a package for two consoles

- **Charlie's order this morning: sound, crash fixes, caves, then the controller fix.** One session merges, the crash session
  (`sleepy-gates-05ck02`), one piece at a time, stopping at the first failure. Everybody else only checks, and pushes nothing to main.
- **In main at 11:40 UTC:** steps 1 to 4, the saves, digging for two and the caves (`a6a594aad`).
- **Newest order, 11:19 UTC, as the merging session reports it.** Package 1 is 0.2.51.0, main at `1a765b4f7`, steps 1 to 4. Package 2: 4b, 4c,
  the caves, the captions, then step 6 with the clothes. Package 3: 5b, 7, 5e, 8, then what else is finished.
- **Where each lane stands, in the order of the notes (26 December, 12:15 UTC).** Main is `b06a829fb`.

  | Lane | Newest | Where |
  | --- | --- | --- |
  | Hearthfen's loop and quests | `23f40f246` | Package 3, queued |
  | Mining and caves | `59f9b769c` | In main. Darkness and ore, `9a77a6eba`: package 3 |
  | Building and crafting | `3c060db71` | Package 3, queued |
  | Combat that reads | `be230214b` | Package 3, not tried here |
  | Cookie, Bram | `0a4b0ec37`, both in one | Package 3 |
  | Saves | `3b0796c4c` | First fix in main, the second in package 2 |
  | Captions | `19941f9d7` | In main: `bf0d05fc9` |
  | Playing together, the heroes | `bb63735ae`, `6bb409aed` | Package 2. `6fd0c354e` and the weapon models `da9b2f07e`: package 3 |
  | Speed | `ed877bc8a` | Digging in package 2. The first friend's arrival follows as one commit in package 3 |
  | The web game's hero, `loving-bohr-rwn9zy` | `f2cf14340` | **Kept out** until its two save faults are fixed (saves session, 12:09 UTC) |

- **Package 3's order (merging session):** `176f101ea`, building, weapon models, dark caves, Cookie with Bram, menu pages. With building in,
  `hud.gd` keeps both sides in `open()` and ends `pin()` with `Plate.dress(part)`, else `test_hud_cost` fails.
- **Package 1, 0.2.51.0, is complete in Drive** (11:45 UTC), but see below: not for an Xbox One.
- **Package 2 is `6a901f0ed`** on `sleepy-gates-05ck02`: main, captions, speed, the second save fix, step 6 with the clothes. 14,532 checks here,
  0 failed.
- **Any change to `CREDITS.md`, `tools/`, `Docs/art/` or `Docs/programme/` on main starts the web game's check too.** The caves did, at 11:39 UTC.
  Such a merge goes in when nothing else waits for a machine.
- **SEEN ON A CONSOLE, 26 December, 15:34: 0.2.61.0 does not start on an Xbox One** (system 10.0.26100.9691). Its Direct3D 12 has shader model 5.1
  and the engine asked for 6. 0.2.51.0 has the same engine files, so expect the same of it there. Neither is to be installed on an Xbox One.
  The merging session's fix is `f8daef73a` on `claude/sleepy-gates-05ck02`: below 6.2 the game takes the Compatibility renderer, by ANGLE on
  Direct3D 11. Not built and not seen on a console yet. Every new shader or effect must from now on also work with that renderer.
- **Package 2 is 0.2.61.0** (xbox-native 61), made from `6a901f0ed`, which went into main unchanged. All its jobs are green, and the two-console
  trial over package 1 passed whole (xbox-two-consoles 11, 12:57 UTC). In Drive its folder is still marked "NOT COMPLETE YET": do not install
  from it before the Drive session marks it ready.
- **Package 3, tried on package 2:** `0a4b0ec37` (Cookie, Bram, HUD, Hearthfen, building), `ddbdfda66` (weapon models), `c61366e0c` (dark caves),
  `b341a2d1a` (menus): 15,738 checks, 0 failed. Of the menus take the files under `native-godot/` only: its branch brings a web file that is in
  no row, and the map check goes red.
- On GitHub `godot` takes 2 to 3 minutes after each piece, and `xbox-native` with the signed package 5 to 9.
- **0.2.33.0 and 0.2.40.0, both from main, are not to be installed:** the same game, silent at a normal start, and without step 3.

## The order

Each piece goes onto main as it is then, and the next one only when `godot` is green on that very commit. The numbers are names, given to the
other sessions before; the table is the order.

| | Piece | Branch, `claude/` | Commit | What the player gets | State |
| --- | --- | --- | --- | --- | --- |
| 1 | Map: names four new web files | `inspiring-carson-3zu971` | `fede44fe4` | Nothing: main is green again | **In main:** `21fb6a4a8` |
| 2 | Sound | `great-heisenberg-2wyst2` | `17f41b5ef` | Hearthfen is heard in a game started the normal way, birds and rain too | **In main:** `e2c7d6537` |
| 3 | Crash fixes | `sleepy-gates-05ck02` | `ee32a1a61` | The light stays when the console refuses an effect; 2560 x 1440 on a Series X; the report page after a crash in play | **In main:** `6be351df8` |
| 5 | Caves | `sharp-ritchie-gqzoaf` | `59f9b769c` | The hero walks into three caves and digs outside the village | **In main:** `a6a594aad` |
| 4 | Controller | `upbeat-darwin-ydseuf` | `24843df48` and `cb073ab5e` | A button still held when the controller or the game comes back does nothing until it is pressed again; LB + B heals and never dodges | **In main:** `1a765b4f7` |
| 4b | Saves | `tender-bell-dq359w` | `37a7de39a`, only this commit | A save that will not open for a moment is no longer lost; a save that fails says so and is tried again | **In main:** `7f5fd35f9` |
| 4c | Digging for two | `inspiring-carson-3zu971` | `878032678`, only this commit | On a slow network the host no longer refuses a guest's swing, blow or ember | **In main:** `aee494a9d`, with the cure for `_rock` |
| 7a | Quest panel, on main | `godot-quest-panels-main` | `c0f517f7b` | What to do now grows faint after twelve seconds; a finished quest no longer covers the hero | **Optional:** it joins after the four and passes |
| | **Package 1** | | | **The first one to try on both consoles**, once the last of these is in main | |
| 6 | Playing together, and the heroes | `sharp-archimedes-g0u5b1`, then `busy-bohr-4zvn3y` | `bb63735ae`, then `6bb409aed` | The host is asked before anybody comes in; a friend helps a fallen hero up; an arrow to the friend; the five people in their armour | **Ready to be joined:** its lane makes the join on its own branch, below |
| 7 | Quest panels, the rest | `godot-hud-joined-17982312583544` | `86f23d146` | The same, on step 6 | With step 6 where 7a is in already, else after it |
| 8 | Speed | `amazing-mendel-9nl1rm` | `ed877bc8a` | No stop when a friend comes in or goes; digging does not make frames late | After step 6 and 5b |
| 5b | Hearthfen's core loop | `wonderful-lovelace-l2b32g` | `23f40f246` | Eleven people walk the web game's rounds and talk in its words; five quests; X goes to what the hero looks at | With The Second Bell, copper rocks and the well. After step 6 |
| 5e | Cheaper HUD | `loving-bohr-rwn9zy` | `f9f7e6d46`, never the branch | Looks as before; 26 draws in play in place of 37 | **Ready.** Next in line once package 1 has started on a console: Charlie's word, as its lane reports |
| | **Package 2** | | | | |
| 9 | Hearthfen's look | `vibrant-mayer-bxok4k` | `1b97783b9` | The web game's village house for house, its ground, trees, sky and hours | Ready, its web part is gone. Not before package 1 has been seen on a console: it brings new shaders, and a console can refuse one |
| 10 | Hearthfen's land | `loving-bohr-rwn9zy` | `c6ed96fa3` | The web game's hills, rivers, roads and castle front | **Not ready:** handed to the mining lane with its known faults |

- What the player gets is in each lane's own words. None of it has been seen on a console.
- Step 3 touches none of the paths that start `godot`: it has to be started by hand on main afterwards.
- Step 4's branch also holds older work on the web game, and three patches for other lanes. Its two commits are all of the piece.
- Steps 6, 7 and 8 speak a newer language between consoles: **both consoles need the same package.**
- If step 6 has to wait after all, step 8 can go in without it: 14 of its files and two lines in `coop.gd` (step 5d, tested in an older round).

## What was tried

Every join was made on a local copy, with nothing pushed. "Whole suite" is `native-godot/tests/run.sh`. The map check and the table check pass
on every one of them. The last row of package 1 was made on `6be351df8`.

| Join | Conflicts | Whole suite |
| --- | --- | --- |
| **Steps 1 to 5: package 1** | none | **passes: 11,019 checks** |
| Package 1, the cure for `_rock` and step 7a | none | **passes: 11,800 checks** |
| **All of package 1 on `6be351df8`, with 4b, 4c and 7a** | changelog | **passes: 11,832 checks** |
| **All of that, steps 6 and 7 and the new clothes: package 2** | 7 files | **passes: 15,251 checks**, with every point of "The join for step 6" done and the earthworks row back |
| All steps but 9 and 10 | 4 files | 13,732 checks, **two failed:** the pit, by chance, and one test of step 7, both below |
| An older round: steps 1 to 5 and 9 | 1 file | passes: 34,043 checks |
| An older round: steps 1 to 5 and 10 | none | **fails:** three parts do not compile |

**No conflict does not mean ready.** Three things show only when the pieces are together:

- Step 5b and the sound in main: `tests/heard/heard.gd:165` does not compile, because 5b's villager has no `STOP` any more. Tried and passing:
  `Villager.IDLE_LOOKS` there, and `0.3 - Villager.IN_THE_WAY` in place of `-2.0` where the hero stands in the way at the end. 5b's people
  stop only for somebody that near.
- Steps 5 and 6: `cave_net_tests.gd`, see "The join for step 6".
- Steps 5 and 7: `test_no_button_is_dead` fails, rightly. The caves took the earthworks row out of `Main.NOT_YET`, but nothing in the village
  listens to that button, so LB + D-pad down is silent there. The row has to come back with another path; the mining lane knows. Small: it does
  not hold up package 1.

**Five reds come by chance.** Look here before anybody looks for a fault in their own piece:

| Red | Where | Why | Cure |
| --- | --- | --- | --- |
| "and the host's word agrees", `net_tests` | Everywhere, main among them | The test stands both heroes a metre inside the hill. They fall through it, and on a slow machine the last swing comes from too far away and is refused, rightly. A player cannot get there | Step 4c, or step 6 |
| "and the tunnel can be walked", limit 4.0 m | Wherever step 5 is missing: 2 of 5 runs on one machine, 7 of 68 on another | The clock runs ahead of the threads that draw the rock | Step 5 |
| "resources still in use at exit" | Wherever step 2 is missing, the branches of steps 3 and 5b among them | The game closed before the mixer had let go of a sound | Step 2 |
| "a pit is still a pit", `ground_tests` | Once in ten runs, with step 8 in; none of four without it | Not traced. It looks as if the ground to see comes back a moment before the ground to stand on, and the test asks at once | With the mining lane |
| "the costliest step", `test_smooth_digging` | Step 8 only, before `f20e2510b` | A thread that was only slow was taken for one that stood still | In step 8 now |

## The conflicts, and how they were settled

- `CHANGELOG.md`, `ASSETS.md`, `CREDITS.md`, `Docs/art/ASSET_REGISTER.csv` and `data/models.json`: both sides' lines. The heading 0.2.29.0 in
  step 6 names a package that was never finished: give it the number of the one that is really built.
- `scripts/main.gd`, steps 5 and 5b: 5b's `_near()` and `_in_reach()`, and before its `var best := {}` the loop over `systems.values()` that asks
  each for `near()`. Without it no cave can be entered with X.
- `scripts/main.gd`, steps 5b and 6: only the list of variables. Keep step 6's three.
- `scripts/net/coop.gd`, steps 5d and 8: step 8's `_lay()`.
- `tests/ui/test_quest_panels.gd:179`, steps 5e and 7a: step 7's file.
- `scripts/story/villager.gd`, steps 5b and 9: 5b's file whole. The table of rounds that step 9 edits is gone.
- `scripts/world/hearthfen.gd`, steps 5b and 9, three places: both sides' variables; the miner's wife is `Folk.make("wife", 1.68)`; of the board
  only its `Kit.block`. Tanic's still figure and his block go, because he walks now.
- `migration.jsonl`: `node native-godot/tools/migration.mjs join` settles it. Rows that step 9 also changed: step 9's `diff`.

## The join for step 6

One commit on main, after package 1. The parts were tested by the character lane and here.

1. Join `bb63735ae` and `c6a478336`. The multiplayer lane keeps its branch at that commit until package 1 is out.
2. `scripts/ui/credits.gd`: the constant `HEROES` goes, and `rows()` appends `PersonLook.CREDITS`. It still names the old clothes; the new ones
   are CC BY and have to be named. The heroes' row in `ASSETS.md` changes with it; the character lane has the text.
3. `tests/heard/heard.gd`: the sound lane's file, and three places of the multiplayer lane in it: the volumes 0.4 and 0.5 in
   `test_menus_and_volumes`, because step 6 makes a slider mean what it says; the friend's pick (`wear`) and walk
   (`set_physics_process(false)`) in `test_a_friend_is_heard_from_where_they_are`.
4. `tests/caves/cave_net_tests.gd`: its function `hold` needs another name, and after `join` comes `let_in(ash, "Bea")`, because the host is
   asked now. Without this the test does not compile. With it, digging and caves work for host and guest.
5. With step 4b in: `save_game.gd` is step 4b's file whole. `main.gd` keeps both sides in three places, with `AUTOSAVE` 45, `SAVE_AGAIN` 15 and
   `SAVE_REST` 10. The web game saves every 60 seconds, Notion says 45 (Systems Design 8.1), and Notion wins.
6. With step 4c in: `coop.gd` is step 6's side, twice. It holds the same cure.
7. With the captions in: `settings.gd` is step 6's list, with the row `captions` in place of `subtitles`, page "Interface".
   `tests/audio/test_sound_words.gd` resets `Settings.ALL.captions.page`, not "Screen".
8. With step 7a in: `hud.gd` and `step_card.gd` are step 7's files, and its two tests come along.

## Held

- **The heroes' old tunic, trousers and boots, and Aldric's beard** ("Hold those clothes", Charlie, 26 December). They are baked into
  `native-godot/art/heroes` on the branches of steps 6, 7 and 8. Commit `c6a478336` replaces them in all 82 files, with six Meshy models (CC BY
  4.0) and two figures of Mint's (CC0). In every join above that holds step 6 the folder is that commit's, file for file.
- **Every package built from the branches of steps 6, 7 and 8 so far holds the old clothes**, 0.2.46.0 the newest: not for installing. That one
  also closed by itself in the test where the console refuses shaders. The same test passed one build earlier on the same game, so it comes by
  chance; the crash session has it.
- **61 recordings**, until their licence is confirmed. They are left out of the package on main and in every join above.
- **Packages 0.2.7.0 and 0.2.8.0** crash at the start and still lie in Drive's folder "Ready to Install", beside 0.2.18.0. Never install them. Our
  tools may not move them: only Charlie can.

## Shared files to watch

- `main.gd`: steps 4b, 5, 5b, 6, 7 and 8. `player.gd`: 5, 6, 7 and 8. `hearthfen.gd`: 5, 5b, 9 and 10. `models.json`: 5, 5b, 8, 9 and 10.
- `save_game.gd`: 4b and 6. `curtain.gd`: 4b, 6 and 8. `coop.gd` and `friend_ring.gd`: 6 and 8. `hud.gd`: 5e, 6, 7 and 7a. `step_card.gd`: 6, 7
  and 7a. `pad.gd`: 4 and 6. `hearing.gd`: 2 and 6. `terrain_stream.gd`: 8, 9 and 10. `quest_places.gd`: 5b and 10. `xbox-native.yml`: 3 and 6.
  `sound.gd`: 2 and the subtitles.
- **Two sessions push to `loving-bohr-rwn9zy`.** Take commits from it by name, never the branch.

## Not in the order

- **Captions**, `friendly-bohr-p29tqq` at `c449e9466`: in package 2, after the caves. No media files.
- **The two-console check**, `eager-ritchie-ur8szf` at `35f6f5516`: only `.github/workflows/xbox-two-consoles.yml` and
  `xbox-native/tests/two_consoles*`.
- **`codex/visual-hearthfen-dusk`** makes a second Godot game in a folder `godot/`: never merge. **`codex/visual-hero-licence-clean`** starts the
  heroes' clothes a second time: `c6a478336` has done that. **`codex/visual-boss-weather`** changes `foe.gd`, and its `godot` check is red.
- **`intelligent-feynman-qapok4`: never merge.** It does not compile. Take files from it by name.
- `npc-rig-04` and `npc-rig-05`, web bodies for Ivo and Wenna: held. Godot refuses the files.

## Before a piece goes in

- [ ] Its head is the one in the table. If it moved, join and test again.
- [ ] On the joined copy the whole suite, `migration.mjs --check` and `export_data.mjs --check` pass.
- [ ] `git diff --name-only c6a478336 <joined commit> -- native-godot/art/heroes` lists nothing, or the folder is not there.
- [ ] Its rows in `migration.jsonl` and its lines under **Next** in the changelog are there.
- [ ] Afterwards: both `godot` jobs are green on main's new commit, and only then the next piece.

## Before a package goes onto the consoles

- [ ] Built from main by `xbox-native`, every job green, the seven console-like starts of step 3 among them.
- [ ] The pipeline's `xbox-two-consoles` check is green, "may it ship" included: an old journey opens, two games join, nothing held is inside.
- [ ] The way back is ready: the last good files under a number just above the new one. An older number is refused, and uninstalling deletes the
      journey.
- [ ] **Both consoles get the same package.**

## The web game

- **Nothing goes into `web/` on main while a package is being made.** It starts the web game's check: 40 jobs on all 20 machines, 85 and 104
  minutes the last two times. After PR 300 the crash fixes' own check could not start until somebody stopped it.
- **A web change that adds a source file under `web/src` must name it in `native-godot/migration.jsonl`.** Four did not, and main was red from
  03:08 to 06:25 UTC. 89 of the 110 `grok/` branches still open would do it again, and the queue that merges them does not look at `godot`.
- [#296](https://github.com/rj2cm24wg9-jpg/veyr/pull/296), voice, draft: it works in a browser page only, not in the Xbox app.
  [#88](https://github.com/rj2cm24wg9-jpg/veyr/pull/88): held, never merged.
- The old browser app on a Series X: `XBOX-AFTER-289.md`.
