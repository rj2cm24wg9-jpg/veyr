# Benchmark baseline — 29 November 2026, cold matrix (`f276039`)

Evidence label: **HEADLESS** (headless Chromium on SwiftShader, device pixel ratio 1). Draw calls, triangles, programs, textures, geometries and screenshots are valid. **No frame time, GPU memory or thermal figure is in this file and none may be inferred from it.**

This file supersedes `BENCH_BASELINE_2026-11-29.md` (commit `eb6ca56`, whole-frame counts) for everything except history. It was written from `Docs/perf/bench/2026-11-29-f276039/` (`summary.md` and `raw/*.json`); no figure is estimated.

## How it was run

- Build: `npm run build` of `f276039`, served by `npx vite preview`.
- Cold matrix: `npm run bench:matrix -- --out <dir> --jobs 6 --timeout 60`, which runs `node scripts/bench.mjs --run cold --tier <t> --views <n> --viewport <WxH>` once per cell, each in a new browser process. 12 views × 3 tiers × 4 viewports = **144 cells, 144 measured, 0 missing**.
- URL: `?bench=1&freeze=1&seed=1&tier=<tier>`. Views are frozen in `web/scripts/bench/views.json`.
- Method: README §3. `renderer.info.autoReset` off, one reset per frame, the shadow pass isolated by wrapping `shadowMap.render`, each composer pass labelled. 30 rendered frames are waited after arrival and the median of frames 31–40 is reported.
- Traversal, warm and disposal runs: Low, 1280×720 only (commands in §4).
- The 144 screenshots (146 MB) are not committed. The CI `bench` job uploads its own for the Low subset.

## 1. Method validation (acceptance 1): met

`npm run bench:validate` (ten boxes, one shadow-casting light), run on this commit:

| Tier | `main` | `shadow` | `ui` | `post:0:input` | `post:1:gtao` | `post:2:bloom` | `post:3:output` | `post:4:grade` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | 10 / 120 | 0 / 0 | 0 / 0 | pass absent | pass absent | pass absent | pass absent | pass absent |
| medium | 10 / 120 | 10 / 120 | 0 / 0 | 1 / 1 | pass absent | 13 / 13 | 1 / 1 | 1 / 1 |
| high | 10 / 120 | 10 / 120 | 0 / 0 | 1 / 1 | 4 / 4 | 13 / 13 | 1 / 1 | 1 / 1 |

Calls / triangles. All three tiers match the expected values in `web/scripts/bench/validate.mjs`; the test runs in CI.

## 2. Two runs on one commit (acceptance 2): met for the Low traversal

Two Low traversals at 1280×720 on `f276039` (`--check`) agree **exactly** in per-pass calls and triangles, programs, program keys, textures and geometries for all 7 reads. The 2% tolerance is removed from `bench.mjs`. Not checked: an exact repeat of Medium or High cells.

## 3. Low traversal against the 2026-11-29 baseline (acceptance 3): not met

1280×720, Low, HEADLESS. Tolerance ±2%. View 2 is not on the traversal route (README §5), so its figure is from the warm run in the same session shape.

| # | View | Calls now | Calls `eb6ca56` | Difference | Triangles now | Triangles `eb6ca56` | Difference | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | 161 | 254 | −36.61% | 646,064 | 779,425 | −17.11% | outside |
| 2 | `forest_edge` | 226 | 233 | −3.00% | 754,906 | 759,253 | −0.57% | calls outside |
| 3 | `harrenvale` | 221 | 221 | 0.00% | 407,231 | 407,231 | 0.00% | within |
| 4 | `mire` | 164 | 164 | 0.00% | 221,511 | 221,511 | 0.00% | within |
| 5 | `keep` | 156 | 146 | +6.85% | 111,429 | 108,877 | +2.34% | outside |
| 6 | `waste` | 267 | 253 | +5.53% | 336,848 | 335,456 | +0.41% | calls outside |

**View 1.** The old figure was not taken at view 1's coordinates. A new character triggers the cold open, which ends by placing the player in the Hearthfen bed at (−7.4, −11.3); the old script then read that view. With the cold open left running, this harness reads 254 / 779,469 there, which is the old figure. Bench mode now skips the cold open, and view 1 at its frozen coordinates (1.5, −16, yaw 3.3) is 161 / 646,064. The view was not moved to make the numbers agree.

