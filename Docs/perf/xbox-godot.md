# Godot on Xbox: what has been measured

Godot is the primary game, and the Xbox comes first. (The web build is only a fallback; its page is [`xbox.md`](xbox.md).)

**No number here was seen on a console, and no console reading has come in yet.** Draw calls, triangles, programs and memory
are counts: they hold for any graphics card. Times are those of the machine that measured (Linux, 2.3 GHz Xeon, a software
graphics card). They compare one version with another and show where time goes. They never say how fast a console is.

Measured on 26 December 2026. Series S and One play on the preset `performance` at 1920×1080, Series X on `balanced` at
2560×1440. Counts are taken at the preset's full detail: in play the game may make its picture smaller.

| In the tables | What it is |
| --- | --- |
| **Package 1** | Map, sound, crash fixes (`ee32a1a61`) and caves (`d34b22aae`) joined: the scripts of main `6be351df8` with the caves. Without the fixes for the controller, saves and playing together that also go into it. If the caves stay out, only their rows fall away, and the start is shorter |
| cheaper HUD | `f9f7e6d46`, on package 1 before the caves could be walked into (`cab853c23`) |
| new look | `claude/vibrant-mayer-bxok4k`, `e4434061c`, on the same |
| playing together | `claude/sharp-archimedes-g0u5b1`, `630f564bd` |
| speed | `claude/amazing-mendel-9nl1rm`, on playing together: counts at `f20e2510b`, times at `ed877bc8a` |
| new land | `claude/loving-bohr-rwn9zy`, `b64bd8812`, on playing together |

Every join was a throwaway copy.

## In short

1. **What is missing is a console's own numbers.** Three minutes of play and one file, next section.
2. **Digging in the copper hill makes one long frame at every blow**, 15 to 21 ms here. The speed branch, meant for package 2, brings
   it down to 4 and the world's start to a third. Most of that is one file, which also works on main by itself, see below. Digging in
   the grass, new with the caves, does not do this.
3. **Opening Credits stops the game for about a tenth of a second.** The cheaper HUD opens it in 10 ms. It also takes 11 to 16
   draw calls off play and 10 to 56 off the pages: Controls 121 to 65, Credits 59 to 14.
4. **The caves cost the village nothing.** Inside Moss Hollow it is 64 + 45 draw calls on S and One and 79 + 86 on X, half of the
   village's or less.
5. **The new look has 2.9 to 3.6 times the visible triangles on S and One, and 4 to 5.5 times on X**, in about as many draw calls.
   The grass alone is nearly half of them.
6. **"Scripts" in the speed corner is not the scripts' time** in package 1. The speed branch puts that right.

## What only a console can tell

1. "Options", "Picture", "Show frame rate": on. (In the version for playing together: "Settings", "Picture", "Show frame times".) The
   app type must be Game.
2. Play for three minutes: the village, some blows in the copper hill, Cookie's ring, Credits once.
3. Send `LocalState\logs\start.log` (Device Portal, File explorer), or a photo of the top right corner in each place with no menu
   open. The file has more: one line a minute, the size of the picture, and how long the start took. `start-1.log` is the start before.

Say which package it was. The numbers do not count if the file holds "has not answered for 5 seconds", "Cannot go on:" or "The
graphics driver refused the shader"; the Direct3D 12 lane wants that file.

| In the line | How to read it |
| --- | --- |
| middle frame | 16.7 ms is 60 frames a second |
| slowest 1%, worst, late | the hitches ("worst" and memory are in the file only) |
| graphics card | Over 15 ms for a second, and the game makes its picture smaller. **If it stays at 0.0, the picture never adapts.** Direct3D 12 can tell it: 19.0 ms with a software card (`xbox-native`, run 51910294340). Whether a console does is not known |
| scripts | **Not the scripts' time**, see below. The corner adds physics to it |
| draws | with the HUD's own |
| memory | of the 5 GB that a Game may use |

"Scripts" is the engine's `TIME_PROCESS`: the longest frame of the last second, taken after `RenderingServer.draw()` (Godot 4.8,
`main/main.cpp`, lines 5105 to 5186), so with drawing and waiting in it. In one drawn run here the line said 98.8 ms, while
the longest frame of the scripts themselves was 11.1 ms and the middle one 1.7. A console with a slow graphics card would look as if
its scripts were slow. The speed branch has a clock of its own for them (`e0fa9c8b7`). It also logs the longest late frames
of each minute, and what they were late with.

## What package 1 asks of the graphics card

The way to look that takes the most draw calls, of eight, once all land is there. Seen + for shadows, without the HUD.

