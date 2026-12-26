# Package 3: what is still to be validated

Godot, Xbox first. State read from GitHub on 26 December 2026, 13:35 GMT. Written only as a record: nothing was built or uploaded for it.
Read the checks again before acting on this page.

**The gate is closed.** Package 3 is not validated. It is not to be uploaded or called ready until every line under "To do" is done.
The version to install stays 0.2.61.0. 0.2.68.0 and 0.2.70.0 are not to be installed.

## Where it stands

| What | Commit | State |
| --- | --- | --- |
| `main` | `3acbf4a96` | `godot` run 51954074612 **failed**, in the tests. `xbox-native` run 51954065683 (number 75) passed: signed package and all eight "like a console" jobs |
| Package 3's content, branch `claude/sleepy-gates-05ck02` | `23d40922c` | Not in `main`; joins it without a conflict. Its test and game-file jobs were still running |
| The same branch, earlier | `8ba9bec12` | `xbox-native` run number 70 passed. Later commits are not covered by it |

The package that run 75 made from `main` holds package 2 and small fixes since. It does **not** hold the core loop, building and
crafting, Cookie and Bram, or the dark caves, so its green console jobs say nothing about those.

## To do, in this order

1. **The page test.** `tests/net/page_tests.gd`, `_behind_a_menu`, on `main`: "a press that was meant for the row before it does
   nothing" (got Play together, want Write to friends) and "the D-pad can reach Play together". Owner: the two-console multiplayer
   session, alone.
2. **`godot` green** on a fresh head that holds the fix: tests, game files, and "the same game as the web one".
3. **Package 3's content on `main`**, by the one merger, and `godot` green on that very commit.
4. **`xbox-native` green on that same commit**: app and report screen, engine, game files, signed package, and all eight "like a
   console" jobs: plays, larger-picture-less-memory, loses-the-card, loses-it-at-the-start, loses-it-at-the-title, refuses-shaders,
   refuses-to-compute, crashes-in-play. The version is `0.2.<run number>.0`.
5. **That run's own package looked at**: version, signature, size and checksums; the pictures the jobs took; that the game file holds
   what the changelog says; no held voices or music; `ASSETS.md` and the credits complete.
6. **Saves**: one made by 0.2.61.0 loads in it with nothing lost.
7. **Known issues written down**, with the way back to 0.2.61.0.
8. Only then the upload, by the one uploader. After it, the console itself: a console report and a two-console game. None of the above
   is a test on a console.