**Views 2, 5 and 6.** The V4-shape script on this branch, before the per-pass change, gave the same counts as now (226 calls in view 2, 156 in view 5, 268 in view 6), so the difference is game content merged since `eb6ca56`, not the counting method. Which commits added the draws was not traced.

## 4. Traversal, warm and disposal runs (Low, 1280×720)

Commands: `node scripts/bench.mjs --run traversal|warm|disposal --tier low --viewport 1280x720` (`warm` with `--views 1-6`). Tables: `bench/2026-11-29-f276039/summary.md`.

- **Traversal** (1 → 3 → 4 → 5 → 6 → 10 → 1): programs 33 → 54, textures 116 → 662, geometries 80 → 368. Back in view 1 the frame is 163 / 646,424 against 161 / 646,064 at the start.
- **Disposal** (traversal, then 130 s idle in view 1): programs 54, textures 662, geometries 368, unchanged from the end of the traversal. Nothing is released; PERF-03 is not implemented.
- **Warm** (leave for a neighbour, return): calls and triangles equal on return in views 1–5; view 6 returns 268 / 336,796 against 267 / 336,716.

## 5. Not measured

- Warm, traversal and disposal runs at Medium and High and at the other three viewports.
- DESKTOP and DEVICE runs of any kind; all frame times, GPU memory, thermal behaviour (README §6).
- The device path `?bench=1&view=<n>&tier=<t>&seconds=60` is built and type-checked; it has not been run on a device.

## 6. Cold matrix (acceptance 4): 144 of 144 cells

Per-pass detail for each cell is in `bench/2026-11-29-f276039/raw/cold_<tier>_<viewport>_v<view>.json`. Post calls are the sum of the `post:*` passes.

### Cold — low — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 152 | 603,056 | 0 | 0 | 0 | 0 | 32 | 116 | 72 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 223 | 717,474 | 0 | 0 | 0 | 0 | 33 | 169 | 99 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 205 | 366,605 | 0 | 0 | 0 | 0 | 35 | 142 | 94 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 139 | 202,075 | 0 | 0 | 0 | 0 | 37 | 79 | 81 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 0 | 0 | 0 | 0 | 35 | 113 | 63 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 231 | 335,682 | 0 | 0 | 0 | 0 | 41 | 172 | 84 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 197 | 712,400 | 0 | 0 | 0 | 0 | 33 | 125 | 117 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 64 | 34,459 | 0 | 0 | 0 | 0 | 31 | 47 | 40 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 0 | 0 | 0 | 0 | 32 | 53 | 42 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 164 | 90,799 | 0 | 0 | 0 | 0 | 39 | 123 | 81 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 137 | 248,944 | 0 | 0 | 0 | 0 | 35 | 90 | 66 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 173 | 615,071 | 0 | 0 | 0 | 0 | 32 | 137 | 72 | 100.0% | 100.0% |

### Cold — low — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 166 | 647,500 | 0 | 0 | 0 | 0 | 33 | 116 | 85 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 241 | 798,649 | 0 | 0 | 0 | 0 | 34 | 163 | 124 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 226 | 430,005 | 0 | 0 | 0 | 0 | 35 | 143 | 115 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 165 | 231,789 | 0 | 0 | 0 | 0 | 37 | 86 | 96 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 0 | 0 | 0 | 0 | 35 | 113 | 63 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 273 | 337,078 | 0 | 0 | 0 | 0 | 42 | 172 | 122 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 233 | 761,698 | 0 | 0 | 0 | 0 | 34 | 130 | 150 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 0 | 0 | 0 | 0 | 31 | 50 | 44 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 0 | 0 | 0 | 0 | 32 | 53 | 42 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 184 | 91,879 | 0 | 0 | 0 | 0 | 39 | 123 | 81 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 163 | 314,508 | 0 | 0 | 0 | 0 | 36 | 90 | 90 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 187 | 659,515 | 0 | 0 | 0 | 0 | 33 | 137 | 85 | 100.0% | 100.0% |

