# V4 → V5 reconciliation (development checkpoint, 29 November 2026)

The live task status is `TRANSFORMATION_BACKLOG.md` §A.5, generated from `backlog-src/status.py`. This file records how the work done under V4 maps onto V5 at the moment V5 arrived.

## 1. Where the build stood

| Item | State |
| --- | --- |
| Production | `https://veyrmarch.vercel.app` answers 200. Deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, commit `eb6ca56`, branch `devin/veyrmarch-overhaul` (verified through Vercel earlier the same day; only the HTTP status was re-checked at the V5 hand-over). Nothing from this work is deployed to production |
| `main` | Behind the production branch; PR #1 (`devin/veyrmarch-overhaul` → `main`) open, unchanged |
| Working branch | `feature/P0-07-ci-and-playwright`, PR #2 → `devin/veyrmarch-overhaul`, open, not merged. Working tree clean before the V5 import |
| CI on PR #2 | sim/server/client core job, Vercel preview and Devin Review green at `4886cf3`; the browser job (which now runs the smoke test) was still running when this was written |
| Review | Three Devin Review findings on PR #2, all fixed (`8e00800`, `c6e6b52`, `4886cf3`) |
| Database | No schema, seed or migration change. No production database access |
| V5 bundle and patches | Not applied. The V5 `Docs/` tree was copied over the V4 one (documentation only); the V4 handover moved to `history/` as V5 ships it |

Baseline on the working branch: `tsc --noEmit` clean; `npm test` passes (82 tests before the fixture tests, 85 with them); `npm run build` succeeds with the existing large-`Game`-chunk warning. Browser harnesses under SwiftShader: `tour`, `boss`, `play`, `lock` and `smoke` exit 0; `qa` and `bossfight` hit their time limit and are **not** passing evidence.

## 2. Completed

| V4 ID | V5 ID | Evidence |
| --- | --- | --- |
| P0-07 | P0-07 | `.github/workflows/ci.yml`; CI ran on the `feature/` push (PR #2) |
| P0-11 | P0-11 | `web/server/fixtures.test.mjs` in `npm test`; renaming the `quests` column fails it |
| — | P0-02 (new work, done at the hand-over) | `Docs/programme/DECISIONS.md`, `web/scripts/check-decisions.mjs` in CI |

## 3. Partial: kept, with the V5 gap

| V4 ID | V5 ID | Kept | Missing against the V5 card |
| --- | --- | --- | --- |
| BENCH-01 | BENCH-01 | `bench.mjs`, the shared harness, local Playwright, repeat check, tier check | `--run cold\|warm\|traversal\|disposal`, twelve views in `bench/views.json`, `?bench=1` and `?freeze=1`, per-pass counts, the validation scene, the filed baseline, the CI job |
| P0-04 (+ P0-14) | P0-04 | Register, notices, CI check | Dependency licence check |
| P0-05 | P0-05 | No Google Fonts request; `@fontsource` packages | V5 names `web/public/fonts` with a precache; the bundled fonts meet the behaviour (served from the origin, kept by the service worker under `/assets/`). Recorded as a deviation rather than reworked. Missing: the network-blocked render check |
| P0-06 | P0-06 | `smoke.mjs` in CI | Proof that a broken save field fails it |
| P0-08 | P0-08 | Overlay, percentiles, `perfLog(60)` | Per-pass counts (after BENCH-01), percentile unit test |
| T-00 | T-00 | `rng.ts`, `?seed=N`, `combatLog()` | The rest of the gameplay `Math.random` audit; two identical seeded `qa.mjs` logs (blocked on `qa.mjs` finishing under SwiftShader) |
| E2E-02 | E2E-02 | 38 realm checkpoints and a codex JSON, each continuing | Solo "save to file" exports captured through the browser |

## 4. Not started

Stage 0: BENCH-02, EC-00, MP-T0, MP-T1, MP-T3, E2E-01, E2E-03, CP-02, CP-06, CP-08, P0-03a, Q-01. Stages 1–6: everything. No retired V4 ID (backlog Part D) had been started, so nothing needs remapping beyond P0-14 → P0-04.

## 5. Superseded or conflicting

| Item | Conflict | Smallest safe correction |
| --- | --- | --- |
| Bench shape | Built to V4 (ten scenes, whole-frame counts). V5 found whole-frame Medium counts unreliable and specifies per-pass counting | Extend the existing script; keep the harness |
| Bench repeat tolerance (2%) | V5 asks for exact agreement between two runs | `?freeze=1` should remove the wall-clock variation; drop the tolerance once it does |
| Fonts location | See P0-05 above | None proposed; noted on the PR |

## 6. External blockers (unchanged; all independent work continues)

D3 (P0-03b/c), D2 (P0-01), D6 devices (P0-09, real-device figures), D7 (P0-10), D9 test project (MP-T2). Human playtests (CB-08 and later) need people. Painted key art provenance is "ask owner" in the asset register. Production database changes and production promotion need the owner's approval.
