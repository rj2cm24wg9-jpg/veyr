# Package 3: what is still to be validated

> Out of date since 26 December 2026, 17:00 UTC: package 3 is in `main`. Kept as the record of that afternoon.

Godot, Xbox first. State read from GitHub on 26 December 2026, 14:25 GMT. Written only as a record: nothing was built or uploaded for it.
Read the checks again before acting on this page.

**The gate is closed.** Package 3 is not validated. It is not to be uploaded or called ready until every line under "To do" is done.
The version to install stays 0.2.61.0. 0.2.68.0 and 0.2.70.0 are not to be installed.

## Where it stands

| What | Commit | State |
| --- | --- | --- |
| `main` | `3acbf4a96` | `godot` run 51954074612 **failed**, in the page test. `xbox-native` run number 75 passed, but this commit does not hold package 3's content |
| Package 3's content, branch `claude/sleepy-gates-05ck02` | `2c858dc32` | Not in `main`. `godot` run 51958169338 and `xbox-native` run 51958169405 (number 82) both passed, with all eight "like a console" jobs |

## To do, in this order

1. Done on package 3's branch, not on `main`: **the page test**, `tests/net/page_tests.gd`, `_behind_a_menu`.
2. Done on package 3's branch: **the saved-ground test**, `test_who_stood_in_their_own_pit_still_does`. Not explained: `tests/tests.gd`,
   `test_leave_and_come_back`, "where the hero stood", failed once in a busy run and not again.
3. **`godot` green** on the commit of `main` that holds both fixes: tests, game files, and "the same game as the web one".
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
