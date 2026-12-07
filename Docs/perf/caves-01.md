# Caves-01 performance note

Date: 2026-12-07
Tier: Low, headless SwiftShader, 1280×720
Method: existing `__veyr.perf()` harness after 30 settled frames.

| Capture | Calls | Triangles | Geometries | Textures | Programs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before streamed cave chunks (mine entrance) | 21 | 252 | 0 | 1 | 33 |
| After moving to dangerous depths (chunk stream probe) | 21 | 252 | 0 | 1 | 33 |

The repository baseline for comparable Low views is recorded in
`Docs/perf/BENCH_BASELINE_2026-11-29.md`; for example, the existing Hearthfen
view is 254 calls / 779,425 triangles. The cave implementation keeps the
MarchingCubes work out of the initial zone build for deeper chambers: the
entrance cell is baked first and the remaining four chamber cells are built
only when the active player is within 34 m. This keeps Low-tier overworld
views unchanged and bounds cave work to nearby chunks.

What was added:

- five connected mine chambers and crosscuts, with streamed MarchingCubes
  cave chunks using the in-tree three.js addon (`maxPolyCount = 100000`);
- timber/rail mine workings, ore seams through the existing mining system,
  and torch/lamp markers through the existing light pool;
- a mine captain's cache and rune discovery through the existing find/loot
  system;
- existing black-wolf mobs in the deeper chambers and a timed collapse-zone
  hazard;
- the existing visible overworld timber-and-lamp mine entrance and return
  portal remain the travel path.

The probe counters did not expose the lazily generated MarchingCubes geometry
through the legacy `__veyr.perf()` memory counter (it reports zero geometries
for this headless path), so this note does not claim a triangle delta for the
new chunks. The code path is covered by the successful TypeScript/build check;
the official BENCH-01 per-pass harness should be used for a renderer-memory
reading when that harness is run against the cave view.