### Cold — low — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 0 | 33 | 116 | 80 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 226 | 754,906 | 0 | 0 | 0 | 0 | 34 | 163 | 110 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 0 | 35 | 143 | 110 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 162 | 221,151 | 0 | 0 | 0 | 0 | 37 | 86 | 95 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 0 | 0 | 0 | 0 | 35 | 113 | 63 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 0 | 0 | 0 | 0 | 42 | 172 | 115 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 233 | 761,698 | 0 | 0 | 0 | 0 | 34 | 130 | 150 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 0 | 0 | 0 | 0 | 31 | 50 | 44 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 0 | 0 | 0 | 0 | 32 | 53 | 42 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 0 | 0 | 0 | 0 | 39 | 123 | 81 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 160 | 312,878 | 0 | 0 | 0 | 0 | 36 | 90 | 87 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 182 | 658,079 | 0 | 0 | 0 | 0 | 33 | 137 | 80 | 100.0% | 100.0% |

### Cold — low — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 0 | 33 | 116 | 80 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 226 | 754,906 | 0 | 0 | 0 | 0 | 34 | 163 | 110 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 0 | 35 | 143 | 110 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 162 | 221,151 | 0 | 0 | 0 | 0 | 37 | 86 | 95 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 0 | 0 | 0 | 0 | 35 | 113 | 63 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 0 | 0 | 0 | 0 | 42 | 172 | 115 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 233 | 761,698 | 0 | 0 | 0 | 0 | 34 | 130 | 150 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 0 | 0 | 0 | 0 | 31 | 50 | 44 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 0 | 0 | 0 | 0 | 32 | 53 | 42 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 0 | 0 | 0 | 0 | 39 | 123 | 81 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 160 | 312,878 | 0 | 0 | 0 | 0 | 36 | 90 | 87 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 182 | 658,079 | 0 | 0 | 0 | 0 | 33 | 137 | 80 | 100.0% | 100.0% |

### Cold — medium — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 162 | 779,492 | 163 | 282,789 | 16 | 16 | 64 | 134 | 115 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 235 | 1,061,014 | 248 | 307,143 | 16 | 16 | 68 | 188 | 174 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 210 | 457,611 | 182 | 204,709 | 16 | 16 | 69 | 160 | 122 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 139 | 202,075 | 102 | 105,738 | 16 | 16 | 67 | 96 | 99 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 147 | 87,971 | 16 | 16 | 59 | 130 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 231 | 335,682 | 163 | 193,224 | 16 | 16 | 67 | 189 | 95 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 207 | 1,056,528 | 158 | 282,247 | 16 | 16 | 69 | 143 | 145 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 64 | 34,459 | 71 | 32,519 | 16 | 16 | 56 | 65 | 59 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 58 | 50,100 | 16 | 16 | 55 | 70 | 47 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 164 | 90,799 | 123 | 64,469 | 16 | 16 | 62 | 140 | 85 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 145 | 303,820 | 134 | 230,662 | 16 | 16 | 65 | 108 | 106 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 183 | 791,507 | 184 | 294,804 | 16 | 16 | 64 | 155 | 122 | 100.0% | 100.0% |

### Cold — medium — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 175 | 737,176 | 162 | 282,673 | 16 | 16 | 65 | 134 | 125 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 255 | 1,151,569 | 241 | 308,126 | 16 | 16 | 70 | 182 | 192 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 236 | 597,673 | 182 | 204,709 | 16 | 16 | 69 | 161 | 138 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 166 | 232,977 | 108 | 109,707 | 16 | 16 | 67 | 103 | 113 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 147 | 87,971 | 16 | 16 | 59 | 130 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 273 | 337,078 | 163 | 193,224 | 16 | 16 | 68 | 189 | 133 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 249 | 1,156,678 | 158 | 282,247 | 16 | 16 | 72 | 148 | 165 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 71 | 32,519 | 16 | 16 | 56 | 67 | 59 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 58 | 50,100 | 16 | 16 | 55 | 70 | 47 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 184 | 91,879 | 123 | 64,469 | 16 | 16 | 62 | 140 | 85 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 174 | 404,948 | 134 | 230,662 | 16 | 16 | 67 | 108 | 126 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 196 | 749,191 | 183 | 294,688 | 16 | 16 | 65 | 155 | 125 | 100.0% | 100.0% |

