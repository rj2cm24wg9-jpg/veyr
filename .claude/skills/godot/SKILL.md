---
name: godot
description: Use when changing anything in native-godot/ - scripts, scenes, shaders, data, screens, sound - or when the Godot game has to be run, tested, seen in a picture, played with a pretend controller or measured, or when code is brought over from the web game.
---

# Working on the game (Godot 4.8, Xbox first)

`native-godot/ARCHITECTURE.md` has the rules of the house, `native-godot/MIGRATION.md` what came over from the web game. Read the
first before your first change, ask the second before you build: `node native-godot/tools/migration.mjs find <words>`.

## Set up, once in a session

```sh
export GODOT="$(native-godot/tools/engine.sh)"                    # fetched and checked the first time, then kept
export XDG_DATA_HOME="$(mktemp -d)"                               # a user folder of your own: saves and settings go there
"$GODOT" --headless --path native-godot --import                  # half a minute the first time
```

Import again after a new file with `class_name`, a new asset, or a merge. Without it Godot says `Identifier "X" not declared`.

## Test

```sh
one() { "$GODOT" --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- "$@"; }
one tests/core/test_systems.gd                                    # one file, seconds
one tests/core/test_systems.gd test_every_system_loads            # one test in it
native-godot/tests/run.sh                                         # everything, about 80 seconds on 4 processors: once, before a push
```

- Older areas are scenes: `"$GODOT" --headless --fixed-fps 60 --path native-godot res://tests/net/net_tests.tscn`.
- A new test is a file `tests/<area>/test_<what>.gd` that `extends Suite`. Every `test_` method runs; one that checks nothing
  fails. `check`, `same`, `near`, `frames(n)`, `press`, `tap`, `axis`, and `start()` / `stop(m)` for the whole game are in
  `tests/suite.gd`. Play it through the controller, as the player does: `await tap(JOY_BUTTON_X)`.
- Any `SCRIPT ERROR` or `ERROR` line fails the run, even when every check held.
- What came from the web game is compared with the web game's own table or function, not with a number you typed.

## See it

```sh
sudo -n true 2>/dev/null; apt-get install -y xvfb mesa-vulkan-drivers >/dev/null    # a software graphics card, if there is none
xvfb-run -a "$GODOT" --path native-godot res://tests/shots.tscn -- /absolute/folder  # the game's own pictures, several minutes
```

Look at the pictures yourself, next to one of the web game (skill `playwright-gameplay-test`). For your own subject copy
`tests/story/shots/`: a small scene that sets the camera and saves. The software card is slow: few pictures, in the background.
It gives draw calls and triangles, which are true on any machine. **Its times mean nothing.** Frame rates come from a named
console or graphics card only: `Perf.line()` writes one a minute into the log, and Settings has a meter.

## What bites

| You see | Because |
| --- | --- |
| `5 / 2` is 2 | Whole numbers divide whole. Write `5.0 / 2` |
| An id or count from a table is not found, `[1].has(1.0)` is false | Every number from JSON is a decimal. `int()` it once, on the way in |
| `str(3.0)` is `"3.0"` | For a text or a key: `str(int(x))` |
| A variable changed inside a `func():` stays as it was outside | A lambda copies plain values. Use an array, a dictionary or a member |
| Equal rows change places in `sort_custom` | It is not stable. Compare the place in the list last |
| `if list:` is false for an empty list | Unlike in TypeScript. Say `== null` or `is_empty()` |
| Two positions are not quite the same | `Vector3` holds single precision. Compare with `is_equal_approx` |
| A place is on the wrong side of the village | Two directions are in use, see `MIGRATION.md` |
| A hitch in play | `load()`, `instantiate()` or a new material in a frame. Preload, or take it from `Spare` |
| Works in the editor, missing on the console | `export_presets.cfg` leaves it out, or its name differs in capitals |

Commit the `.uid` beside every new script and the `.import` beside every new asset; never `.godot/`.

## Bringing something over

`MIGRATION.md` lists more of these differences and the ways over. In short: tables by `tools/export_data.mjs`, rules into `Realm`,
the web's own numbers, no second version beside the first, and the row changed when it is done.

## Before you push

1. Your test failed before the change and passes after it.
2. You have seen it in a picture of the running game, at the size a television shows.
3. `native-godot/tests/run.sh`, `migration.mjs --check` and, when a table changed, `export_data.mjs --check` pass.
4. A line under **Next** in `native-godot/CHANGELOG.md`, new models and sounds in `native-godot/ASSETS.md`.
5. The report says what matches the web game, what differs and why, what is missing. Xbox is only claimed when it was seen there.
