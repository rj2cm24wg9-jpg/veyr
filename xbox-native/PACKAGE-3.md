# Package 3: what is still to be validated

Godot, Xbox first. State read from GitHub on 26 December 2026, 13:45 GMT. Written only as a record: nothing was built or uploaded for it.
Read the checks again before acting on this page.

**The gate is closed.** Package 3 is not validated. It is not to be uploaded or called ready until every line under "To do" is done.
The version to install stays 0.2.61.0. 0.2.68.0 and 0.2.70.0 are not to be installed.

## Where it stands

| What | Commit | State |
| --- | --- | --- |
| `main` | `3acbf4a96` | `godot` run 51954074612 **failed**, in the tests. `xbox-native` run 51954065683 (number 75) passed: signed package and all eight "like a console" jobs |
| Package 3's content, branch `claude/sleepy-gates-05ck02` | `23d40922c` | Not in `main`; joins it without a conflict. `godot` run 51954984036 **failed**, in another test than `main`. Its `xbox-native` jobs passed as far as they had finished: signed package and seven of eight "like a console"; crashes-in-play was still running |
| The same branch, earlier | `8ba9bec12` | `xbox-native` run number 70 passed. Later commits are not covered by it |

The package that run 75 made from `main` holds package 2 and small fixes since. It does **not** hold the core loop, building and
crafting, Cookie and Bram, or the dark caves, so its green console jobs say nothing about those.

## To do, in this order

1. **The page test.** `tests/net/page_tests.gd`, `_behind_a_menu`, on `main`: "a press that was meant for the row before it does
   nothing" (got Play together, want Write to friends) and "the D-pad can reach Play together". Owner: the two-console multiplayer
   session, alone.
2. **The saved-ground test**, on package 3's branch: `test_saved_ground`, `test_who_stood_in_their_own_pit_still_does`, "the hero is down in the
   pit". It passed in a whole run here of `86a0e5efb`, which holds the same code, so it may hang on timing; that is not shown.
   Related or not: `tests/tests.gd`, `test_leave_and_come_back`, "where the hero stood", failed once in a busy run and passed four times
   after. Both are about the place a hero wakes in after loading, so look at the cause before running again. Owner: the merger to name.
3. **`godot` green** on a fresh head that holds both fixes: tests, game files, and "the same game as the web one".
4. **Package 3's content on `main`**, by the one merger, and `godot` green on that very commit.
5. **`xbox-native` green on that same commit**: app and report screen, engine, game files, signed package, and all eight "like a
   console" jobs: plays, larger-picture-less-memory, loses-the-card, loses-it-at-the-start, loses-it-at-the-title, refuses-shaders,
   refuses-to-compute, crashes-in-play. The version is `0.2.<run number>.0`.
6. **That run's own package looked at**: version, signature, size and checksums; the pictures the jobs took; that the game file holds
   what the changelog says; no held voices or music; `ASSETS.md` and the credits complete.
7. **Saves**: one made by 0.2.61.0 loads in it with nothing lost.
8. **Known issues written down**, with the way back to 0.2.61.0.
9. Only then the upload, by the one uploader. After it, the console itself: a console report and a two-console game. None of the above
   is a test on a console.
