# Veyrmarch graphics and performance benchmark package (V5)

This is the **only** definition of how Veyrmarch is measured. The graphics spec, the plan, the backlog and the E2E spec all point here.

- Budgets live in `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §4.3.
- Baselines are the dated files in this folder.

## 1. Evidence labels

Every number in every report carries one of these labels.

| Label | Meaning | Valid for | Never valid for |
| --- | --- | --- | --- |
| **SIM** | Computed from data or a model, with no rendering | Balance, budgets on paper | Anything rendered |
| **HEADLESS** | Headless Chrome with SwiftShader (software WebGL) on a cloud machine | Draw calls, triangles, programs, textures, geometries, heap trend, screenshots | Frame time, fps, thermal, GPU memory |
| **DESKTOP** | A real browser on a real GPU desktop | Counts, desktop frame times for the High and Ultra budgets | Phone performance |
| **DEVICE** | A reference phone or tablet (plan §8.3, D6) | Frame time, thermal, memory pressure, input latency | — |

**No result labelled HEADLESS may be quoted as a frame rate.** This holds even where the script prints fps.

## 2. Tiers and their settings

| Setting | Low | Medium | High | Ultra (G-17, optional) |
| --- | --- | --- | --- | --- |
| Shadows | Blob decals (G-03); none today | CSM 2 × 1024, 40 m (G-03); today one 1024 map with radius 34 | CSM 3 × 2048 (G-03); today one 2048 map with radius 55 (PERF-01, Dec 2026 — was 4096; the map re-renders every other frame outside bench runs) | CSM 4 × 4096 |
| Post | Grade in the output pass; none today | Lite: bloom half-res + grade (exists: `post.setLite`) | Full (exists) | Full + SMAA |
| MSAA | Off | 4× | 4× | 4× |
| Pixel-ratio cap | 1.0 | 1.5 | 2.0 | Device |
| Draw distance | 95 m today → 100 m + impostors | 150 m | 200 m | 260 m |
| Grass ring | 0 | 40 today → 25 m ring (G-11) | 60 → 45 m | 60 m |
| Auto step-down | When fps < 24 (exists, `Game.ts` ≈ line 3662). **Disabled in benchmark runs** (`?bench=1` pins the tier) | Same | Same | Same |

The tier is selected by `localStorage["veyrmarch.quality"]` or the Settings screen. Every benchmark run records the effective tier read back from the game, not the requested one.

## 3. How counts are taken (corrected in V5)

**The problem with today's hook.** `__veyr.perf()` reads `renderer.info.render` after the frame. With `info.autoReset` on, every `renderer.render` call resets the counters. A post-processed frame (Medium, High) makes several such calls. The V4 Medium numbers were identical to Low despite shadows being on, so they are not trusted.

**V5 method (BENCH-01).**

1. In bench mode, set `renderer.info.autoReset = false`, and call `renderer.info.reset()` once at the start of each frame.
2. Wrap the frame's render calls with labels and snapshot `info.render` before and after each:
   - `main`: the scene render, including any shadow pass;
   - `shadow`;
   - `post:*`: each composer pass;
   - `ui`.
3. **Separate the shadow pass** by wrapping `renderer.shadowMap.render`: snapshot before and after, then subtract it from `main`.
4. Record:
   - per pass: `calls` and `triangles`;
   - per frame: `programs` (`renderer.info.programs.length`, plus each program's `cacheKey`, hashed), `textures` and `geometries` (`renderer.info.memory`);
   - JS heap (`performance.memory.usedJSHeapSize` in Chrome; null elsewhere).
5. **Attribution (BENCH-02).** Every mesh gets `userData.cat` (`terrain`, `foliage`, `building`, `prop`, `actor`, `fx`, `water`, `sky`, `ui`) and `userData.owner` (a zone id or `shared`) where it is built. The report lists calls and triangles by category, and the 20 heaviest meshes.
6. Each view waits for **30 rendered frames** after load. Counts are read from frame 31. Medians are taken over frames 31–40, to absorb streaming.

**Validation of the method.**

- A static test scene with known contents (10 meshes; one shadow-casting light) must report 10 main calls, the expected shadow calls and 1 per post pass.
- Two runs on the same commit must agree exactly on counts.

## 4. Views (twelve)

| # | View | Zone | Placement | Hour | Purpose |
| --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | `over` | 1.5, −16, yaw 3.3 | 10 | Worst village view (baseline) |
| 2 | `forest_edge` | `over` | −4, 72, yaw 0.1 | 13 | Foliage triangles |
| 3 | `harrenvale` | `kingdom` | 0, 0, yaw 0.5 | 15 | City |
| 4 | `mire` | `mire` | 0, 0, yaw 0.4 | 14 | Water, fog |
| 5 | `keep` | `keep` | 0, 40, yaw 0 | 12 | Rain, interiors |
| 6 | `waste` | `waste` | 0, 0, yaw 0.3 | 13 | Ash, ruins |
| 7 | `kingsroad_open` | `over` | The new-character spawn and facing (as the game sets them) | 10 | First impression |
| 8 | `nursery_arena` | `castle` | The boss-arena centre, facing Cookie's spawn | 12 | Boss 1 |
| 9 | `kennel_runs` | `kennel` | The arena entrance, facing Boe's spawn | 20 | Boss 2, torchlight |
| 10 | `citadel_throne` | `citadel` | 12 m in front of the throne, facing it | 12 | Final boss |
| 11 | `combat_stress` | `hunt` | A clearing with 8 foes spawned through the test hook, all aggroed | 14 | Actors, effects |
| 12 | `party_of_four` | `over` | View 1 with 3 synthetic remote players (a test hook that drives `NetPlayer`s locally) | 10 | Co-op actor cost |

**Coordinates.**

- Views 7–10 are resolved from game data by BENCH-01: spawn points in `zones.ts` and boss spawns in the zone builders.
- Views 11 and 12 use new test hooks (`__veyr.spawnTest(kind, n)`, `__veyr.fakePeers(n)`), available only with `?bench=1`.
- Once a view's coordinates are chosen, they are **frozen** in `web/scripts/bench/views.json`. Changing one creates a new baseline.

**Determinism.** Each view fixes these before reading counts:

- `?seed=1` (T-00);
- weather pinned to clear (Keep: rain);
- the hour;
- the camera boom;
- the HUD hidden.

**Viewports:**

- 390×844 (portrait phone);
- 844×390 (landscape phone);
- 1280×720;
- 1920×1080.

Device pixel ratio is 1 in headless runs. Devices use their own ratio, capped by the tier.

## 5. Run types (they answer different questions)

| Run | How | Answers |
| --- | --- | --- |
| **Cold** | A **new browser context per view**: load, go to the view, read | What one zone costs on its own (the fresh-zone count) |
| **Warm** | In the same context, leave the view's zone for a neighbour, return after 10 s, read | Whether a revisit is cheaper or equal (caches work) |
| **Traversal** | One context visits views 1 → 3 → 4 → 5 → 6 → 10 → 1 and reads after each | Growth across successive zone changes |
| **Disposal** | Traversal, then 130 s idle in view 1 (beyond PERF-03's 120 s unload delay), then read | What should have been released |

**Telling shared resources from leaks.** Every texture and geometry is tagged `owner` (§3.5).

| Owner | Expected after disposal |
| --- | --- |
| `shared` | Kit atlases, fonts, actor models: must remain |
| The current or an adjacent zone | Remain |
| Any other zone | Count must be **0**. Each one is listed by name as a leak |

**PERF-03 acceptance.**

- After disposal, textures ≤ cold(view 1) × 1.2 and geometries ≤ cold(view 1) × 1.2.
- Zero leaked resources owned by a non-adjacent zone.
- The `shared` count equals its cold count. If any shared resource was disposed, it fails, and the zone it was needed in renders without it. VR-01 screenshots catch that.

## 6. Real-device frame time (DEVICE)

- **URL:** `/?bench=1&view=<id>&tier=<t>&seconds=60`. This pins the tier, disables the auto step-down, runs a 10 s warm-up and then a 60 s capture with `__veyr.perfLog`, and downloads JSON.
- **JSON contents:**
  - frame time p50, p95 and p99;
  - longest frame;
  - frames over 50 ms;
  - heap at the start and end;
  - device model, browser and version, battery level and charging state (asked of the tester, since browsers do not report it).
- **Thermal run:** 30 minutes of traversal on Medium and Low on each reference phone, recording p95 per minute. The run passes if there is no crash and the p95 over the last 5 minutes is within 20% of the first 5.
- **Reference devices** (plan §8.3) are blocked on D6. Until then **no frame-time budget can be passed or failed**, and Stage 2's performance exit stays open.
- **Desktop reference:** one discrete-GPU machine and one integrated-GPU laptop, label DESKTOP.

## 7. Screenshots and visual comparison

- Taken by the same runs at every view, tier and viewport, with determinism as in §4.
- **Refactor PRs** (behaviour-preserving) must match the previous screenshots within 1% of pixels with `pixelmatch` threshold 0.1. Particles and animated water are paused through `?bench=1&freeze=1`.
- **Visual-change PRs** attach before/after pairs. The owner, or two testers, approve them in the PR, recorded as human evidence (VR-01). Automated diffs prove only that a change happened.

## 8. Report layout

- Reports are written to `Docs/perf/bench/<date>-<commit>/`. Each contains `summary.md` (tables with labels), `raw/*.json` and `shots/<view>_<tier>_<viewport>.png`.
- The summary always lists the **missing** measurements explicitly. A blank cell is never allowed: it is written `not measured`.

## 9. Baselines

| File | Label | What is valid | What is missing |
| --- | --- | --- | --- |
| `BENCH_BASELINE_2026-11-29_cold.md` (`f276039`) | HEADLESS | <ul><li>Per-pass counts, programs, textures and geometries for cold runs of all twelve views at Low, Medium and High at all four viewports (144 of 144 cells).</li><li>Low traversal, warm and disposal runs at 1280×720.</li><li>Raw cells: `bench/2026-11-29-f276039/`.</li></ul> | <ul><li>Warm, traversal and disposal at Medium and High and at the other viewports.</li><li>All frame times, GPU memory and thermal behaviour.</li><li>DESKTOP and DEVICE runs.</li></ul> |
| `BENCH_BASELINE_2026-11-29.md` (`eb6ca56`) | HEADLESS | Low counts for views 2–6 at 1280×720 and 844×390 (a traversal run, not cold) | <ul><li>**View 1 is not view 1**: it was read from the Hearthfen bed, where the cold open leaves a new character (see the cold baseline §3).</li><li>Medium counts: whole-frame, superseded by the cold baseline.</li><li>All frame times.</li></ul> |
| `BUDGET_ATTRIBUTION_2026-11-29.md` (`f276039`) | HEADLESS | Calls and triangles by pass, category and owner; the 20 heaviest meshes per view; programs by hashed cache key with the materials that hold them (BENCH-02) | Programs held only by pass or depth materials are listed without a constructor |

**Note on the `eb6ca56` numbers.** They were taken in **one context in sequence** (a traversal). Views 2–6 therefore include resources from earlier zones in their texture and program counts. Their draw calls and triangles are per view and remain valid. Their textures and programs are traversal figures, not cold figures.

## 10. Measurements still missing (for BENCH-01 and P0-09)

1. Warm, traversal and disposal runs at Medium and High and at viewports other than 1280×720.
2. An exact-repeat check of Medium and High cells (the Low traversal repeats exactly).
3. DESKTOP frame times on both desktop references, including the cost of the counters with the overlay on (P0-08: ≤ 0.2 ms).
4. DEVICE frame times and the thermal run (blocked on D6); the `?bench=1&view=` device path has not been run on a device.