| | Draw calls: S, One | X | Triangles, thousands: S, One | X |
| --- | --- | --- | --- | --- |
| Where a journey begins | 177 + 126 | 115 + 373 | 167 + 122 | 179 + 465 |
| The middle of the village | 174 + 119 | 123 + 418 | 180 + 140 | 204 + 539 |
| The village's south gate | 187 + 129 | 112 + 371 | 177 + 126 | 177 + 452 |
| The copper hill | 177 + 121 | 142 + 425 | 158 + 96 | 247 + 517 |
| Cookie's ring | 126 + 222 | 157 + 467 | 168 + 238 | 226 + 511 |
| Out in the hills | 220 + 75 | 217 + 263 | 190 + 83 | 224 + 322 |

On X, shadows are three quarters of the draw calls, in the hills a little over half. What is solid is drawn twice, first for its
depth, and counted once.

What each version asks for in these six places:

| | Draw calls: S, One | X | Triangles seen, thousands: S, One | X | For shadows: S, One | X | HUD, draw calls | Textures, buffers, MB: S, One | X |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Package 1** | 293 to 348 | 480 to 624 | 158 to 190 | 177 to 247 | 83 to 238 | 322 to 539 | 31 to 39 | 223 | 318 |
| with the cheaper HUD | the same | the same | the same | the same | the same | the same | **20 to 26** | 223 | 318 |
| with the new look | 283 to 361 | 414 to 640 | **536 to 601** | **917 to 992** | 81 to 278 | 293 to 809 | 32 to 40 | 245 | 341 |
| playing together | 282 to 332 | 447 to 592 | 163 to 195 | 192 to 295 | 93 to 247 | 298 to 645 | 31 to 39 | 237 | 333 |
| and speed | the same | the same | the same | the same | the same | the same | 31 to 39 | 240 | 336 |
| and the new land | 212 to 314 | 291 to 446 | 297 to 347 | 325 to 414 | **258 to 502** | **831 to 1,312** | 31 to 39 | 238 | 334 |

With quests, a bar of life and messages on the screen the HUD of package 1 takes up to 53 draw calls (cheaper HUD: 40), and Controls
takes 128 (65).

Whose they are at Cookie's ring, draw calls seen + for shadows, and triangles seen (thousands):

| Package 1 | S, One | X | | New look, S, One | Draw calls | Triangles seen |
| --- | --- | --- | --- | --- | --- | --- |
| The land | 38 + 35 | 64 + 90 | | Grass | 11 + 0 | 250 |
| 7 foes | 16 + 56 | 17 + 126 | | The land | 42 + 14 | 137 |
| 36 multimeshes of the village | 21 + 28 | 21 + 65 | | Trees and undergrowth | 15 + 4 | 88 |
| 32 single meshes of the village | 22 + 23 | 22 + 45 | | The village | 8 + 19 | 24 |
| The copper hill, out of sight | 0 + 27 | 0 + 43 | | 7 foes | 49 + 70 | 5 |

On X the grass is 451 of the new look's 917. The new land by itself is 353 (S, One) and 900 (X) thousand of the shadow triangles there,
in 4 and 8 draw calls.

## Programs made for the graphics card

A program that is missing when something is first drawn is a hitch. Before the curtain is gone, package 1 makes 16 for meshes, 29 for
surfaces (X: 42) and 4 for the HUD, and 31 (37) finer ones beside the picture. After it, all the way to Cookie, it makes no
program of the kind that is made while drawing. It does make one for the HUD when Controls is first opened, and one (X: two) for a
surface, which is new with the caves: on S and One it comes with the first blow in the grass.

The new look makes 50 for surfaces before the curtain is gone (X: 67) where package 1 makes 29 (42), and 39 (42) finer ones. After it,
all the way to Cookie, it makes the one for Controls and two finer ones beside the picture, so nothing waits for them.

## What holds the main thread

Not drawn, at 60 frames a second: the longest frame of each step in ms, middle of three runs (package 1: six). The middle frame is
0.4 to 3.4 ms everywhere, and all other steps stay under 17 ms. The machine was slower for the first three columns than for the last
three (one version, digging in the hill: 22 and 15), so compare within each half. "And speed" was timed later than its neighbours, on
a slower machine still: "playing together" then started in 600 ms, not 490.

| | Package 1 | cheaper HUD | new look | playing together | and speed | and the new land |
| --- | --- | --- | --- | --- | --- | --- |
| Digging in the copper hill, twelve blows | 21 | 20 | 20 | 15 | **4** | 15 |
| of its 320 frames, over 5 ms | 31 | 30 | 31 | 30 | **0** | 30 |
| Digging in the grass, twelve blows | 6 | | | | | |
| Walking into Moss Hollow | 10 | | | | | |
| Credits opens | 91 | **10** | 104 | 89 | 92 | 87 |
| The noticeboard opens | 14 | **7** | 19 | 12 | 12 | 12 |
| Options opens | 6 | 7 | 6 | 13 | 14 | 15 |
| The first knife made | 12 | 10 | 11 | 11 | 14 | 11 |
| The world is put together, once (five runs) | 640, before the caves 540 | 550 | 690 | 490 | **200** | 665 |

