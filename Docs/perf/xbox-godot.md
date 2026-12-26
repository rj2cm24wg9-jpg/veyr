# Godot on Xbox: what has been measured

Godot is the primary game, and the Xbox comes first. (The web build is only a fallback; its page is [`xbox.md`](xbox.md).)

**No number here was seen on a console, and no console reading has come in yet.** Draw calls, triangles, programs and memory
are counts: they hold for any graphics card. Times are those of the machine that measured (Linux, 2.3 GHz Xeon, a software
graphics card). They compare one version with another and show where time goes. They never say how fast a console is.

Measured on 26 December 2026 on `01e75d7db` (0.2.29.0), the line the next package is built from, unless a column names
another commit. Series S and One play on the preset `performance` at 1920×1080, Series X on `balanced` at 2560×1440.

## What only a console can tell

1. Options, Picture, "Show frame times": on. The app type must be Game.
2. Play for more than two minutes: the village, some blows in the copper hill, Cookie's ring.
3. Send a photo of the top right corner in each place, or `LocalState\logs\start.log` (Device Portal, File explorer): it gets
   one line a minute with the same numbers, and says how long the start took. `start-1.log` is the start before.

| In the line | How to read it |
| --- | --- |
| middle frame | 16.7 ms is 60 frames a second |
| slowest 1%, worst, late | the hitches |
| graphics card | Over 15 ms for a second, and the game makes its picture smaller. **If it stays at 0.0, the picture never adapts.** No log from Direct3D 12 has shown it above 0.0 yet |
| scripts | **Not the scripts' time**, see below |
| memory | of the 5 GB that a Game may use |

"Scripts" is the engine's `TIME_PROCESS`: the longest frame of the last second, taken after `RenderingServer.draw()` (Godot 4.8,
`main/main.cpp`, lines 5105 to 5186), so with drawing and waiting in it. In one drawn run here the line said "scripts 98.8 ms"
while a clock from the first `_process` to `frame_pre_draw` said 1.7 ms. A console with a slow graphics card would look as if
its scripts were slow.

## What each place asks of the graphics card

The heaviest of eight ways to look, once all land is there. Seen + for shadows. The right half is the same line with the new
land of `claude/loving-bohr-rwn9zy` (`b64bd8812`) joined in, in a throwaway copy.

| Draw calls | S, One | X | new land: S, One | new land: X |
| --- | --- | --- | --- | --- |
| Where a journey begins | 174 + 121 | 112 + 354 | 159 + 70 | 174 + 144 |
| The middle of the village | 171 + 114 | 120 + 398 | 155 + 92 | 86 + 243 |
| The village's south gate | 184 + 124 | 233 + 237 | 165 + 70 | 180 + 141 |
| The copper hill | 174 + 116 | 141 + 405 | 172 + 142 | 182 + 264 |
| Cookie's ring | 120 + 212 | 146 + 446 | 130 + 132 | 136 + 288 |
| Out in the hills | 219 + 82 | 211 + 237 | 174 + 38 | 175 + 116 |

| Triangles, thousands | S, One | X | new land: S, One | new land: X |
| --- | --- | --- | --- | --- |
| Where a journey begins | 161 + 126 | 192 + 488 | 304 + 329 | 394 + 829 |
| The middle of the village | 171 + 135 | 217 + 548 | 339 + 423 | 325 + 1116 |
| The village's south gate | 171 + 132 | 273 + 275 | 308 + 330 | 385 + 808 |
| The copper hill | 149 + 101 | 267 + 601 | 295 + 306 | 374 + 846 |
| Cookie's ring | 166 + 221 | 231 + 500 | 321 + 480 | 379 + 1243 |
| Out in the hills | 209 + 109 | 217 + 318 | 277 + 241 | 341 + 835 |

The HUD adds 31 to 51 draw calls in play, 25 to 65 on most pages and 121 on Controls. Textures and buffers hold 237 MB on
S and One and 334 MB on X, no more than 3 MB more with the new land. The whole game took 632 to 696 MB in the Windows runs
(small windows).

Whose they are at Cookie's ring, the heaviest place, draw calls seen + for shadows:

| | S, One | X |
| --- | --- | --- |
| 7 foes | 25 + 56 | 25 + 126 |
| The land (`TerrainStream`) | 38 + 35 | 64 + 90 |
| 36 multimeshes of the village | 21 + 28 | 21 + 65 |
| 32 single meshes of the village | 22 + 23 | 22 + 45 |
| The copper hill (`DigSite`), out of sight | 0 + 27 | 0 + 43 |
| 13 things to gather | 5 + 11 | 5 + 28 |
| 8 villagers | 8 + 10 | 8 + 17 |

