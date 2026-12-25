# Xbox performance profile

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