Where it goes: Credits, half of it in `hud.gd` `_text`, one label for every line, made anew each time. Digging, `dig_mesher.gd`
`build` and `dig_field.gd`.

**One file does most of it.** The speed branch's `dig_mesher.gd` was put, alone, into main `1a765b4f7` and into package 1 with its
caves; old and new file in turn, three runs each:

| Longest frame, ms | Main | with the file | Package 1 with the caves | with the file |
| --- | --- | --- | --- | --- |
| Digging in the copper hill | 19 | **8** | 23 | **10** |
| of its 320 frames, over 8.3 ms | 30 | 0 | 30 | 5 |
| The world is put together | 540 | **240** | 690 | **330** |

The rock is the same to the last bit: 164 chunks of the hill and of the land over the caves, untouched and dug, 75,000 vertices. On
main with the file, all 26 parts of `tests/run.sh` pass, the sound part in a run of its own. The file already holds what the caves
added to it, so where the two meet in a join, the speed branch's side is the right one, whole.

**Threads that share one object hold each other up.** At the start, worker threads and the main thread shape the copper hill's 48
chunks through one shared `DigField`: 1,120 ms of work over all threads, against 165 ms when one thread does it alone. The likely
reason is that the engine counts who holds a shared object, and every call on it changes that count. In a bare test, 400,000 calls a
thread through one object took 41 ms with one thread, 368 with two and 652 with four; with an object each, 33, 71 and 309. Giving
each job a copy (`j.rock = field.still()`) took the speed branch's start from 780 ms to 440; the branch does so now, and with its
faster shaper it is at 200. The land's jobs and the caves' read one shared object too; what that costs there has not been measured.

## The first start is slower than the next

Windows, software graphics card, small windows, packages 0.2.18.0 and 0.2.24.0:

| Seconds | first start (10) | second start (4) |
| --- | --- | --- |
| Starting the renderer | 2.6 to 3.4 | 0.7 to 0.8 |
| Opening the first screen | 5.5 to 6.4 | 2.1 to 2.7 |
| In all, to "Running" | 10.2 to 11.2 | 4.6 to 5.2 |

In the test of updating the same step was 63.5 s first and 56.7 s second: about as much is lost, 5 to 7 s. After an update the
renderer starts fast (0.7 s). Two logs of first starts name the shaders that were missing: 62 while the renderer started, 8 and 16
with the first screen. So shaders explain about 2 of the seconds. Godot can bake them into the package, but for Direct3D 12 only from
the Windows editor and
[not with `--headless`](https://docs.godotengine.org/en/stable/tutorials/performance/pipeline_compilations.html#shader-baker). The
`game` job of `xbox-native.yml` exports on Linux with `--headless`, and `shader_baker/enabled` is off.

## Who needs what

| | |
| --- | --- |
| Integration | Speed is for package 2. In that join: its `dig_mesher.gd` whole. Its late-frame log (`e0fa9c8b7`) makes a console test tell far more. By itself it meets main `7f5fd35f9` in `curtain.gd` only, tests and changelog aside |
| Graphics | The grass is the first place to save. On S and One the new look has more than twice the visible triangles that package 1 has on X |
| Mining | The first blow in the grass makes a program that could be made behind the curtain. The new land brings 1.4 to 3.2 times the shadow triangles. If making land is slow, try giving each job its own copy of what it reads |
| TV HUD and menus | On the line for playing together, opening Settings takes twice as long as on main's |
| Build pipeline | Baking shaders needs a Windows job with a screen |
| Direct3D 12 | The first console log shows whether "graphics card" is above 0.0 there too |

## Doing it again

[`native-godot/tests/perf/measure/one_console.gd`](../../native-godot/tests/perf/measure/one_console.gd) plays the beginning of the
game by itself, on any branch that has it. It says so if a step did not really happen, and never touches a player's save.

```sh
scene=res://tests/perf/measure/one_console.tscn
"$GODOT" --headless --path native-godot --fixed-fps 60 $scene                     # what holds the main thread
"$GODOT" --headless --path native-godot --fixed-fps 60 $scene -- what=start       # only the start; do it several times
"$GODOT" --headless --path native-godot --fixed-fps 60 $scene -- what=functions   # and in which functions
xvfb-run -a "$GODOT" --path native-godot --fixed-fps 60 $scene                    # programs, textures, draw calls
xvfb-run -a -s "-screen 0 2560x1440x24" "$GODOT" --path native-godot --fixed-fps 60 $scene -- what=places preset=balanced size=2560x1440
xvfb-run -a "$GODOT" --path native-godot --fixed-fps 60 $scene -- what=who        # whose they are
```