### Cold — medium — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 169 | 692,396 | 164 | 283,147 | 16 | 16 | 65 | 134 | 125 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 240 | 1,107,826 | 241 | 308,126 | 16 | 16 | 70 | 182 | 183 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 230 | 567,969 | 178 | 204,493 | 16 | 16 | 69 | 161 | 135 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 163 | 222,339 | 109 | 109,743 | 16 | 16 | 67 | 103 | 112 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 147 | 87,971 | 16 | 16 | 59 | 130 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 163 | 193,228 | 16 | 16 | 68 | 189 | 127 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 247 | 1,151,350 | 158 | 282,247 | 16 | 16 | 72 | 148 | 163 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 71 | 32,519 | 16 | 16 | 56 | 67 | 59 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 58 | 50,100 | 16 | 16 | 55 | 70 | 47 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 123 | 64,469 | 16 | 16 | 62 | 140 | 85 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 171 | 403,318 | 134 | 230,662 | 16 | 16 | 67 | 108 | 125 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 190 | 704,411 | 185 | 295,162 | 16 | 16 | 65 | 155 | 125 | 100.0% | 100.0% |

### Cold — medium — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 169 | 692,396 | 166 | 283,195 | 16 | 16 | 65 | 134 | 126 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 240 | 1,107,826 | 245 | 307,544 | 16 | 16 | 70 | 183 | 186 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 230 | 567,969 | 179 | 204,613 | 16 | 16 | 69 | 161 | 135 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 163 | 222,339 | 109 | 111,579 | 16 | 16 | 67 | 103 | 112 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 147 | 87,971 | 16 | 16 | 59 | 130 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 164 | 193,264 | 16 | 16 | 68 | 189 | 127 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 247 | 1,151,350 | 158 | 282,247 | 16 | 16 | 72 | 148 | 163 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 71 | 32,519 | 16 | 16 | 56 | 67 | 59 | 100.0% | 100.0% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 58 | 50,100 | 16 | 16 | 55 | 70 | 47 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 123 | 64,469 | 16 | 16 | 62 | 140 | 85 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 171 | 403,318 | 134 | 230,662 | 16 | 16 | 67 | 108 | 126 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 190 | 704,411 | 187 | 295,210 | 16 | 16 | 65 | 155 | 121 | 100.0% | 100.0% |

### Cold — high — 390x844

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 162 | 779,492 | 181 | 303,478 | 20 | 20 | 68 | 138 | 139 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 235 | 1,061,014 | 265 | 391,688 | 20 | 20 | 71 | 192 | 192 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 216 | 642,741 | 189 | 213,603 | 20 | 20 | 73 | 164 | 127 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 141 | 205,207 | 119 | 113,369 | 20 | 20 | 71 | 100 | 115 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 149 | 88,211 | 20 | 20 | 63 | 134 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 229 | 335,610 | 173 | 193,512 | 20 | 20 | 71 | 193 | 108 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 209 | 1,085,874 | 178 | 284,749 | 20 | 20 | 73 | 147 | 155 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 64 | 34,459 | 84 | 32,987 | 20 | 20 | 59 | 68 | 71 | 95.9% | 99.6% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 63 | 53,488 | 20 | 20 | 60 | 74 | 52 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 164 | 90,799 | 126 | 64,917 | 20 | 20 | 71 | 144 | 88 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 146 | 307,474 | 141 | 233,270 | 20 | 20 | 69 | 112 | 113 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 183 | 791,507 | 201 | 301,490 | 20 | 20 | 68 | 159 | 130 | 100.0% | 100.0% |

### Cold — high — 844x390

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 180 | 820,138 | 181 | 307,824 | 20 | 20 | 69 | 138 | 134 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 262 | 1,304,515 | 257 | 386,911 | 20 | 20 | 73 | 186 | 207 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 246 | 889,391 | 189 | 213,603 | 20 | 20 | 73 | 165 | 143 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 169 | 237,405 | 125 | 117,338 | 20 | 20 | 71 | 107 | 129 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 149 | 88,211 | 20 | 20 | 63 | 134 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 273 | 337,078 | 174 | 193,528 | 20 | 20 | 72 | 193 | 139 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 257 | 1,292,728 | 178 | 284,749 | 20 | 20 | 76 | 152 | 172 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 84 | 32,987 | 20 | 20 | 59 | 71 | 71 | 96.1% | 99.6% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 63 | 53,488 | 20 | 20 | 60 | 74 | 52 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 184 | 91,879 | 126 | 64,917 | 20 | 20 | 66 | 144 | 88 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 176 | 414,398 | 141 | 233,270 | 20 | 20 | 71 | 112 | 131 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 201 | 832,153 | 202 | 319,839 | 20 | 20 | 69 | 159 | 141 | 100.0% | 100.0% |