With the new land, `TerrainStream` alone is 353,000 (S, One) and 900,000 (X) of the shadow triangles, in 4 and 8 draw calls.

## Programs made for the graphics card

A program that is missing when something is first drawn is a hitch. Before the curtain is gone the game makes 13 for meshes, 40
for surfaces (X: 56) and 4 for the HUD, and 36 (42) finer ones beside the picture. After it, all the way to Cookie: one for the
HUD when Controls is first opened, and two finer ones beside the picture. None of the kind that is made while drawing.

## What holds the main thread

Not drawn, at 60 frames a second, the longest frame of each step in ms, middle of three runs. All other steps stay at 8 ms or
less, and the middle frame is 1.0 to 2.6 ms everywhere. The second column's branch rests on a slightly older line.

| | 0.2.29.0 | `claude/amazing-mendel-9nl1rm` (`49d21030a`) | with the new land |
| --- | --- | --- | --- |
| The world is put together, once | 500 | 530 | 560 |
| The first frame of the world, behind the curtain | 8.4 | 2.9 | 17.1 |
| Credits opens | 77 | 75 | 81 |
| Digging, twelve blows | 15.6 | **5.9** | 17.1 |
| of its 312 frames, over 5 ms | 30 | **1** | 30 |
| Options opens | 12.0 | 10.5 | 13.8 |
| The noticeboard opens | 11.3 | 9.8 | 12.0 |
| The first flint | 9.3 | 9.2 | 9.1 |
| The first knife made | 8.1 | 7.4 | 10.1 |

Where it goes: Credits, half of it in `hud.gd` `_text`, one label for every line, made anew each time. Options, `hud.gd` `open` and
`settings_page.gd` `draw_page`. Digging, `dig_mesher.gd` `build` and `dig_field.gd`.

## The first start is twice as long as the next

Windows, software graphics card, packages 0.2.18.0 and 0.2.24.0, 14 starts:

| Seconds | first start (10) | second start (4) |
| --- | --- | --- |
| Starting the renderer | 2.6 to 3.4 | 0.7 to 0.8 |
| Opening the first screen | 5.5 to 6.4 | 2.1 to 2.7 |
| In all, to "Running" | 10.2 to 11.2 | 4.6 to 5.2 |

That fits shaders being compiled: the logs of two first starts name 70 and 78 that were missing, 62 of them before the first
screen. An update of the package keeps the fast start of the renderer. Godot can bake them into the package, but for
Direct3D 12 only from the Windows editor and
[not with `--headless`](https://docs.godotengine.org/en/stable/tutorials/performance/pipeline_compilations.html#shader-baker). The
`game` job of `xbox-native.yml` exports on Linux with `--headless`, and `shader_baker/enabled` is off.

## Who needs what

| | |
| --- | --- |
| Whoever joins the new land | Git reports no conflict, but the game then has a script error: `village_sound.gd` line 88 asks for `world.lookout`, which the land took away. The village's fires stay silent, and every test run fails on that line. The land brings 1.4 to 3.1 times the shadow triangles, and fewer draw calls everywhere but at the copper hill on S and One |
| Xbox optimisation | "Scripts" in `perf.gd` needs the split above. The digging fix holds: keep it. On X, shadows are about 70% of all draw calls in four of the six places and half in the other two |
| TV HUD and menus | Credits, Options, the noticeboard; 121 draw calls and a new program on Controls |
| Build pipeline | Baking shaders needs a Windows job with a screen |
| Direct3D 12 | The first console log shows whether "graphics card" is ever above 0.0 |

## Doing it again

[`native-godot/tests/perf/measure/one_console.gd`](../../native-godot/tests/perf/measure/one_console.gd) plays the beginning of the
game by itself, on any branch that has it. It says so if a step did not really happen, and never touches a player's save.

```sh
scene=res://tests/perf/measure/one_console.tscn
"$GODOT" --headless --path native-godot --fixed-fps 60 $scene                     # what holds the main thread
"$GODOT" --headless --path native-godot --fixed-fps 60 $scene -- what=functions   # and in which functions
xvfb-run -a "$GODOT" --path native-godot --fixed-fps 60 $scene                    # programs, textures, draw calls
xvfb-run -a -s "-screen 0 2560x1440x24" "$GODOT" --path native-godot --fixed-fps 60 $scene -- what=places preset=balanced size=2560x1440
xvfb-run -a "$GODOT" --path native-godot --fixed-fps 60 $scene -- what=who        # whose they are
```
