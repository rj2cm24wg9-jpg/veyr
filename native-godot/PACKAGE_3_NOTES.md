# What package 3 still needs (notes on this branch only, not for main)

Looked at on 26 Dec 2026, 13:55 GMT. Lane 6 merges and packages; the Drive release session uploads. Nothing here was seen on a console.

| | State |
| --- | --- |
| Candidate | `claude/sleepy-gates-05ck02` `974752bb7`. Holds all of main `3acbf4a96` |
| Signed build | `xbox-native` run 80, 51956468080, is green on it (0.2.80.0). Not yet tried on Windows or checked by this branch |

Still needed:

1. The core loop's newest head `6c2b0ba11` (the day goes round, the bell's later tolls, steadier tests). It meets the candidate in
   `CREDITS.md`, `ASSETS.md`, `CHANGELOG.md`, `data/models.json` and `scripts/main.gd`.
2. A signed build of the final head, then on that very file: SHA-256, the 19 game checks, no held recording inside.
3. The Windows trial: an update from 0.2.61.0 with its save, and the way back.
4. The complete set in Drive by the one uploader.
5. A look on a named Xbox: start, one journey, one save, two consoles.

Not in the candidate: Hearthfen's own land. Lane 1 (`claude/loving-bohr-rwn9zy`) is joining it. This branch shows it with the core loop.

When the land and the core loop meet:

- `scripts/story/quest_places.gd`: no blocks for the Kingsbridge, the land has its own. Keep the core loop's hives, hearth, shrine, camp.
- `scripts/world/hearthfen.gd`: no road slabs, no `_lookout`, no `_forest`. Keep the core loop's bell and walking people.
- `data/models.json`: both lists. `data/coverage.json`: written anew by `tools/export_data.mjs`.
- `scripts/story/quest_book.gd`: `WHERE` goes; the live game's own words are true again.
- `scripts/world/land_marks.gd`: lane 1's later version (the far hills on a plain desktop).
- Tests: lane 1's `open_land.gd`, `page_tests.gd`, `test_smooth_ground.gd`; the prospector's pick in `join_tests.gd`; in
  `test_pad_drops.gd` the hero waits for the ground.
- `net_tests.gd` `_foes` failed once in five runs here: the guest is put beside a cave's mouth. Lane 1's version stands them on the other side.