### Cold — high — 1280x720

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 170 | 749,276 | 180 | 311,881 | 20 | 20 | 69 | 138 | 141 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 246 | 1,234,852 | 257 | 386,911 | 20 | 20 | 73 | 186 | 199 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 240 | 859,687 | 189 | 213,603 | 20 | 20 | 73 | 165 | 140 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 166 | 226,767 | 125 | 117,338 | 20 | 20 | 71 | 107 | 128 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 149 | 88,211 | 20 | 20 | 63 | 134 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 173 | 193,492 | 20 | 20 | 72 | 193 | 132 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 255 | 1,287,400 | 177 | 284,569 | 20 | 20 | 76 | 152 | 172 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 84 | 32,987 | 20 | 20 | 59 | 71 | 71 | 96.1% | 99.6% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 63 | 53,488 | 20 | 20 | 60 | 74 | 52 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 126 | 64,917 | 20 | 20 | 66 | 144 | 88 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 173 | 412,768 | 141 | 247,920 | 20 | 20 | 71 | 112 | 130 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 191 | 761,291 | 202 | 319,839 | 20 | 20 | 69 | 159 | 134 | 100.0% | 100.0% |

### Cold — high — 1920x1080

| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `hearthfen_square` | HEADLESS | 170 | 749,276 | 181 | 307,964 | 20 | 20 | 69 | 138 | 141 | 100.0% | 100.0% |
| 2 | `forest_edge` | HEADLESS | 246 | 1,234,852 | 257 | 386,911 | 20 | 20 | 73 | 186 | 199 | 100.0% | 100.0% |
| 3 | `harrenvale` | HEADLESS | 240 | 859,687 | 189 | 213,603 | 20 | 20 | 73 | 165 | 140 | 100.0% | 100.0% |
| 4 | `mire` | HEADLESS | 166 | 226,767 | 126 | 117,374 | 20 | 20 | 71 | 108 | 129 | 100.0% | 100.0% |
| 5 | `keep` | HEADLESS | 154 | 111,021 | 149 | 88,211 | 20 | 20 | 63 | 134 | 74 | 100.0% | 100.0% |
| 6 | `waste` | HEADLESS | 266 | 336,830 | 172 | 193,456 | 20 | 20 | 72 | 193 | 131 | 100.0% | 100.0% |
| 7 | `kingsroad_open` | HEADLESS | 255 | 1,287,400 | 178 | 284,749 | 20 | 20 | 76 | 152 | 171 | 100.0% | 100.0% |
| 8 | `nursery_arena` | HEADLESS | 68 | 34,507 | 84 | 32,987 | 20 | 20 | 59 | 71 | 71 | 96.1% | 99.6% |
| 9 | `kennel_runs` | HEADLESS | 67 | 72,914 | 63 | 53,488 | 20 | 20 | 60 | 74 | 52 | 100.0% | 100.0% |
| 10 | `citadel_throne` | HEADLESS | 180 | 91,611 | 126 | 64,917 | 20 | 20 | 66 | 144 | 88 | 100.0% | 100.0% |
| 11 | `combat_stress` | HEADLESS | 173 | 412,768 | 141 | 231,766 | 20 | 20 | 71 | 112 | 130 | 100.0% | 100.0% |
| 12 | `party_of_four` | HEADLESS | 191 | 761,291 | 203 | 319,979 | 20 | 20 | 69 | 159 | 135 | 100.0% | 100.0% |

## Warm, traversal and disposal runs

### Disposal — low — 1280x720 (`raw/disposal_low_1280x720.json`)

