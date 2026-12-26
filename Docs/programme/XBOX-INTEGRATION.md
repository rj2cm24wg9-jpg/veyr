# Godot for Xbox: what goes into main, and in which order

**Godot is the main game, Xbox first. The web game is backup and reference (Charlie, 25 December 2026).** This page is kept by the
integration lane: the order, the conflicts, the checks. That lane changes no game file, and it has merged and packaged nothing.

Measured 26 December 2026, 06:10 UTC, with main at `1d9553fa3`. Branches move: compare the heads before relying on a line.

## In short

- **Main's `godot` check has been red since 03:08 UTC.** Step 1 makes it green.
- **Main's own package, 0.2.33.0, must not be installed.** The shipping check refuses it: a game started the normal way has no music,
  wind or fire, and main does not yet try the start on which the console lost its graphics card. Steps 2 and 3 are the cures.
- **Steps 1 to 4 are ready.** In our checks two games join and play together with them, as they do with 0.2.18.0. Step 5 makes playing
  together better, and waits for the heroes' new clothes.
- **Nobody is named to put pieces into main.** `CLAUDE.md` gives it to lane 6, and since 26 December lane 6's session has multiplayer only.
  It waits for Charlie's word.

## The order

One piece at a time, each on main as it is then, and the next one only when `godot` is green on that very commit.

| | Piece | Branch, `claude/` | Commit | What the player gets | State |
| --- | --- | --- | --- | --- | --- |
| 1 | Map: names four new web files | `inspiring-carson-3zu971` | `c416cd441` | Nothing: main is green again | **Ready** |
| 2 | Sound | `great-heisenberg-2wyst2` | `30702cf20` | Hearthfen is heard in a game started the normal way, birds and rain too | **Ready** |
| 3 | Crash fixes | `sleepy-gates-05ck02` | `e6b49fb89` | The light stays when the console refuses an effect; 2560 x 1440 on a Series X | **Ready** |
| 4 | Caves | `sharp-ritchie-gqzoaf` | `cab853c23` | Nothing yet: no way in from the running game | **Ready** |
| | **Package 1** | | | **The first one to try on both consoles** | |
| 5 | Playing together, and the heroes | `sharp-archimedes-g0u5b1` | `01e75d7db` | The host is asked before anybody comes in; a friend never stands still for seconds; the five people in their armour | **Waits for the clothes** |
| 6 | A test of HUD and menus | `godot-hud-joined-17982312583544` | `d8e8f5829` | Nothing: a test | With step 5, which it holds |
| 7 | Speed | `amazing-mendel-9nl1rm` | `49d21030a` | No stop when a friend comes in or goes; digging does not make frames late | After step 5: it holds the clothes too |
| | **Package 2** | | | | |
| 8 | Hearthfen's look | `vibrant-mayer-bxok4k` | `fa2abfc97` | The web game's village house for house, its ground, trees, sky and hours | Ready **without its `web/` part** |
| 9 | Hearthfen's land | `loving-bohr-rwn9zy` | `b64bd8812` | The web game's hills, rivers, roads and castle front | **Not ready:** it breaks the caves |

- What the player gets is in each lane's own words. None of it has been seen on a console.
- Step 3's own package, 0.2.38.0, is main with the crash fixes. All its eleven jobs pass, but it lacks step 2, so it is silent too.
- Step 8 holds none of the clothes, so it need not wait for step 5. It brings ten new shaders, and a console can refuse a shader. So it comes
  after package 1 has been seen on a console: then we know what a fault belongs to.

## What was tried

Every join was made on a local copy, with nothing pushed. "Whole suite" is `native-godot/tests/run.sh`. The map check and the table
check pass on every one of them.

| Join | Conflicts | Whole suite |
| --- | --- | --- |
| main, steps 1 to 4 | none | passes: 10,480 checks |
| main, steps 1 to 4 and 8 | 1 file | passes: 33,760 checks |
| main, steps 1 to 7 | 3 files | passes: 11,398 checks |
| main, steps 1 to 8 | 5 files | passes: 34,678 checks |
| main, steps 1 to 7 and 9 | 3 files, none of them step 9's | **fails** in four parts |

**Why step 9 fails, although nothing conflicts:** `cave_land.gd:43` reads `LIMIT`, which the land no longer has (`BOUNDS` took its place),
and `tests/caves/open_land.gd:5` makes a `BOUNDS` of its own, which the land now has already. Steps 7 and 9 also disturb each other: in 4 of
12 runs the hero did not sink into the hole they had just dug (`test_way_out_of_a_pit`), and in none of 8 with either step alone. With
step 8 the land conflicts in `hearthfen.gd`, `terrain_stream.gd` and `models.json`.

**Three reds come by chance, on main's code too.** Look here before anybody looks for a fault in their own piece:

| Red | Why | Cure |
| --- | --- | --- |
| "resources still in use at exit" | The game closed before the mixer had let go of a sound | Step 2 |
| "and the tunnel can be walked", limit 4.0 m | The clock runs ahead of the threads that draw the rock: 4.1 to 6.0 m on main in eight runs | Step 4 |
| "and the host's word agrees", `net_tests` | On a slow machine the host refuses one swing and gives the guest its rock again. The game then says `mended`, and the test waits for `same`. Seen on two of 39 runs on GitHub | None yet: the multiplayer lane's |

## The conflicts, and how they were settled

- `migration.jsonl`, steps 1 and 5: only the text `gap` of the row `settings-pad`. The map's session is moving its sentence to the row
  `settings-pages`; after that it joins by itself.
- `migration.jsonl`, steps 1 and 8: `diff` in six rows. Keep step 8's list, which leaves out what it has put right, and step 1's
  `"notes": "silent"` on what stays.
- `tests/heard/heard.gd`, steps 2 and 5, in `test_menus_and_volumes`: keep the sound lane's line about what a slider is heard by, and
  the multiplayer lane's volumes of 0.4 and 0.5.
- `CHANGELOG.md`, `ASSETS.md` and `Docs/art/ASSET_REGISTER.csv`: keep both sides' lines. The heading 0.2.29.0 in step 5 names a package that
  was never finished: give it the number of the package that is really built.

## Held

- **The heroes' tunic, trousers and boots, and Aldric's beard** ("Hold those clothes", Charlie, 26 December). They are baked into
  `native-godot/art/heroes`, which comes with steps 5, 6 and 7 and is not on main. Every push to main builds a package, so step 5 goes in
  only with the replacement, which the character lane is making. Packages built from those branches hold them, 0.2.24.0, 0.2.35.0 and
  0.2.37.0 among them: not for installing.
- **61 recordings**, until their licence is confirmed. They are left out of the package on main and in every join above.
- **Packages 0.2.7.0 and 0.2.8.0** crash at the start and still lie in Drive's folder "Ready to Install", beside the good 0.2.18.0. Never
  install them. Our tools may not move them: only Charlie can.
- **The `web/` part of step 8**: 23 foe bodies for the web game, 48 source files. It is web work, so it needs Charlie's word.

## Shared files to watch

- **Two sessions work on `loving-bohr-rwn9zy`.** One of them is writing the next part of the running game there, from a local copy that
  already holds step 5: pushing it brings the held clothes onto that branch.
- That part rewrites `main.gd` and takes `player.gd` out of the running game. Step 5 changes both. It goes in after step 5.
- `hearthfen.gd`: steps 8 and 9. `terrain_stream.gd`: steps 7, 8 and 9. `sound.gd`: step 2 and the subtitles.

## Not in the order yet

- **Subtitles**, `friendly-bohr-p29tqq` at `3251764e8`: eight Godot files, after step 5, joined by row in `migration.jsonl`. Its 24 web
  files stay out.
- **The two-console check**, `eager-ritchie-ur8szf` at `9c4693b1d`: only `.github/workflows/xbox-two-consoles.yml` and
  `xbox-native/tests/two_consoles*`. The rest of the branch is the browser app, and conflicts in `.gitignore`.
- **`intelligent-feynman-qapok4`: never merge.** It does not compile. Take files from it by name.

## Before a piece goes in

- [ ] Its head is the one in the table. If it moved, join and test again.
- [ ] On the joined copy the whole suite, `migration.mjs --check` and `export_data.mjs --check` pass.
- [ ] `git ls-tree -r --name-only <commit> native-godot/art/heroes` lists nothing, or the replaced clothes.
- [ ] Its rows in `migration.jsonl` and its lines under **Next** in the changelog are there.
- [ ] Afterwards: both `godot` jobs are green on main's new commit, and only then the next piece.

## Before a package goes onto the consoles

- [ ] Built from main by `xbox-native`, every job green, the seven console-like starts of step 3 among them.
- [ ] The pipeline's `xbox-two-consoles` check is green, "may it ship" included: an old journey opens, two games join, nothing held is
      inside.
- [ ] The way back is ready: the last good files under a number just above the new one. An older number is refused, and uninstalling
      deletes the journey.
- [ ] **Both consoles get the same package**, and Charlie has said that it may go to Drive.

## The web game

- **A web change that adds a source file under `web/src` must name it in `native-godot/migration.jsonl`.** Four did not, which is why main
  is red. 89 of the 110 `grok/` branches still open would do it again. The queue that merges them does not look at `godot`.
- [#296](https://github.com/rj2cm24wg9-jpg/veyr/pull/296), voice, draft: it works in a browser page only, not in the Xbox app. Both its
  `godot` jobs are red. [#88](https://github.com/rj2cm24wg9-jpg/veyr/pull/88): held, never merged.
- `npc-rig-04` and `npc-rig-05`, bodies for Ivo and Wenna: held. In the Godot game they change two table fields that no script reads.
- The other web branches of 25 December are there to be read when the same thing is made in Godot, not to be merged.
- The old browser app on a Series X: `XBOX-AFTER-289.md`.
