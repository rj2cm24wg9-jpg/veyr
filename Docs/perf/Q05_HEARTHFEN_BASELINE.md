# Q05 — Hearthfen traversal baseline for W02

Game revision: `cb866a3fe6b39af73717a909012827a72ee5b993` (fresh `origin/main`). Q05 adds only a Playwright runner and this report; the game build is unchanged.

## Reproduce

From `web/`, build and serve the game under test, then run the same runner for main and the W02 candidate. Keep the URL local and use separate output directories. Run one matrix at a time with other browser, build and test jobs stopped.

```sh
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
# In another terminal in web/:
node scripts/bench/hearthfen-route.mjs --url http://127.0.0.1:4173/ \
  --revision cb866a3fe6b39af73717a909012827a72ee5b993 --out /path/to/q05-evidence
```

Use the candidate game SHA in `--revision` for W02 (the runner records the supplied local Git revision; it cannot attest what the server is serving). The default matrix is two passes across Low, Medium and High on desktop 1280×720 and portrait mobile 390×844. Both use DPR 1; mobile enables touch and mobile layout, with no CPU or network throttling. Each cell starts a fresh Chromium process and profile, blocks service workers, enters Single Player with muted audio, seeds the game and browser RNG, pins the preset, and uses the zone's authored weather. This measures cold browser startup, not cold OS filesystem cache or downloading the game over a mobile network.

## Route and counters

- Start at the existing Kingsroad benchmark spawn (view 7, `over`, x=1.5, z=−22), at 10:00 facing +z, with pitch 0.3 rad and camera boom set to 8 m. Wait for streamed models and 30 warm-up frames.
- Traverse to the existing Hearthfen square coordinate (view 1, x=1.5, z=−16) over 16 rendered frames, then head north toward the village centre (x=1.5, z=−4) over 32. The facing stays fixed. The harness positions the avatar once before each sample using the existing teleport hook; `freeze=1` keeps the clock and simulation still. This isolates rendering along a spatial route, not movement physics, input latency, digging, or multiplayer.
- **Ready** is browser navigation start to the warmed route start, including scripted title, character creation, solo database setup, streaming and warm-up. Raw JSON separates DOM and load timing. Start/end screenshots are outside the capture window.
- **Frame interval** is the time between adjacent sampled animation callbacks; it includes browser scheduling and the route driver, not just GPU time. Report the arithmetic mean and nearest-rank p95 across 48 samples. **Draw calls/triangles** are whole-frame medians, summed across existing `benchFrame()` scene, shadow, post and other passes. This is not a replacement for the static BENCH-01 budgets.
- BENCH mode forces shadow refreshes on Medium and High, unlike normal play. Keep that mode on for W02 comparisons, and run a separate real-device check for shipping performance.
- **Long tasks** are Long Tasks API entries starting in the route window (tasks of at least 50 ms). The runner also writes CDP `Performance.getMetrics` task/script duration deltas, individual frame counts and intervals, timing conditions and console errors in the raw JSON. A long task is main-thread work, not a dropped frame.

**HEADLESS / SwiftShader:** counts are renderer evidence. Timings are software-rendered diagnostics for matched runs on this host, never device frame rates, GPU measurements, or pass/fail against the [real-device budgets](README.md#6-real-device-frame-time-device).

## Partial baseline (matrix running)

Chromium 151.0.7922.34 on an 8-vCPU Intel Xeon Linux VM; no hardware GPU. Each cell shows **ready (s) / mean (ms) / p95 (ms) / calls / triangles / long tasks (total s)**.

| Viewport / preset | Run 1 | Run 2 |
| --- | ---: | ---: |
| desktop / low | 49.36 / 1975.3 / 4499.8 / 212 / 375,955 / 2 (6.64) | 42.90 / 2090.5 / 4183.1 / 212 / 375,955 / 2 (8.10) |
| desktop / medium | 92.52 / 6162.9 / 12066.3 / 518 / 1,551,633 / 3 (29.85) | 77.50 / 5555.3 / 11482.9 / 518 / 1,553,933 / 4 (26.73) |
| desktop / high | 99.77 / 8474.7 / 16282.7 / 561 / 1,840,135 / 2 (17.10) | Pending |
| mobile / low | 27.00 / 498.6 / 1183.3 / 170 / 340,855 / 2 (2.43) | Pending |
| mobile / medium | 49.46 / 2253.0 / 4666.4 / 433 / 1,403,599 / 2 (8.36) | Pending |
| mobile / high | 58.07 / 3367.2 / 6666.4 / 490 / 1,669,209 / 2 (11.45) | Pending |

Raw JSON, matrix log and inspected desktop/mobile Low start/end screenshots: `/home/ubuntu/b3-evidence/q05/`.