| Step | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Programs | Textures | Geometries | JS heap (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1:1 | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 33 | 116 | 80 | 150 |
| 2:3 | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 36 | 237 | 156 | 150 |
| 3:4 | `mire` | HEADLESS | 164 | 221,511 | 0 | 0 | 0 | 41 | 303 | 227 | 150 |
| 4:5 | `keep` | HEADLESS | 156 | 111,429 | 0 | 0 | 0 | 45 | 401 | 279 | 150 |
| 5:6 | `waste` | HEADLESS | 267 | 336,848 | 0 | 0 | 0 | 53 | 555 | 349 | 150 |
| 6:10 | `citadel_throne` | HEADLESS | 182 | 91,971 | 0 | 0 | 0 | 54 | 662 | 368 | 150 |
| 7:1 | `hearthfen_square` | HEADLESS | 163 | 646,424 | 0 | 0 | 0 | 54 | 662 | 368 | 150 |
| disposal:1 | `hearthfen_square` | HEADLESS | 163 | 646,424 | 0 | 0 | 0 | 54 | 662 | 368 | 150 |

Resources by owner after the idle, standing in `over` (zones loaded: over, castle, kingdom, mire, keep, waste, citadel):

| Owner | Geometries | Textures |
| --- | --- | --- |
| castle | 125 | 2 |
| citadel | 63 | 0 |
| keep | 76 | 1 |
| kingdom | 241 | 0 |
| mire | 196 | 2 |
| over | 263 | 5 |
| shared | 118 | 34 |
| waste | 184 | 0 |

### Traversal — low — 1280x720 (`raw/traversal_low_1280x720.json`)

| Step | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Programs | Textures | Geometries | JS heap (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1:1 | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 33 | 116 | 80 | 125 |
| 2:3 | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 36 | 237 | 156 | 125 |
| 3:4 | `mire` | HEADLESS | 164 | 221,511 | 0 | 0 | 0 | 41 | 303 | 227 | 125 |
| 4:5 | `keep` | HEADLESS | 156 | 111,429 | 0 | 0 | 0 | 45 | 401 | 279 | 125 |
| 5:6 | `waste` | HEADLESS | 267 | 336,848 | 0 | 0 | 0 | 53 | 555 | 349 | 125 |
| 6:10 | `citadel_throne` | HEADLESS | 182 | 91,971 | 0 | 0 | 0 | 54 | 662 | 368 | 125 |
| 7:1 | `hearthfen_square` | HEADLESS | 163 | 646,424 | 0 | 0 | 0 | 54 | 662 | 368 | 125 |

### Warm — low — 1280x720 (`raw/warm_low_1280x720_v1-6.json`)

| Step | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Programs | Textures | Geometries | JS heap (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1:first | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 33 | 116 | 80 | 150 |
| 1:warm | `hearthfen_square` | HEADLESS | 161 | 646,064 | 0 | 0 | 0 | 33 | 116 | 80 | 150 |
| 2:first | `forest_edge` | HEADLESS | 226 | 754,906 | 0 | 0 | 0 | 34 | 182 | 127 | 150 |
| 2:warm | `forest_edge` | HEADLESS | 226 | 754,906 | 0 | 0 | 0 | 34 | 182 | 127 | 150 |
| 3:first | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 36 | 303 | 203 | 150 |
| 3:warm | `harrenvale` | HEADLESS | 221 | 407,231 | 0 | 0 | 0 | 36 | 303 | 203 | 150 |
| 4:first | `mire` | HEADLESS | 164 | 221,511 | 0 | 0 | 0 | 41 | 369 | 274 | 150 |
| 4:warm | `mire` | HEADLESS | 164 | 221,511 | 0 | 0 | 0 | 41 | 370 | 293 | 150 |
| 5:first | `keep` | HEADLESS | 156 | 111,421 | 0 | 0 | 0 | 45 | 467 | 337 | 150 |
| 5:warm | `keep` | HEADLESS | 156 | 111,421 | 0 | 0 | 0 | 45 | 467 | 344 | 150 |
| 6:first | `waste` | HEADLESS | 267 | 336,716 | 0 | 0 | 0 | 53 | 621 | 414 | 150 |
| 6:warm | `waste` | HEADLESS | 268 | 336,796 | 0 | 0 | 0 | 53 | 621 | 429 | 150 |
