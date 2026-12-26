# Xbox performance profile: the web fallback

**Godot is the primary game, and the Xbox comes first: its numbers are in [`xbox-godot.md`](xbox-godot.md).** This page is
about the web build in Xbox mode, which is kept as a fallback and gets no new work.

Xbox mode runs the same web build. Series X is the main target, Series S and Xbox One second. **Nothing here has been
measured on a console**: the counts come from Chromium's software renderer at 1920×1080, which says what is drawn and
held, never how fast.

## Starting settings per console

| | Series X | Series S | One / One S |
| --- | --- | --- | --- |
| Preset | High | Medium | Low, 85% resolution, adaptive |
| Frame cap | up to 60 | up to 60 | 30 |
| World pixels, at most | 2560×1440 | 1920×1080 | 1600×900 |
| View distance | 200 m | 150 m | 95 m |
| Shadows | far, second close map | near | off |
| Grass | full (60 m) | light (40 m) | none |
| Ambient shade, reflections, shafts | on | off | off |
| Crowd (people a village) | 24 | 16 | 6 |
| Fire lights lit | 6 | 4 | 3 |

The pixel ceiling holds whichever preset the player picks (`web/src/input/xboxProfile.ts`). Particle pools are a fixed
size on every device.

## Budgets the overlay checks

| | Series X | Series S | One |
| --- | --- | --- | --- |
| Draw calls | 900 | 600 | 300 |
| Triangles | 2.5 M | 1.2 M | 600 k |
| Textures (scene, without render targets) | 1024 MB | 640 MB | 384 MB |
| Geometry | 256 MB | 192 MB | 128 MB |
| JS heap | 1024 MB | 768 MB | 512 MB |

These are targets to be corrected by console readings, not limits the game enforces.

## Memory in Dev Mode

Microsoft gives a UWP Game 5 GB in the foreground and an App 1 GB, and allocations fail past it
([system resources](https://learn.microsoft.com/en-us/windows/uwp/xbox-apps/system-resource-allocation)). It publishes
no limit for Edge or WebView2 on the console, so a packaged build must be marked as a Game and the budgets above stay
well under both.

## Reading it on a console

Add `?diag=1` to the address (`?diag=0` turns it off; Settings has the same switch). `?diag=pin` also stops the game
lowering the preset by itself for that visit. The overlay shows frames per second and frame times, calls and triangles by
pass, canvas size, texture and geometry memory, zones built and loading, the graphics chip, and what is over budget.
`__veyr.perfLog(60)`, or "Record 60 s" in Settings, saves a minute of samples.

To fill in: for each console, `?diag=pin`, a walk through Hearthfen, the Kingsroad village and one boss, one recording each.

## Counts so far

`node scripts/xbox-perf.mjs --url http://127.0.0.1:4173/ --out xbox-perf-out` (from `web/`, against `vite preview`),
25 December 2026, one view each, each console's starting preset, solo:

| Where | Console | Draw calls | Triangles | Textures | Geometry |
| --- | --- | --- | --- | --- | --- |
| Where a new character starts | Series X | 321 | 1.07 M | 222 MB | 59 MB |
| | Series S | 310 | 0.94 M | 214 MB | 58 MB |
| | One | 68 | 152 k | 82 MB | 88 MB |
| Kingsroad zone, after the start | Series X | 156 | 1.10 M | 235 MB | 104 MB |
| | Series S | 139 | 0.84 M | 227 MB | 104 MB |
| | One | 48 | 80 k | 83 MB | **150 MB (over 128)** |

Low holds more geometry than the higher presets in both places. It has not been traced; it is well inside 5 GB.

## Known gaps

- Zones are unloaded behind the player in solo play only; in an online realm every zone visited stays in memory.
- Compressed (KTX2) model textures are still behind `veyrmarch.ff.ktx2`; turning them on is the largest saving in texture memory left.
- No boss fight, crowded village, night or online realm has been counted.

## Safe Startup (first hardware run: slow menu, world not reached)

`web/src/game/engine/safeStart.ts`, Xbox only:

- The first start on a console begins on Low, once. A preset picked in the menu afterwards is kept.
- Low draws at most 1280×720; a renderer that names itself software draws 640×360.
- Behind the loading screen and the title screens, whose painting covers the canvas, nothing is drawn. Behind
  select and create, a frame that takes over 50 ms is followed by at least three times as long without drawing
  (2 s at most), so the page can read the controller.

Measured with `node scripts/xbox-startup.mjs` (Chromium software renderer, 1920×1080, the storage the shell writes on
a Series X). These compare two builds on one machine; they are not console times.

| | before | after |
| --- | --- | --- |
| Title ready | 84.8 s | 5.3 s |
| Longest freeze up to the title | 19.1 s | 1.5 s |
| World reached | 198 s | 48.8 s |
| Canvas | 1600×900 (after the step-down) | 640×360 |

The helper used to go on into the world reloads the page, so the "World reached" row above includes a second
start. `xbox-startup.mjs` no longer reloads. Measured that way, on the same machine:

| | `main` (04e2e5fe) | scene readied in steps |
| --- | --- | --- |
| New player, Low: world reached | 44.7 s | 33.8 s |
| New player, Low: longest freeze on the way in | 12.2 s | about 1.2 s |
| Returning player, Low: in play | 29.4 s | 29.5 s |
| Returning player, Low: longest freeze | 12.1 s | 1.24 s |
| High: title / world reached | 12.2 s / 114.9 s | 6.4 s / 99.7 s |
| Shader programs held in the world, High / Low | 272 / 145 to 150 | 196 / 61 to 68 |

An earlier version of this page said that preparing the first frame in slices had not helped. That was wrong: it takes the
long freeze away. The work is parked in commit `ff55ae7a8` and taken out again by the next one, because no new work goes
into the web build. The right-hand column comes from trial builds before its last tidying; on the parked version only the
types and its own 17 tests were run, not the full suite, the build or a browser, and nobody has reviewed it.

Presses of 100 ms seen by the game, with the shell's `bridge.js` (`--bridge`), sent from outside the page:

| | live code | branch |
| --- | --- | --- |
| Title | 1/10 | 10/10 |
| World (frames of about 0.1 s on the branch, 0.8 s live) | 0/10 | 0/10 |

The shell's script keeps only the latest state, so a press and release that both arrive during one frame are never
read. A fix on the game's side (keep what was pressed since the last read) needs no new package; it belongs in
`web/src/input`, which this work does not touch.

Before, the game compiled High's shaders, stepped down at the title screen and compiled Low's as well.

Not established: whether the console draws with its graphics chip. Read the shell's report (hold both sticks in)
or `?diag=1`. Still open on `main`: the long freeze above; a short press can fall between two controller reads when frames
are slow (controller input).
