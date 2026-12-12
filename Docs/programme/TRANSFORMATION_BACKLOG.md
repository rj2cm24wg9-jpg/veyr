# Veyrmarch transformation backlog (V5, authoritative)

V5, 29 November 2026, against production `eb6ca56` (deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, re-verified the same day).

**This file is the only active definition of every task.** It is generated from `Docs/programme/backlog-src/` (edit the data there and re-run `build.py` and `render.py`) and checked by script:

- every ID is unique;
- every dependency exists, comes from the same or an earlier stage, and there are no cycles;
- every file named under "Files" exists at `eb6ca56` or is created by one of the task's dependencies;
- every file under "New" does not exist yet, unless the task has a recorded status (A.5);
- every P0/P1 card fills all 18 fields.

The V1–V4 tables are in `Docs/programme/history/TRANSFORMATION_BACKLOG_V4.md`. **They are history, not work.**

**How to read it.**

| Part | Contents |
| --- | --- |
| A | Defaults, the stage map with entry and exit criteria, the parallel lanes, the decision index |
| B | Task cards by stage |
| C | Game-complete gate |
| D | Retired and deferred IDs, mapped to their successors |

Priorities:

- **P0:** foundation or blocker.
- **P1:** transforms the game.
- **P2:** content and polish, defined by outcome, dependencies and acceptance.

P3 items are deferred (Part D). They are not active.

## A.1 Defaults (every card inherits these where it says "A.1")

| Field | Default |
| --- | --- |
| Automated tests | `npx tsc --noEmit`, `npm test`, `npm run build`, the smoke test (P0-06); plus the E2E-04 fixture run when the task touches saves, quests, items, progression or SQL |
| Visual evidence | Before/after screenshots at the affected benchmark views (`Docs/perf/README.md` §4, §7) at 844×390 and 1280×720, Low and High; UI tasks use VR-02 |
| Device / human | None unless the card says so. Human evidence is always reported separately from automated evidence (E2E spec §14) |
| Performance | No benchmark view may exceed its per-pass tier budget (graphics spec §4.3) by more than it did before the task; programs within the tier target; JS heap within 5% on the traversal run. Every figure labelled SIM, HEADLESS, DESKTOP or DEVICE |
| Save compatibility | Additive fields only; every E2E-02 and v1 fixture loads and plays; stored XP, crowns and items are never reduced |
| Security | No new client-decided outcome; any outcome RPC is idempotent with an intent id (MP design §2.3); claims follow MP design §13.2 |
| Rollback / flag | Visible or feel-changing behaviour sits behind `localStorage` `veyrmarch.ff.<name>`, off until accepted, then on; rollback = flag off or revert the PR |
| Definition of done | Acceptance met; defaults met; merged; a `DEVELOPMENT_LOG.md` entry that says what was and was **not** tested |

**Rule for conflicting text.** Where a card and a design document disagree on *what* to build, the design document section the card cites wins; on *order, dependencies and acceptance* the card wins. Report any conflict in the PR instead of choosing silently.

## A.2 Stage map

### Stage 0 — Verification, safety, benchmarks and save fixtures

**Entry:** None (start here).

**Exit (all must hold):**

- BENCH-01 baseline filed (cold, all tiers and viewports; HEADLESS or DESKTOP labels) and BENCH-02 attribution filed.
- CI runs on agent branches with the smoke test, the fixture tests (P0-11) and EC-00.
- E2E-02 fixtures from today's build are committed.
- T-00 seeded RNG.
- MP-T0, MP-T1 and MP-T3 filed.
- E2E-01 and E2E-03 baseline filed.
- CP-02, CP-06 and CP-08 merged.
- P0-03a evidence on PR #1.


**Blocked by owner decisions (all other work continues):** P0-03b/c (D3), P0-09 (D6), P0-10 (D7), MP-T2 (D9), P0-01 (D2). Stage 0 can close without them; they are tracked into later stages.

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| QA | **P0-02** → **BENCH-01** → **BENCH-02** → **P0-04** → **P0-07** → **P0-06** → **E2E-02** → **P0-11** → **E2E-01** → **E2E-03** → **EC-00** → **P0-03a** → **P0-03b** → **P0-03c** → **Q-01** → P0-01 → **P0-09** → P0-10 |
| GP | **T-00** → CP-06 |
| SV | **MP-T0** → **MP-T1** → **MP-T3** → **CP-08** → **MP-T2** |
| UI | **P0-05** → **P0-08** → **CP-02** |

### Stage 1 — Core movement, input and combat

**Entry:** Stage 0 exit; T-00 and P0-06 merged.

**Exit (all must hold):**

- T-01 and T-02 extracted with identical seeded logs.
- IN-01 action map; CB-00 contract.
- N-00 and N-02 markers.
- CB-01..CB-07 and GX-01 behind flags.
- **The CB-08 feel gate passed (human)** and CT-01..CT-09 green (automated).
- MP-01..MP-03 merged.
- U-01 and U-20 merged.


**Blocked by owner decisions (all other work continues):** IN-01's new pad layout needs D20 (Classic stays the default without it).

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| QA | **CB-08** → **E2E-04** → **E2E-07** → **MP-T4** → Q-03 |
| GP | **T-02** → **CB-00** → **CB-01** → **CB-02** → **CB-03** → **CB-04** → GX-01 → CB-06 → CB-07 |
| RN | **N-00** → CB-05 |
| SV | **T-01** → **MP-01** → **MP-02** → **MP-03** |
| UI | **IN-01** → U-01 → **U-20** |
| ART | **N-02** |

### Stage 2 — Resource management, rendering foundations, character and animation

**Entry:** Stage 1 exit (combat contract stable); BENCH-02 filed.

**Exit (all must hold):**

- P0-12, PERF-03, PERF-04, G-13 and G-12a merged.
- **Every benchmark view inside its Low per-pass budget in counts.**
- G-01..G-04, G-10 and G-11 merged.
- N-01 and N-03 merged.
- A-10, A-11 and A-20..A-22 merged.
- MP-04..MP-08 and MP-10a..MP-10e merged.
- Device frame times inside budget on the reference devices (P0-09; open until D6).


**Blocked by owner decisions (all other work continues):** A-01 (D4), A-02/A-03 (D4, D5), MP-04 (D8), MP-06 (D13), MP-10d (D14), MP-10e (D9), G-03 fallback (D21), P0-09 (D6).

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| RN | **P0-12** → **PERF-03** → PERF-04 → **G-13** → **G-12a** → P0-13 → G-01 → G-02 → G-03 → G-04 → G-10 → G-11 → N-01 → N-03 → G-12b → G-06 → G-14 → G-05 → G-15 → G-16 → G-17 → G-07 → N-04 → N-05 → N-06 |
| SV | **MP-04** → **MP-05** → **MP-06** → MP-07 → **MP-08** → **MP-10a** → **MP-10b** → **MP-10c** → **MP-10d** → **MP-10e** |
| ART | A-10 → A-11 → A-20 → A-21 → A-22 → A-01 → A-02 → A-03 → A-23 → A-24 → A-04 |

### Stage 3 — Enemies and bosses

**Entry:** Stage 1 exit; BS-00 merged before any boss change.

**Exit (all must hold):**

- EN-01, EN-02, I-01 and I-02 merged.
- BS-00..BS-05 merged, each boss passing BT-*-01..06 and the per-phase checks solo and at n = 2, 3, 4.
- CB-09..CB-16 merged.
- MP-11..MP-15 and MP-30..MP-34 merged.
- Human boss sessions filed.


**Blocked by owner decisions (all other work continues):** Story text only: BS-03 (D18), BS-04 (D15). Mechanics never wait.

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| GP | **BS-00** → EN-01 → I-02 → EN-02 → I-01 → **BS-01** → BS-02 → BS-03 → BS-04 → BS-06 → CB-09 → CB-10 → CB-11 → CB-12 → CB-13 → CB-14 → CB-16 → CB-15 → EN-03 → K-11 → K-12 |
| RN | C-01 |
| SV | **MP-11** → **MP-12** → **MP-13** → **MP-14** → **MP-30** → **MP-31** → **MP-32** → MP-15 → MP-33 → MP-34 |
| UI | BS-05 |
| ART | A-05 → A-06 → A-07 → A-08 |

### Stage 4 — World, campaign, progression and endgame

**Entry:** Stage 3 exit for boss-dependent work; CP-09, CP-10 and EX-01 can start after Stage 2's kit assets.

**Exit (all must hold):**

- CP-01, CP-03..CP-05, CP-09 and CP-10 merged.
- RG-01, RG-03, RG-04 and EX-01 merged.
- EC-02..EC-04 merged; R-01 merged if D1 is approved.
- MP-10f done if D14 is approved.
- The E2E Test A bot completes without a level lock.
- EC-00 bands met.


**Blocked by owner decisions (all other work continues):** CP-01 (D17), CP-04 (D16), CP-05 (D18 for proposals only), EC-01 (D19), R-01 (D1), MP-10f (D14).

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| GP | GP-base-stations → GP-mining → CP-10 → CP-03 → CP-04 → RG-01 → CP-05 → **CP-01** → RG-03 → RG-04 → EC-02 → EC-03 → EC-04 → EC-01 → R-01 → CP-07 → RG-02 → EX-02 → EX-03 → EC-05 → R-02 → R-04 → E-04 → R-05 → E-05 → E-06 → EG-01 → EG-02 → EG-03 → EG-05 → GX-01b |
| RN | EX-01 |
| SV | **MP-10f** |
| UI | CP-09 |

### Stage 5 — Interface, audio, presentation and co-op content

**Entry:** Stage 3 exit; Stage 4 in progress (they run in parallel lanes).

**Exit (all must hold):**

- U-04..U-23, AU-01..AU-03 and AU-06, F-01, F-02 and F-09 merged.
- CO-02, CO-03, CO-06 and CO-07 merged.
- MP-20..MP-24, MP-50 and MP-51 done.
- CL, VR-02, AU-T and AX tests green.


**Blocked by owner decisions (all other work continues):** MP-51 (D11 final values).

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| GP | GP-building |
| RN | AU-01 → AU-02 → AU-03 → AU-06 → F-01 → F-02 → F-09 → F-03 → F-04 → AU-04 → AU-05 |
| SV | **CO-02** → **CO-03** → **CO-06** → MP-20 → MP-21 → MP-22 → MP-23 → MP-24 → **MP-50** → **MP-51** → CO-01 → CO-04 → CO-05 → MP-40 → MP-41 → MP-42 → MP-43 → MP-44 → MP-45 → MP-25 → MP-35 → MP-36 → MP-37 → MP-30S |
| UI | U-06 → U-07 → U-08 → U-10 → U-15 → U-04 → U-18 → U-21 → U-22 → U-23 → MP-39 → CO-07 → U-02 → U-03 → U-05 → U-09 → U-11 → C-04 → U-12 → U-13 → U-14 → U-16 → C-05 → U-17 → U-19 → C-02 → C-03 |

### Stage 6 — Full verification

**Entry:** Stages 0–5 exits.

**Exit (all must hold):**

- E2E-04..E2E-07 and E2E-09 reports.
- MP-T4..MP-T6 reports.
- Q-02..Q-04 reports.
- **The game-complete gate (Part C) holds.**


**Blocked by owner decisions (all other work continues):** Q-02 (D6).

| Lane | Tasks (P0 **bold**; arrows give the order within the lane; cross-lane dependencies are on each card) |
| --- | --- |
| QA | **E2E-05** → **E2E-06** → E2E-09 → E2E-08 → **MP-T5** → MP-T6 → Q-02 → Q-04 → Q-05 → Q-06 |

## A.3 Parallel lanes and conflict rules

| Lane | Owns |
| --- | --- |
| QA | tests, tools, CI, docs |
| GP | gameplay (`systems/combat`, `play/`, `content.ts`, `data/`) |
| RN | rendering and animation (`engine/`, `world/`) |
| SV | server and multiplayer (`web/server`, `web/src/net`, `systems/net`) |
| UI | interface (`web/src/ui`, `App.tsx`, styles) |
| ART | assets and pipeline (`web/public`, `tools/assets`) |

1. One agent per lane at a time. Lanes run in parallel.
2. **`Game.ts` is a shared file.** Until T-01 and T-02 merge, only one PR at a time may edit it. After them, combat lives in `systems/combat/` (GP), networking in `systems/net/` (SV) and input in `systems/input/` (UI). `Game.ts` edits are then limited to wiring.
3. `web/server/schema.sql` and `seed.sql` belong to SV. A GP or UI task that needs a SQL change opens it as an SV sub-PR, merged first.
4. Data files (`data/*.ts`) belong to GP. Changes that alter XP, loot or prices must show the EC-00 before/after table.
5. A task never starts before its dependencies are merged. A task blocked by a decision is skipped, not guessed.

## A.4 Decision index (decisions in the plan §6; all unapproved)

| Decision | Tasks it blocks (wholly or in part) |
| --- | --- |
| D1 | R-01, R-02, EG-03, MP-40, MP-35 |
| D2 | P0-01 |
| D3 | P0-03b, P0-03c |
| D4 | A-01, A-02 |
| D5 | A-02, A-03, A-04, A-05, A-06, A-07, A-08 |
| D6 | P0-09, Q-02 |
| D7 | P0-10, Q-06 |
| D8 | MP-04 |
| D9 | MP-T2, MP-10e, E2E-05, MP-T4, MP-T5 |
| D10 | MP-30S |
| D11 | MP-12, MP-51 |
| D12 | MP-14 |
| D13 | MP-06 |
| D14 | MP-10d, MP-10f |
| D15 | BS-04 |
| D16 | CP-04 |
| D17 | CP-01, E2E-08 |
| D18 | BS-03, BS-06, CP-05, CP-07, EG-02 |
| D19 | EC-01, EX-02, GX-01b |
| D20 | IN-01 |
| D21 | G-03 |

## A.5 Verified status

From `backlog-src/status.py`. A task that is not listed is open. "Done" means every acceptance criterion on the card was checked; a build, a preview or a screenshot alone never counts.

| Task | Status | Where | Verified / missing |
| --- | --- | --- | --- |
| P0-02 | done | PR #2 | `DECISIONS.md` D1–D21 all open; `check-decisions.mjs` runs in CI |
| BENCH-01 | partial | PR #6 | Per-pass counting, `--run`/`--tier`/`--views`, `views.json`, `?bench=1`, `?freeze=1`, `?fixed=1`, the test hooks. Checked (HEADLESS): (1) the validation scene gives the exact expected counts on all three tiers and runs in CI; (2) two Low traversals on one commit agree exactly, the 2% tolerance is removed; (4) cold runs for 144 of 144 cells filed as `Docs/perf/BENCH_BASELINE_2026-11-29_cold.md`. Missing: (3) the Low traversal does not reproduce the 2026-11-29 baseline within ±2%: views 3 and 4 match exactly, view 1 is 161 calls against 254 because the old figure was read from the Hearthfen bed after the cold open, and calls in views 2, 5 and 6 are −3.00%, +6.85% and +5.53% from content merged since `eb6ca56`. Not run: the `?view=` device path on a device |
| BENCH-02 | partial | PR #6 | `engine/tag.ts` with its unit test; category and owner tags; `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` (HEADLESS): 96.1% or more of calls and triangles attributed in every cold cell at 1280×720; the 20 heaviest meshes per view; the P0-12, PERF-04, G-13 and G-12a cards carry their figures. Missing: every program mapped to a constructor: 128 of 167 are; 10 shadow depth programs, 26 post-pass programs and one Lambert program per tier have no material in the scene graph |
| T-00 | partial | PR #2 | `rng.ts`, `?seed=N`, `__veyr.combatLog()`, unit test; every remaining `Math.random` is visual or ambient and listed in `rng.ts`. `qa.mjs --seed 1` now runs to the end (2 min) and writes its combat log. Missing: two identical logs. Two runs gave the same rolls in a different order (`4 4 6 4 4 6 4 4` against `4 4 4 4 6 5 4 4`), because which swing lands depends on real frame time; needs the fixed step from `?freeze=1` (BENCH-01) |
| P0-04 | done | PR #2 | Register, notices and the CI check: 31 of 31 files; an unregistered file exits 1; every lockfile package states an accepted licence. Painted key art is still "provenance: ask owner" (gate item 12) |
| P0-05 | done | PR #2 | Smoke asserts no Google Fonts request and that a reload with the network off draws in Cinzel and Alegreya Sans. Deviation: the files come from `@fontsource` through the bundle (`/assets/`), not `web/public/fonts` |
| P0-07 | done | PR #2 | CI ran on the `feature/` push |
| P0-06 | done | PR #2 | Runs in CI. Renaming the `x` key that `vm_enter` returns makes it exit 1 on "position restored after reload"; restored, it exits 0 |
| P0-08 | partial | PR #6 | The overlay lists calls and triangles by pass from the counter the benchmark reads (`createPassCounter`); percentile unit test in `npm test`; `perfLog(60)` download kept; with the overlay off and no `?bench=1` nothing is wrapped. Missing: the overlay screenshot at 390×844, the ≤ 0.2 ms cost with the overlay on (DESKTOP), one phone download |
| E2E-02 | partial | PR #2, E2E-01 PR | 38 realm checkpoints (new character, every main-quest step, after each boss, all uniques) and a full codex JSON, each continuing to its next step; three single-player files written by the game's own "Save to file": the mill cache (`solo-export.mjs`), and after `q_cookie` and after `q_gate` as the campaign bot left them, all opened by the fixtures test under today's schema. Missing: single-player files after Act I (the bot has no routes there yet), and the single-player files are opened, not played on to their next step |
| P0-11 | done | PR #2; feature/fix-save-zone-restore | `fixtures.test.mjs` in `npm test`; renaming the `quests` column fails 2 of 3 tests; v1 fixtures are covered by `rpc.test.mjs` B14. World entry loads the saved zone first; browser smoke checks all three solo files through Save/Load for exact zone and position, bag and recorded progression, including Harrenvale at (3002.19, 38.74). |
| MP-T0 | done | PR #5 | CI job `mp` runs four browser contexts against the local realm through MPT-01..22 in one job of 10 min 36 s, 8 min 24 s and 9 min 32 s on three consecutive CI runs of b17d0a2 (job limit 15), all 22 scenarios run each time; before the Playwright browser cache, one drawn frame in 40 once in play and shorter waits in the short run it took up to 14 min 24 s. `--deadline 9.5` reports a scenario not started by 9.5 minutes as not run rather than overrunning; `forge.test.mjs` in `npm test` asserts `forge()` is absent from the production bundle. Deviations from the specification §2.1: render-light mode is the `__veyr.renderMin()` hook armed by the driver, not `?test=1&render=min`; message counters are taken by the driver at each socket and `net()` reports `lease`, `q`, `stale` and `snapAge` as null |
| MP-T1 | done | PR #5 | `Docs/perf/MP_BASELINE_2026-11-29.md` filed from a long run: 6 pass (MPT-01, 02, 03, 04, 06, 12), 16 fail, with every check and the SEC results. Each of the 16 failures is filed as a GitHub issue (#12 to #27) and linked from the report. MPT-04, MPT-12 and MPT-13 turn on time limits and differ between runs on the slower CI runner; the CI gate holds MPT-02, 03 and 06 only |
| MP-T3 | done | PR #5 | `rpc.test.mjs` adds 10 tests against today's SQL: `vm_boss_reset` scaling and `vm_boss_hit` pricing at n = 1, 2, 3, 4, the four-fighter cap, and a 9 m/s roll for 0.46 s accepted by `vm_heartbeat`; 36 of 36 pass |
| E2E-01 | done | E2E-01 PR | `web/scripts/e2e/bot.mjs` with one route file per Act I quest plays `q_bell`, `q_cookie` and `q_gate` from the title screen through the real controls, with a checkpoint, report row and screenshot per main-quest step. Three complete runs on `10afe53` at low quality, 960x540 (48, 57 and 70 minutes under SwiftShader). It is not quick or sure at Cookie: 4, 5 and 9 attempts, the last being the final try allowed; no CI job, because a run is far over 15 minutes. Hooks added: `progress` (read-only) and the state field on `toys` |
| E2E-03 | partial | E2E-01 PR | `--kill-share` 0.5, 0.75 and 1.0 measured over Act I and filed in `Docs/design/sim/E2E-03_BOT_VS_SIMULATOR_2026-11-29.md`. Act I end XP is within 10% of the simulator at all three (-1%, -3%, -8%); XP at the Cookie fight is not (-20%, -26%, -39%), because the simulator counts foes off the road. Missing: every gate and boss after Act I (no routes for `q_oath` onward), so the `q_keep` and `q_wasteland` warnings at 50% (CP-08 turned the refusals into warnings) were not observed; grind time |
| EC-00 | done | PR #2 (from PR #3) | `npm run sim` reproduces the filed results, `RESULTS_2026-11-29_corrected.md`, exactly and prints crowns with caches, walls and bounties; pinned by snapshot tests and printed in CI. `--python` reproduces the first filing, `RESULTS_2026-11-29.md`, with the two faults of the Python model that the filed results put right |
| CP-02 | done | PR #2 | `endings.mjs` reaches both screens through `__veyr.ending()` at 844×390 and 1280×720 and runs in CI; screenshots are in the CI artefact |
| CP-06 | done | PR #2 | Hearthfen villagers renamed Harl, Edda, Old Mabry; `npcs.test.ts` fails on the old names |
| CP-08 | done | PR #2 | Main quests advise a level and no longer refuse for it, in `canStart` and in `vm_quest` (which returns `warn`); q_keep advises 10 and q_wasteland 14; the offer carries the warning line; side quests still refuse. `server/cp08.test.mjs` covers levels 9/10 and 13/14 on a save fixture; no save field changed. The simulator's gate table still measures against the filed 11 and 15 until EC-07 refiles the results |
| P0-03a | partial | PR #1 comment | Green CI run on head `eb6ca56` and the rollback deployment (`dpl_Gid31SjZcZ6ZRnfgBn3qfVfcSGtk` at `e8bc3ff`, re-checked 2026-11-29) are recorded on PR #1. Missing: smoke and harness output for that head; the smoke harness exists only on PR #2 |
| Q-01 | partial | PR #2 | Checklist and pull request template written. Missing: its first use, in the next release pull request |
| T-01 | partial | feature/MP-01-security | `systems/net/events.ts`, `runner.ts` and `index.ts` exist, but hold only the new Stage A rules, sequence counters and lease keeper (MP-01..03). Missing: the move itself; the existing handlers, heartbeat and runner duties are still in `Game.ts`, and `heartbeat.ts` does not exist |
| CB-00 | partial | claude/combat-stage1 | `engine/anim/markers.ts` (`hitWindow`, `trail`, `sfxAt`, `steps`, `speed`, `setClips`/`loadClips` for N-02 files) and `systems/combat/types.ts` (`AttackDef`, `Moveset`, `HitEvent`, `isHitEvent`), with contract doc blocks and unit tests. `Game.ts` takes every hit time from `hitWindow`, and (claude/combat-stage1) the swing trail (`trailOn`), the swing sound (`cuesDue`, from `sfxAt`), footsteps (`strideFor`/`stepIndex`, from `stride`/`steps`) and hit feedback (`swingHit` builds a `HitEvent` per connecting blow; `hitFeedback` gives sparks, floater, hit-stop and shake) through `systems/combat/cues.ts`; test hook `__veyr.hits()`. Behaviour-identical: unit tests pin the old numbers, and seeded `qa.mjs --seed 1 --fixed` combat logs are byte-identical before and after. Missing: T-02 (swing resolution still lives in `Game.ts`); the `hitAt` lint rule is documented, not enforced (no ESLint; it belongs after CB-01); procedural bosses (BS-00) not on the interface; `HitEvent.poise` is 0 until CB-03 |
| MP-01 | partial | feature/MP-01-security | Behind `veyrmarch.ff.mpA` (off for players, on in the MP driver). `systems/net/events.ts` refuses `hurt`, `hz`, `kill`, `breset`, `bmax` and snapshots from anyone but the zone's runner, never applies a peer's `flag` (it asks the server instead), takes a `parry` only for a blow the runner sent that player, and a `hit` only from a player in reach who was just seen to swing or cast. With four clients MPT-10 now passes (SEC-13) and in MPT-20 SEC-02, SEC-03, SEC-04 and SEC-05 pass; with the flag off all 22 scenarios give the baseline result. Missing: T-01 was not done, so the file holds only the new rules and `Game.ts` calls it; `revive` is not ignored but taken only from a player seen kneeling within 4 m; the server revive (MP-12) has since landed (PR #30), so this peer-revive guard predates it; the runner still applies the damage a `hit` names (capped at 80) and does not recompute it; `bhp` is not guarded (MP-07 replaces it); SEC-02/05/13 were run at n = 4 in the driver and at n = 2, 3, 4 only in unit tests |
| MP-02 | partial | feature/MP-01-security | Behind `veyrmarch.ff.mpA`. Every bundle carries `q` and `t`, every event an id; `room.ts` drops a bundle whose `q` is not above the last applied one from that sender and an event id seen in the last 256; `net()` reports `stale`, `dup` and each peer's `q`. Unit-tested. Missing: no driver scenario replays an old `q` (SEC-11), and MPT-08's duplicate check still fails because the driver's `forge()` sends each copy as a new event with a new id; MPT-04 was not run under reordering |
| MP-03 | partial | feature/MP-01-security | `vm_claim_runner` and three columns on `vm_members` in `schema.sql`: a 6 s lease per world and zone, renewed by the holder's claim every 2 s (not by the heartbeat, which cannot tell a second tab of the same character from the holder), given up on leaving the zone or the world; the heartbeat answer names the holder. With `veyrmarch.ff.mpA` the client takes its role and its snapshots from the lease. MPT-14 passes; 9 tests in `rpc.test.mjs` (n = 1..4, lapse, renewal, release, the old client's calls). Against a realm without the function the client falls back to the old election (all 22 scenarios run that way: MPT-14 fails as before, nothing else changes). The SQL for the owner is `web/server/migrations/MP-03_runner_lease.sql`; it has not been run on the live realm. Missing: in MPT-20 SEC-06 passes only when the forger does not itself hold the lease (the scenario does not pick who holds it); E2E-02 fixtures were not re-checked beyond `fixtures.test.mjs` |
| P0-13 | done | feature/P0-13-faster-load | `Game-*.js` cut from 1,306.02 kB to 435.48 kB minified (159.58 kB gzip) via dynamic `import()` for `world/dungeon.ts`, `play/boss.ts`, `engine/music.ts`, and `KTX2Loader` plus a `three` manual chunk; first-load JS before title interactive dropped 508,113 B → 472,402 B (HEADLESS Chromium, SwiftShader; not device performance). Adjacent zones/bosses preload on zone entry; `dist/sw.js` precaches all built chunks in background with `{ ignoreVary: true }` and loads title + `castle`/`kingdom` offline after one visit; `npm run check:bundle` enforces `Game-*.js < 900 kB` in CI. Verified: `tsc --noEmit`, `npm test` (228/228), `check:assets`, `check:bundle`, `smoke.mjs` (12/12), `endings.mjs` (4/4), `music.mjs` (31/31), `music-fight.mjs` (12/12) |
| MP-05 | partial | feature/MP-05-real-sessions | Enter and join issue a realm session. With Stage A on, clients require matching presence and a current session on the realm roster before dispatching bundles; older SQL keeps the legacy path. RPC, receiver and multiplayer driver checks cover issuance and unknown sessions. The owner migration has not been applied. Session IDs are visible labels, not proof that the broadcast came from that member. |
| MP-06 | done | feature/MP-06-hp-bounds | SEC-10 and legacy RPC coverage in rpc.test.mjs: decreases, timed regen, consumed heals, max HP, and re-applying schema and the additive MP-06 migration without changing saved health. Migration not applied to production |
| MP-15 | partial | PR #38 (GP-quests) | The shared side-mission flow, party kill and step credit, one-time rewards and late-join sync are implemented and covered by the RPC tests. Missing: MP-15 requires the MPT and SEC scenarios at n = 1, 2, 3, 4 and solo-equivalence MPT-26; no MPT scenario was added or run, and the four-client driver was not run locally. The pre-sync CI run on f25de09 passed 6/6 checks but did not verify these MP-15 scenarios. |
| GP-base-stations | done | feature/GP-base-stations | Headless SwiftShader: placed a Forge and chest in the build UI and crafted a Hearthforged Blade using stored copper. Unit and save fixture tests cover station, tier, online lock, chest consumption and rollback. Campaign simulation equals baseline. Realm support is tracked in issue #57. |
| GP-mining | partial | feature/GP-mining | Tier-gated instanced seams, Lanternvein Mine, Holt smelting, additive character persistence and idempotent realm strikes. The hosted realm migration and physical-device performance are not verified. |
| CP-04 | partial | GP-missions-kingdom | Four level 5–6 Harrenvale commissions use the existing town and countryside. Realm seed, legacy checkpoint and party-credit coverage included; EC-00 main-path XP is unchanged. The card-wide side-quest review and D16 changes are not part of this delivery. |
| CP-05 | partial | GP-missions-ch2 | Caldus offers three Chapter II party missions at levels 15–17, including The Last Drummer. These use existing places, foes, items and quest steps and are gated with the Chapter II roads. The other regional stories and full RT-10 review are outside this slice. |
| EC-02 | partial | feature/GP-new-items | Adds a tier-5 spear, tier-6 mace and tier-7 dagger, plus a Grave Iron shield and a boar drop used in a new healing meal. Catalog, realm crafting and old-save tests cover the expansion; EC-00 is unchanged. The full family-by-tier matrix and visual evidence remain open. |
| GP-building | partial | `feature/GP-building` | Fenced Single Player plot, snap-grid construction, functional props and additive per-character save. 232 tests and scripted building/chest transfers at 1280×720 and 390×844 passed. Headless SwiftShader Low: the plot goes from 1 to 3 calls with 200 pieces; the whole view goes from 130 calls / 399,008 triangles to 132 / 419,408 and remains above GX-A06. Physical pad and device frame times not checked. |
| U-01 | partial | feature/U-01-design-tokens | Tokens for colour, type, space, shape, motion and focus in `styles.css`; every `font-size`/`border-radius` in px, the gold/parchment/shade translucents and transition times now read a token, with computed styles on title, settings, single-player and bag unchanged against `main` at 1280×720. `?ui=sheet` draws the components; `ui-sheet.mjs` checks it at 390×844, 844×390, 1280×720 and 1920×1080 in CI. The focus ring sits behind `veyrmarch.ff.u01` (off). Missing: the controller navigation model, tokens for the one-off hex colours, four `rem` sizes and the display `clamp()` sizes, inline styles in `App.tsx`, VR-02 pixel diff, a phone and a pad pass, the HUD ≤ 1 ms measurement |
| U-20 | partial | feature/U-20-phone-layout | Behind `veyrmarch.ff.u20` (off). `ui-layout.mjs` (in CI) stands by a cache with the prompt, a hint and the objective up and compares bounding boxes with notch insets: on today's layout it finds 4 overlaps at 390×844 and 4 at 844×390; with the flag on, none, and every box is inside the safe area, at both phone sizes and at 1280×720 and 1920×1080. Missing: a layout grid (these are targeted rules), the zone title and banner still cross the objective in portrait while they show, boss bar and party list not measured, VR-02 pixel diff, a real phone and pad pass, the HUD ≤ 1 ms measurement |
| U-02 | partial | feature/U-02-living-title | Existing key art, drifting haze and canvas embers on the main menu only; reduced motion and hidden-tab pause checked. Before/after at 1280×720, 390×844 and 844×390; smoke covers solo creation and save/reload. Standalone HEADLESS Chromium/SwiftShader callback p95: 0.200/0.100/0.200 ms in that order; observed max 0.800/0.300/0.300 ms. The benchmark excludes raster/compositing; not device timing. No save-format changes. Pending PR CI and merge; live online play and physical devices not checked. |
| U-05 | partial | feature/U-05-loading-screens | Boot and pending zone travel show procedural regional art, existing ZONES lore and determinate or indeterminate progress. The UI follows the original load promise; cached travel has no loading screen. The browser check covers startup and a cold and cached road at 1280×720, 390×844 and 844×390. No new assets, save changes or multiplayer payload changes. Not merged; no real-device pass. |
| U-11 | partial | feature/U-11-painted-map | Procedural painted map with fog, inspectable pins and per-character Codex survey. Fixture tests cover legacy saves and populated round trips; browser tests cover keyboard, mouse and touch with screenshots at 1280×720, 390×844 and 844×390, including the short-landscape map opener. A local realm test verifies online character isolation and reconnect persistence. Missing: device performance budgets have not been measured |
| U-16 | partial | feature/U-16-death-screen | Painted death and respawn screen using U-01 tokens (`death.ts`, `DeathScreen` in `App.tsx`, tokenized `.vm-dead*` rules in `styles.css`). Shows "You fell", killer name when known, exact wake destination, "Nothing lost" + Much-Buried progress, online companion-revive notice over a non-blocking translucent vignette, and Wake on mouse, touch (>= 44 px), keyboard (`E`/`Enter`/`Space`), and gamepad (`A`/`Y`) with fade transition. Verified by `death.test.ts` (7/7) and `death-screen.mjs` (36/36 at 1280×720, 390×844, 844×390 in HEADLESS SwiftShader, wired into CI). Missing: real-device phone and physical gamepad pass. |

# Part B — Task cards

## Stage 0 — Verification, safety, benchmarks and save fixtures

### P0-02

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-02 / QA / 0 |
| Status | **done** (PR #2): `DECISIONS.md` D1–D21 all open; `check-decisions.mjs` runs in CI |
| Priority | P0 |
| Player-visible outcome | None directly; every blocked task knows whether it may start |
| Existing problem | Decisions D1–D21 exist only as recommendations in the plan; `Docs/programme/DECISIONS.md` does not exist yet |
| Intended behaviour | `DECISIONS.md` lists D1–D21 with status (open / approved / rejected), the owner's choice, date and reason; the plan §6 links to it |
| Implementation approach | Create the file from the plan §6 register with every status **open**. Only the owner changes a status (a commit by the owner, or a PR the owner approves with the text "approved D<n>"). |
| Files (verified) | `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` |
| New files | `Docs/programme/DECISIONS.md` |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Every decision row exists; all start "open"; a CI check (`web/scripts/check-decisions.mjs`) fails if a task card cites a decision missing from the file |
| Automated tests | The decision check script in CI |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Merged; the handover links it |

### T-00

| Field | Content |
| --- | --- |
| ID / lane / stage | T-00 / GP / 0 |
| Status | **partial** (PR #2): `rng.ts`, `?seed=N`, `__veyr.combatLog()`, unit test; every remaining `Math.random` is visual or ambient and listed in `rng.ts`. `qa.mjs --seed 1` now runs to the end (2 min) and writes its combat log. Missing: two identical logs. Two runs gave the same rolls in a different order (`4 4 6 4 4 6 4 4` against `4 4 4 4 6 5 4 4`), because which swing lands depends on real frame time; needs the fixed step from `?freeze=1` (BENCH-01) |
| Priority | P0 |
| Player-visible outcome | None (enables behaviour-identical refactors and deterministic benchmarks) |
| Existing problem | `Game.ts` calls `Math.random` 32 times, including damage spread, crit and loot visuals, so two runs cannot be compared |
| Intended behaviour | `rng()` from `engine/rng.ts` everywhere gameplay draws randomness; seeded by `?seed=N` (mulberry32), `Math.random` otherwise |
| Implementation approach | Add `engine/rng.ts` exporting `rng()` and `seedRng(n)`. Replace gameplay `Math.random` in `Game.ts`, `play/mobs.ts`, `play/boss.ts`, `play/bosses/*.ts`. Purely visual randomness (particles) may stay, listed in a comment. Add a combat event log hook `__veyr.combatLog()` (test mode). |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/play/mobs.ts`, `web/src/game/play/boss.ts`, `web/src/game/play/bosses/boe.ts`, `web/src/game/play/bosses/finlay.ts`, `web/src/game/play/bosses/graveking.ts` |
| New files | `web/src/game/engine/rng.ts` |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | With `?seed=1` two scripted runs of the existing `web/scripts/qa.mjs` produce identical combat logs; without a seed, behaviour is statistically unchanged (unit test: mean of 10k draws 0.5 ± 0.01) |
| Automated tests | Unit for `rng`; the harness log comparison |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | None |
| Security | Seed accepted only in test mode |
| Rollback / flag | Seed only with `?seed=` |
| Definition of done | A.1 |

### BENCH-01

| Field | Content |
| --- | --- |
| ID / lane / stage | BENCH-01 / QA / 0 |
| Status | **partial** (PR #6): Per-pass counting, `--run`/`--tier`/`--views`, `views.json`, `?bench=1`, `?freeze=1`, `?fixed=1`, the test hooks. Checked (HEADLESS): (1) the validation scene gives the exact expected counts on all three tiers and runs in CI; (2) two Low traversals on one commit agree exactly, the 2% tolerance is removed; (4) cold runs for 144 of 144 cells filed as `Docs/perf/BENCH_BASELINE_2026-11-29_cold.md`. Missing: (3) the Low traversal does not reproduce the 2026-11-29 baseline within ±2%: views 3 and 4 match exactly, view 1 is 161 calls against 254 because the old figure was read from the Hearthfen bed after the cold open, and calls in views 2, 5 and 6 are −3.00%, +6.85% and +5.53% from content merged since `eb6ca56`. Not run: the `?view=` device path on a device |
| Priority | P0 |
| Player-visible outcome | None directly (it makes every graphics and performance claim checkable) |
| Existing problem | No repeatable benchmark. V4 counts were taken in one traversal session; Medium counts are suspect because `renderer.info` resets per render call on multi-pass frames |
| Intended behaviour | `node web/scripts/bench.mjs --run cold\|warm\|traversal\|disposal --tier low\|medium\|high --viewport <w>x<h> --views 1-12` writes the report in `Docs/perf/README.md` §8 format |
| Implementation approach | Generalise `web/scripts/tour.mjs` and the reference `Docs/perf/bench-reference-2026-11-29.mjs`. Add `?bench=1` (pins the tier, disables the auto step-down, enables test hooks), `?seed=N`, `?freeze=1`. Implement the per-pass counting of README §3 (`info.autoReset=false`, a wrapper around `renderer.shadowMap.render`, labelled composer passes). Add test hooks `__veyr.spawnTest(kind,n)` and `__veyr.fakePeers(n)` (bench mode only). Freeze view coordinates in `web/scripts/bench/views.json`. Resolve Playwright from a dev dependency; block fonts.googleapis until P0-05. |
| Files (verified) | `web/scripts/tour.mjs`, `web/src/game/Game.ts`, `web/src/game/engine/post.ts`, `web/package.json` |
| New files | `web/scripts/bench.mjs`, `web/scripts/bench/views.json` |
| Assets | None |
| Dependencies | T-00 |
| Owner decisions | — |
| Acceptance criteria | (1) The method-validation scene in README §3 reports exact expected counts. (2) Two runs on one commit agree exactly. (3) The Low traversal of views 1–6 at 1280×720 reproduces the 2026-11-29 baseline within ±2%. (4) Cold runs exist for all twelve views × three tiers × four viewports (HEADLESS or DESKTOP) and are filed as `Docs/perf/BENCH_BASELINE_<date>.md` |
| Automated tests | The validation scene as a CI test; a CI job runs Low cold views 1–6 at 844×390 on every PR touching `engine/`, `world/` or `Game.ts` |
| Visual evidence | The run's own screenshots |
| Device / human testing | Open `?bench=1&view=1` once on a phone and download the JSON (proves the device path works; not a performance claim) |
| Performance | Bench mode adds no cost when the flag is absent (verified: identical counts with and without the build flag) |
| Save compatibility | None |
| Security | Test hooks compiled in but active only with `?bench=1`; they never touch realm RPCs |
| Rollback / flag | URL flag `?bench=1` |
| Definition of done | A.1 + the baseline file filed and linked from `Docs/perf/README.md` §9 |

### BENCH-02

| Field | Content |
| --- | --- |
| ID / lane / stage | BENCH-02 / QA / 0 |
| Status | **partial** (PR #6): `engine/tag.ts` with its unit test; category and owner tags; `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` (HEADLESS): 96.1% or more of calls and triangles attributed in every cold cell at 1280×720; the 20 heaviest meshes per view; the P0-12, PERF-04, G-13 and G-12a cards carry their figures. Missing: every program mapped to a constructor: 128 of 167 are; 10 shadow depth programs, 26 post-pass programs and one Lambert program per tier have no material in the scene graph |
| Priority | P0 |
| Player-visible outcome | None directly; tells Stage 2 exactly what to cut |
| Existing problem | The causes of 254 calls / 779k triangles and of 36 vs 108 programs are unattributed |
| Intended behaviour | A report per view: calls and triangles by pass and by category (terrain, foliage, building, prop, actor, fx, water, sky, ui); the 20 heaviest meshes; the program list with cache keys and which material created each |
| Implementation approach | Tag `userData.cat` and `userData.owner` where meshes are built (`engine/kit.ts` `ChunkBatch`, `Scatter`, `Batch`; zone builders; `engine/models.ts`; `engine/fx.ts`, `engine/particles.ts`). Extend `__veyr.heavy` to aggregate by tag. Hash `program.cacheKey` and map back to material constructors. |
| Files (verified) | `web/src/game/engine/kit.ts`, `web/src/game/engine/models.ts`, `web/src/game/engine/fx.ts`, `web/src/game/engine/particles.ts`, `web/src/game/world/overworld.ts`, `web/src/game/world/zones/index.ts`, `web/src/game/Game.ts` |
| New files | `Docs/perf/BUDGET_ATTRIBUTION_<date>.md` |
| Assets | None |
| Dependencies | BENCH-01 |
| Owner decisions | — |
| Acceptance criteria | ≥ 95% of calls and triangles attributed to a category; every program mapped to a constructor; the P0-12, PERF-04, G-13 and G-12a cards are updated with their expected savings from this data |
| Automated tests | Unit: tagging helper |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Tags are plain object fields; no runtime cost |
| Save compatibility | None |
| Security | None |
| Rollback / flag | — |
| Definition of done | Report filed; the four cards updated in the same PR |

### P0-04 (replaces P0-14)

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-04 / QA / 0 |
| Status | **done** (PR #2): Register, notices and the CI check: 31 of 31 files; an unregistered file exits 1; every lockfile package states an accepted licence. Painted key art is still "provenance: ask owner" (gate item 12) |
| Priority | P0 |
| Player-visible outcome | None (licences and provenance are clean before any new asset lands) |
| Existing problem | 14 GLB files (KayKit Adventurers and Skeletons, Quaternius animals; CC0), 12 painted WebP images, fonts and libraries have no register |
| Intended behaviour | `THIRD_PARTY_NOTICES.md` and `Docs/art/ASSET_REGISTER.csv` (path, source URL, licence, author, version/date, modifications, AI-assisted y/n with tool and clean-up); CI fails on an unregistered file under `web/public` |
| Implementation approach | Script `web/scripts/check-assets.mjs` walks `web/public` and compares with the CSV; also checks `package.json` licences with `license-checker`-style output. Where provenance of the painted key art cannot be established from the repository, mark "provenance: ask owner" — never guess. Also covers former P0-14. |
| Files (verified) | `.github/workflows/ci.yml`, `web/public/models`, `web/public/art` |
| New files | `THIRD_PARTY_NOTICES.md`, `Docs/art/ASSET_REGISTER.csv`, `web/scripts/check-assets.mjs` |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Every file under `web/public` has a row; adding an unregistered file fails CI; no "unknown" licence for a dependency |
| Automated tests | The check script in CI |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### P0-05

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-05 / UI / 0 |
| Status | **done** (PR #2): Smoke asserts no Google Fonts request and that a reload with the network off draws in Cinzel and Alegreya Sans. Deviation: the files come from `@fontsource` through the bundle (`/assets/`), not `web/public/fonts` |
| Priority | P0 |
| Player-visible outcome | The game's fonts load offline and with no third-party request |
| Existing problem | Cinzel and Alegreya Sans load from Google Fonts; in headless runs this request even hangs page loads |
| Intended behaviour | Fonts served from `web/public/fonts`, cached by the service worker |
| Implementation approach | Download the OFL font files (woff2, Latin subset), add `@font-face` in `web/src/styles.css`, remove the Google link from `web/index.html`, add the files to `web/public/sw.js` precache, register in P0-04. |
| Files (verified) | `web/index.html`, `web/src/styles.css`, `web/public/sw.js` |
| New files | `web/public/fonts/` |
| Assets | As listed under New files |
| Dependencies | P0-04 |
| Owner decisions | — |
| Acceptance criteria | Zero requests to `fonts.googleapis.com`/`gstatic` (network log); text renders with the network blocked after the first load |
| Automated tests | A.1 + a Playwright network-block check |
| Visual evidence | Title and HUD screenshots identical within 1% (README §7) |
| Device / human testing | — |
| Performance | Download before title does not grow by more than the font files (≤ 120 kB) |
| Save compatibility | — |
| Security | Removes a third-party request |
| Rollback / flag | — (revert) |
| Definition of done | A.1 |

### P0-07

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-07 / QA / 0 |
| Status | **done** (PR #2): CI ran on the `feature/` push |
| Priority | P0 |
| Player-visible outcome | Agent branches get CI |
| Existing problem | CI push triggers are `main`, `claude/**`, `slice/**`; `devin/**` pushes run nothing |
| Intended behaviour | CI runs on pushes to `devin/**` and `feature/**` |
| Implementation approach | Add the patterns to `.github/workflows/ci.yml` `on.push.branches`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | A push to a `feature/` branch shows a CI run |
| Automated tests | The run itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### P0-06

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-06 / QA / 0 |
| Status | **done** (PR #2): Runs in CI. Renaming the `x` key that `vm_enter` returns makes it exit 1 on "position restored after reload"; restored, it exits 0 |
| Priority | P0 |
| Player-visible outcome | Fewer broken builds reach players |
| Existing problem | No browser test runs in CI |
| Intended behaviour | Title → new solo character → world → one swing that damages a wolf (via `teleport`) → save → reload → position and inventory restored |
| Implementation approach | Playwright script using the BENCH-01 setup and `__veyr` hooks; runs headless in CI. |
| Files (verified) | `.github/workflows/ci.yml`, `web/src/game/Game.ts` |
| New files | `web/scripts/smoke.mjs` |
| Assets | None |
| Dependencies | P0-07, BENCH-01 |
| Owner decisions | — |
| Acceptance criteria | < 10 min in CI; a deliberately broken save field makes it fail |
| Automated tests | Itself |
| Visual evidence | Final screenshot attached as an artefact |
| Device / human testing | — |
| Performance | — |
| Save compatibility | It is the first save check |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### P0-08

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-08 / UI / 0 |
| Status | **partial** (PR #6): The overlay lists calls and triangles by pass from the counter the benchmark reads (`createPassCounter`); percentile unit test in `npm test`; `perfLog(60)` download kept; with the overlay off and no `?bench=1` nothing is wrapped. Missing: the overlay screenshot at 390×844, the ≤ 0.2 ms cost with the overlay on (DESKTOP), one phone download |
| Priority | P0 |
| Player-visible outcome | Developers and testers can see performance on any device |
| Existing problem | No in-game performance readout |
| Intended behaviour | Settings > Developer toggle: fps, frame p50/p95/p99, calls and triangles by pass, programs, textures, geometries, heap; `__veyr.perfLog(60)` downloads JSON |
| Implementation approach | Reuse the BENCH-01 per-pass counters; overlay in `App.tsx`; ring buffer of frame times in `Game.ts`. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-01 |
| Owner decisions | — |
| Acceptance criteria | Values match BENCH-01 output for the same view; a phone can download the log |
| Automated tests | Unit for the percentile maths |
| Visual evidence | Screenshot of the overlay at 390×844 |
| Device / human testing | One phone download |
| Performance | Overlay off: zero cost; on: ≤ 0.2 ms (DESKTOP) |
| Save compatibility | Setting stored in `veyrmarch.settings`, additive |
| Security | — |
| Rollback / flag | Off by default |
| Definition of done | A.1 |

### E2E-02

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-02 / QA / 0 |
| Status | **partial** (PR #2, E2E-01 PR): 38 realm checkpoints (new character, every main-quest step, after each boss, all uniques) and a full codex JSON, each continuing to its next step; three single-player files written by the game's own "Save to file": the mill cache (`solo-export.mjs`), and after `q_cookie` and after `q_gate` as the campaign bot left them, all opened by the fixtures test under today's schema. Missing: single-player files after Act I (the bot has no routes there yet), and the single-player files are opened, not played on to their next step |
| Priority | P0 |
| Player-visible outcome | Existing players never lose progress |
| Existing problem | Upcoming gameplay, quest and SQL changes can strand in-progress saves; no fixtures exist from the current build |
| Intended behaviour | Fixtures from **today's build**: solo PGlite exports and realm SQL dumps at new character; each main-quest step of `q_bell`…`q_wasteland`; after each boss; with every unique owned; with Codex fields (`tal`, `fd`, `b`, `bn`, marks) populated; local codex JSON for each |
| Implementation approach | Drive the game with the harness and test hooks; export via the existing "save to file"; dump the local realm with `pg_dump` of `vm_*`; commit under `web/server/fixtures/e2e/`. |
| Files (verified) | `web/server/fixtures` |
| New files | `web/server/fixtures/e2e/`, `web/scripts/e2e/capture.mjs` |
| Assets | None |
| Dependencies | P0-06 |
| Owner decisions | — |
| Acceptance criteria | Every fixture loads in today's build and continues to its next step (scripted) |
| Automated tests | Loader test over all fixtures |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Defines the compatibility baseline |
| Security | Fixtures contain no real player data (synthetic characters only) |
| Rollback / flag | — |
| Definition of done | Merged **before** any task that changes quests, items, progression, Codex or SQL (enforced by those cards' dependencies) |

### P0-11

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-11 / QA / 0 |
| Status | **done** (PR #2; feature/fix-save-zone-restore): `fixtures.test.mjs` in `npm test`; renaming the `quests` column fails 2 of 3 tests; v1 fixtures are covered by `rpc.test.mjs` B14. World entry loads the saved zone first; browser smoke checks all three solo files through Save/Load for exact zone and position, bag and recorded progression, including Harrenvale at (3002.19, 38.74). |
| Priority | P0 |
| Player-visible outcome | Save breaks are caught before players see them |
| Existing problem | Only `web/server/fixtures/v1-*` exist and the solo loader is not tested |
| Intended behaviour | `npm test` loads every E2E-02 fixture and the v1 fixtures through PGlite and the client loader |
| Implementation approach | Extend `web/server/rpc.test.mjs` (or a new `fixtures.test.mjs`) to load each fixture and call `vm_enter`/`vm_heartbeat`; add a client-loader unit test for `loadCodex` with each codex JSON. |
| Files (verified) | `web/server/rpc.test.mjs`, `web/src/game/data/codex.ts` |
| New files | `web/server/fixtures.test.mjs` |
| Assets | None |
| Dependencies | E2E-02 |
| Owner decisions | — |
| Acceptance criteria | Removing or renaming any save field fails CI |
| Automated tests | Itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Core purpose |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### MP-T0

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T0 / SV / 0 |
| Status | **done** (PR #5): CI job `mp` runs four browser contexts against the local realm through MPT-01..22 in one job of 10 min 36 s, 8 min 24 s and 9 min 32 s on three consecutive CI runs of b17d0a2 (job limit 15), all 22 scenarios run each time; before the Playwright browser cache, one drawn frame in 40 once in play and shorter waits in the short run it took up to 14 min 24 s. `--deadline 9.5` reports a scenario not started by 9.5 minutes as not run rather than overrunning; `forge.test.mjs` in `npm test` asserts `forge()` is absent from the production bundle. Deviations from the specification §2.1: render-light mode is the `__veyr.renderMin()` hook armed by the driver, not `?test=1&render=min`; message counters are taken by the driver at each socket and `net()` reports `lease`, `q`, `stale` and `snapAge` as null |
| Priority | P0 |
| Player-visible outcome | None (multi-client testing possible) |
| Existing problem | No way to run several clients against one realm in CI |
| Intended behaviour | Four browser contexts against the local realm in one CI job; `__veyr.net()`, `encounter()`, test-only `forge()`; driver library |
| Implementation approach | As `MULTIPLAYER_TEST_SPECIFICATION.md` §2.1: render-light test mode, local realm via `web/server/dev-server.mjs` and `web/server/db.mjs`, Playwright contexts. |
| Files (verified) | `web/server/dev-server.mjs`, `web/server/db.mjs`, `web/src/game/Game.ts`, `web/src/net/realm.ts`, `web/src/net/room.ts` |
| New files | `web/scripts/mp/driver.mjs` |
| Assets | None |
| Dependencies | P0-06 |
| Owner decisions | — |
| Acceptance criteria | Four contexts run in one CI job in < 15 min |
| Automated tests | Itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | `forge()` exists only in test builds; a unit test asserts it is absent from production bundles |
| Rollback / flag | Test mode only |
| Definition of done | A.1 |

### MP-T1

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T1 / SV / 0 |
| Status | **done** (PR #5): `Docs/perf/MP_BASELINE_2026-11-29.md` filed from a long run: 6 pass (MPT-01, 02, 03, 04, 06, 12), 16 fail, with every check and the SEC results. Each of the 16 failures is filed as a GitHub issue (#12 to #27) and linked from the report. MPT-04, MPT-12 and MPT-13 turn on time limits and differ between runs on the slower CI runner; the CI gate holds MPT-02, 03 and 06 only |
| Priority | P0 |
| Player-visible outcome | None (an honest multiplayer baseline) |
| Existing problem | Nobody knows which MPT scenarios pass today |
| Intended behaviour | MPT-01…MPT-22 run against today's code; each marked pass or fail |
| Implementation approach | Implement the scenarios in the MP-T0 driver; failures filed as issues, not fixed here. |
| Files (verified) | `web/scripts/mp/driver.mjs` |
| New files | `Docs/perf/MP_BASELINE_<date>.md` |
| Assets | None |
| Dependencies | MP-T0 |
| Owner decisions | — |
| Acceptance criteria | Report filed with the failing list |
| Automated tests | Itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | SEC results recorded as "today fails" where expected |
| Rollback / flag | — |
| Definition of done | Report filed |

### MP-T3

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T3 / SV / 0 |
| Status | **done** (PR #5): `rpc.test.mjs` adds 10 tests against today's SQL: `vm_boss_reset` scaling and `vm_boss_hit` pricing at n = 1, 2, 3, 4, the four-fighter cap, and a 9 m/s roll for 0.46 s accepted by `vm_heartbeat`; 36 of 36 pass |
| Priority | P0 |
| Player-visible outcome | Boss scaling is tested at every party size |
| Existing problem | `rpc.test.mjs` boss tests skip the 3-fighter case and the per-n multiplier |
| Intended behaviour | Tests for n = 1, 2, 3, 4 of `vm_boss_reset` scaling and `vm_boss_hit` pricing; plus the movement check (a 9 m/s roll for 0.46 s is accepted) |
| Implementation approach | Extend `web/server/rpc.test.mjs`. |
| Files (verified) | `web/server/rpc.test.mjs` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Tests pass at n = 1–4 against today's SQL |
| Automated tests | Itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### E2E-01

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-01 / QA / 0 |
| Status | **done** (E2E-01 PR): `web/scripts/e2e/bot.mjs` with one route file per Act I quest plays `q_bell`, `q_cookie` and `q_gate` from the title screen through the real controls, with a checkpoint, report row and screenshot per main-quest step. Three complete runs on `10afe53` at low quality, 960x540 (48, 57 and 70 minutes under SwiftShader). It is not quick or sure at Cookie: 4, 5 and 9 attempts, the last being the final try allowed; no CI job, because a run is far over 15 minutes. Hooks added: `progress` (read-only) and the state field on `toys` |
| Priority | P0 |
| Player-visible outcome | None (a bot that plays the campaign) |
| Existing problem | No route-driven campaign bot exists |
| Intended behaviour | Route files, combat and boss routines, checkpoints and a report (E2E spec §1) |
| Implementation approach | Build on the MP-T0 driver and `__veyr` hooks; routes per quest in `web/scripts/e2e/routes/*.json`. |
| Files (verified) | `web/scripts/mp/driver.mjs` |
| New files | `web/scripts/e2e/bot.mjs`, `web/scripts/e2e/routes/` |
| Assets | None |
| Dependencies | MP-T0, T-00 |
| Owner decisions | — |
| Acceptance criteria | The bot completes Act I from the title on today's build |
| Automated tests | Itself |
| Visual evidence | Checkpoint screenshots |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Uses fresh characters |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### E2E-03

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-03 / QA / 0 |
| Status | **partial** (E2E-01 PR): `--kill-share` 0.5, 0.75 and 1.0 measured over Act I and filed in `Docs/design/sim/E2E-03_BOT_VS_SIMULATOR_2026-11-29.md`. Act I end XP is within 10% of the simulator at all three (-1%, -3%, -8%); XP at the Cookie fight is not (-20%, -26%, -39%), because the simulator counts foes off the road. Missing: every gate and boss after Act I (no routes for `q_oath` onward), so the `q_keep` and `q_wasteland` warnings at 50% (CP-08 turned the refusals into warnings) were not observed; grind time |
| Priority | P0 |
| Player-visible outcome | None (a measured campaign baseline) |
| Existing problem | Bottlenecks are known only from simulation |
| Intended behaviour | Test A bot runs today's build to the Grave King with the four main-path profiles of the quest map §5.1 (50%, 75%, 100% of foes) |
| Implementation approach | Run E2E-01 with kill-share parameters; record XP at each gate, refusals and grind time. |
| Files (verified) | `web/scripts/e2e/bot.mjs` |
| New files | — |
| Assets | None |
| Dependencies | E2E-01 |
| Owner decisions | — |
| Acceptance criteria | Report filed; the bot's XP at each gate agrees with the simulator (`Docs/design/sim/`) within 10%; at 50% it is refused `q_keep` and `q_wasteland` as predicted |
| Automated tests | Itself |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report filed |

### EC-00

| Field | Content |
| --- | --- |
| ID / lane / stage | EC-00 / QA / 0 |
| Status | **done** (PR #2 (from PR #3)): `npm run sim` reproduces the filed results, `RESULTS_2026-11-29_corrected.md`, exactly and prints crowns with caches, walls and bounties; pinned by snapshot tests and printed in CI. `--python` reproduces the first filing, `RESULTS_2026-11-29.md`, with the two faults of the Python model that the filed results put right |
| Priority | P0 |
| Player-visible outcome | Balance changes are predictable |
| Existing problem | The simulator exists only as reference Python in `Docs/design/sim/` |
| Intended behaviour | `node web/scripts/sim/campaign.mjs` reproduces `Docs/design/sim/RESULTS_2026-11-29.md` exactly from the data files and prints it in CI; adds caches, walls and bounties to crowns |
| Implementation approach | Port the reference model (parse `seed.sql`, import the TS data directly). Keep the five profiles. |
| Files (verified) | `web/server/seed.sql`, `web/src/game/data/quests.ts`, `web/src/game/data/bosses.ts`, `web/src/game/data/progression.ts`, `web/src/game/data/explore.ts`, `web/src/game/data/mining.ts` |
| New files | `web/scripts/sim/campaign.mjs` |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Output equals the reference results for `eb6ca56`; CI prints the before/after table on every PR touching XP, loot, quests or prices |
| Automated tests | Snapshot test of the output |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### CP-02

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-02 / UI / 0 |
| Status | **done** (PR #2): `endings.mjs` reaches both screens through `__veyr.ending()` at 844×390 and 1280×720 and runs in CI; screenshots are in the CI artefact |
| Priority | P0 |
| Player-visible outcome | The game ends with the right words |
| Existing problem | After the Grave King the ending shows Finlay's text and "TO BE CONTINUED" |
| Intended behaviour | After `q_wasteland`: "The Grave King has fallen. The salt road waits." (approved facts only; gameplay design §9A). After `q_keep` online without Chapter II: Finlay's text as today |
| Implementation approach | `App.tsx` `Ending` takes an `ending: "finlay" \| "graveking"` prop; the two triggers in `Game.ts` (`mode = "end"` at ≈ lines 3534 and 4789) pass it. |
| Files (verified) | `web/src/App.tsx`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | The harness reaches both endings through test hooks; screenshots of both |
| Automated tests | A.1 + harness |
| Visual evidence | Both ending screens at 844×390 and 1280×720 |
| Device / human testing | — |
| Performance | — |
| Save compatibility | None (no stored field) |
| Security | — |
| Rollback / flag | — (revert) |
| Definition of done | A.1 |

### CP-06

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-06 / GP / 0 |
| Status | **done** (PR #2): Hearthfen villagers renamed Harl, Edda, Old Mabry; `npcs.test.ts` fails on the old names |
| Priority | P1 |
| Player-visible outcome | Hearthfen villagers are no longer confused with story characters |
| Existing problem | Hearthfen villagers v1–v3 are called Holt, Elspeth and Old Maree, the same names as story NPCs elsewhere |
| Intended behaviour | v1 Holt → Harl, v2 Elspeth → Edda, v3 Old Maree → Old Mabry |
| Implementation approach | Edit `play/npcs.ts`; add a unit test that no NPC name repeats across all NPC tables. |
| Files (verified) | `web/src/game/play/npcs.ts` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | The uniqueness test passes |
| Automated tests | Unit |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | NPC names are not saved |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### CP-08

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-08 / SV / 0 |
| Status | **done** (PR #2): Main quests advise a level and no longer refuse for it, in `canStart` and in `vm_quest` (which returns `warn`); q_keep advises 10 and q_wasteland 14; the offer carries the warning line; side quests still refuse. `server/cp08.test.mjs` covers levels 9/10 and 13/14 on a save fixture; no save field changed. The simulator's gate table still measures against the filed 11 and 15 until EC-07 refiles the results |
| Priority | P0 |
| Player-visible outcome | No forced grinding on the main path |
| Existing problem | `vm_quest` refuses main quests below their level; simulation: a main-path player killing 50% of foes is 88 XP short of `q_keep` and 1,438 short of `q_wasteland`; 75% is 760 short |
| Intended behaviour | Main quests (`main: true`) start below their `level`; the offer shows "The road ahead is dangerous. You are level N; level M is advised." Side quests keep their hard gate. Recommended levels: `q_keep` 10, `q_wasteland` 14 (quest map §5.1) |
| Implementation approach | Server: in `vm_quest` start, skip the level check when `def->>'main' = 'true'` and return `warn: true`. Client: `systems/quests.ts` `canStart` mirrors it. Data: `q_keep.level` 11 → 10, `q_wasteland.level` 15 → 14 in `data/quests.ts`; regenerate the seed with `web/server/gen-seed.mjs`. Replace the objective text at `Game.ts` ≈ line 1083 so it no longer tells the player to grind. |
| Files (verified) | `web/server/schema.sql`, `web/server/seed.sql`, `web/server/gen-seed.mjs`, `web/src/game/systems/quests.ts`, `web/src/game/data/quests.ts`, `web/src/game/Game.ts`, `web/server/rpc.test.mjs`, `web/src/game/systems/quests.test.ts` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02, P0-11, EC-00 |
| Owner decisions | — |
| Acceptance criteria | A level-9 character can start `q_keep` with the warning; a level-13 character can start `q_wasteland` with the warning; a level-10/14 character sees no warning; side quests still refuse below level; EC-00 shows no XP change |
| Automated tests | RPC test + quests unit test; E2E PM-02 |
| Visual evidence | Offer screenshot with the warning |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No stored change; fixtures refused today can now start |
| Security | Server still validates prerequisites and steps |
| Rollback / flag | — (data and SQL; rollback = revert, realm migration only with the next approved migration) |
| Definition of done | A.1 |

### P0-03a

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-03a / QA / 0 |
| Status | **partial** (PR #1 comment): Green CI run on head `eb6ca56` and the rollback deployment (`dpl_Gid31SjZcZ6ZRnfgBn3qfVfcSGtk` at `e8bc3ff`, re-checked 2026-11-29) are recorded on PR #1. Missing: smoke and harness output for that head; the smoke harness exists only on PR #2 |
| Priority | P0 |
| Player-visible outcome | None (evidence before the branch decision) |
| Existing problem | PR #1 (`devin/veyrmarch-overhaul` → `main`, head `eb6ca56`, open) has no recorded CI result on its head |
| Intended behaviour | The PR carries a green CI run on its head commit, the smoke and harness outputs, and the rollback deployment id |
| Implementation approach | Re-run CI on the PR head; attach artefacts. **No merge.** |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | P0-06, P0-07 |
| Owner decisions | — |
| Acceptance criteria | The PR shows the check, the artefacts and the rollback deployment id recorded (the last production on a different commit is `dpl_Gid31SjZcZ6ZRnfgBn3qfVfcSGtk` at `e8bc3ff`; re-check at the time) |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Evidence posted on the PR |

### P0-03b

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-03b / QA / 0 |
| Priority | P0 |
| Player-visible outcome | Production is built from `main` |
| Existing problem | Production deploys from `devin/veyrmarch-overhaul`; `main` is 98 commits behind |
| Intended behaviour | `main` fast-forwards to `eb6ca56`; the owner switches Vercel's production branch to `main` |
| Implementation approach | Owner action in GitHub and Vercel. Devin only prepares the checklist (Q-01). |
| Files (verified) | — |
| New files | — |
| Assets | None |
| Dependencies | P0-03a |
| Owner decisions | D3 |
| Acceptance criteria | The production deployment's `githubCommitRef` is `main` at the same commit; live asset hashes unchanged |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | Owner opens the live site |
| Performance | — |
| Save compatibility | No data change |
| Security | — |
| Rollback / flag | Rollback: promote the previous deployment |
| Definition of done | Owner confirms |

### P0-03c

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-03c / QA / 0 |
| Priority | P0 |
| Player-visible outcome | Nobody can break production with a direct push |
| Existing problem | No branch protection |
| Intended behaviour | `main` requires PRs and green checks; no force push |
| Implementation approach | Owner sets branch protection; feature branches deploy as previews only. |
| Files (verified) | — |
| New files | — |
| Assets | None |
| Dependencies | P0-03b |
| Owner decisions | D3 |
| Acceptance criteria | A direct push to `main` is refused |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Core purpose |
| Rollback / flag | — |
| Definition of done | Owner confirms |

### Q-01

| Field | Content |
| --- | --- |
| ID / lane / stage | Q-01 / QA / 0 |
| Status | **partial** (PR #2): Checklist and pull request template written. Missing: its first use, in the next release pull request |
| Priority | P0 |
| Player-visible outcome | Releases are repeatable and reversible |
| Existing problem | No release checklist |
| Intended behaviour | `Docs/ops/RELEASE_CHECKLIST.md` used for every production deploy: build hash, CI links, database migration steps (if any, owner-approved), rollback deployment id, post-release smoke |
| Implementation approach | Write the checklist; reference it from the PR template. |
| Files (verified) | — |
| New files | `Docs/ops/RELEASE_CHECKLIST.md`, `.github/pull_request_template.md` |
| Assets | None |
| Dependencies | P0-03a |
| Owner decisions | — |
| Acceptance criteria | The checklist is used in the next release PR |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Lists the save fixtures run |
| Security | No secrets in the checklist |
| Rollback / flag | — |
| Definition of done | A.1 |

### P0-01

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-01 / QA / 0 |
| Priority | P1 |
| Player-visible outcome | A new reader learns in the first screen what the production game is |
| Existing problem | README, PROJECT_AUDIT and KNOWN_ISSUES still describe the earlier Unity-first state in places |
| Intended behaviour | README top rewritten; TD-010 closed; PROJECT_AUDIT marked superseded; OVERHAUL_NOTES numbers corrected to the benchmark package |
| Implementation approach | Documentation edit after D2. |
| Files (verified) | `README.md`, `TECHNICAL_DEBT.md`, `PROJECT_AUDIT.md`, `KNOWN_ISSUES.md`, `Docs/programme/OVERHAUL_NOTES.md` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | D2 |
| Acceptance criteria | Owner reads and accepts |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Merged |

### P0-09

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-09 / QA / 0 |
| Priority | P0 |
| Player-visible outcome | Real frame-rate evidence on real phones |
| Existing problem | No device has ever been measured |
| Intended behaviour | DEVICE runs of `Docs/perf/README.md` §6 on every reference device: views 1–12 at each tier, the 30-minute thermal run and a Boe fight |
| Implementation approach | Use the BENCH-01 `?bench=1` URL and the P0-08 log. Testers follow `Docs/perf/DEVICE_PROTOCOL.md` (new). |
| Files (verified) | — |
| New files | `Docs/perf/DEVICE_PROTOCOL.md`, `Docs/perf/DEVICE_BASELINE_<date>.md` |
| Assets | None |
| Dependencies | BENCH-01, P0-08 |
| Owner decisions | D6 |
| Acceptance criteria | A table with measured values, device model, browser version and thermal notes for every device; nothing estimated |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | Core purpose |
| Performance | Core purpose |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report filed; Stage 2 performance exit uses it |

### P0-10

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-10 / QA / 0 |
| Priority | P1 |
| Player-visible outcome | Crashes are seen and fixed |
| Existing problem | No error reporting |
| Intended behaviour | Uncaught errors and WebGL context loss reported with build hash, tier and zone; no personal data; opt-out in Settings |
| Implementation approach | The provider chosen in D7, loaded lazily; a privacy note in Settings. |
| Files (verified) | `web/src/main.tsx`, `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | P0-08 |
| Owner decisions | D7 |
| Acceptance criteria | A test error from a preview deploy appears in the dashboard; opt-out stops it |
| Automated tests | Unit for the payload scrubber |
| Visual evidence | — |
| Device / human testing | — |
| Performance | ≤ 15 kB gzip, loaded after first play |
| Save compatibility | Opt-out setting additive |
| Security | No personal data (scrubber test) |
| Rollback / flag | Off until D7 approved |
| Definition of done | A.1 |

### MP-T2

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T2 / SV / 0 |
| Priority | P0 |
| Player-visible outcome | Multiplayer can be tested on real infrastructure without touching production |
| Existing problem | No Supabase test project |
| Intended behaviour | A test project seeded from `schema.sql` and `seed.sql`, with a reset script that refuses the production project reference |
| Implementation approach | Owner creates the project (D9); Devin writes `web/server/reset-test.mjs` with a hard-coded production-ref guard; secrets go into CI only. |
| Files (verified) | — |
| New files | `web/server/reset-test.mjs` |
| Assets | None |
| Dependencies | MP-T0 |
| Owner decisions | D9 |
| Acceptance criteria | The reset script refuses the production ref (unit test); an L4 run is possible |
| Automated tests | Guard unit test |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Never touches production |
| Security | Production guard |
| Rollback / flag | — |
| Definition of done | A.1 |

## Stage 1 — Core movement, input and combat

### T-01

| Field | Content |
| --- | --- |
| ID / lane / stage | T-01 / SV / 1 |
| Status | **partial** (feature/MP-01-security): `systems/net/events.ts`, `runner.ts` and `index.ts` exist, but hold only the new Stage A rules, sequence counters and lease keeper (MP-01..03). Missing: the move itself; the existing handlers, heartbeat and runner duties are still in `Game.ts`, and `heartbeat.ts` does not exist |
| Priority | P0 |
| Player-visible outcome | None (multiplayer work no longer collides with the game loop) |
| Existing problem | The networking paths live inside the 5,377-line `Game.ts` closure, so every MP task edits the same file as combat |
| Intended behaviour | Identical behaviour |
| Implementation approach | Move verbatim `livePeers`, `netHurt`, `rpc`, `netError`, `setItems`, `lootDrops`, `charFlag`, `memberFlag`, `worldFlag`, `applyWorldFlag`, `claimKill`, `bossHit`, `finishBoss`, `netState`, `worldSnap`, `onBundle`, `onEvent`, `syncPeers`, `heartbeat`, `runnerDuties`, `applyRole`, `netFrame` (≈ lines 4021–4475) into `systems/net/` (`events.ts`, `heartbeat.ts`, `runner.ts`, `index.ts`) behind a typed `NetHost` interface exposing exactly what they read and write today. No logic edits in the same PR; one PR per file moved if the diff exceeds 600 lines. |
| Files (verified) | `web/src/game/Game.ts` |
| New files | `web/src/game/systems/net/events.ts`, `web/src/game/systems/net/heartbeat.ts`, `web/src/game/systems/net/runner.ts`, `web/src/game/systems/net/index.ts` |
| Assets | None |
| Dependencies | T-00, P0-06, MP-T1 |
| Owner decisions | — |
| Acceptance criteria | One unit test per `onEvent` kind with a fake host; Seeded harness logs identical before and after with `?seed=1`; MP-T1 scenarios give the same pass/fail list |
| Automated tests | New unit tests + MP-T1 re-run |
| Visual evidence | — |
| Device / human testing | — |
| Performance | No measurable change (BENCH Low view 1 counts identical) |
| Save compatibility | None |
| Security | No behaviour change |
| Rollback / flag | — (revert) |
| Definition of done | A.1 |

### T-02

| Field | Content |
| --- | --- |
| ID / lane / stage | T-02 / GP / 1 |
| Priority | P0 |
| Player-visible outcome | None (combat can change safely) |
| Existing problem | Combat resolution is spread through `Game.ts` |
| Intended behaviour | Identical behaviour |
| Implementation approach | Move `attack`, `marked`, `resolveSwing`, `onMobHit`, `killHeal`, `castEmber`, `launchBolt`, `updateBolts`, `hurtPlayer`, `softLock`, `lockPos`, `lockCandidates`, `toggleLock`, `updateLock` (≈ lines 2233–2675) into `systems/combat/` (`attack.ts`, `hit.ts`, `hurt.ts`, `lock.ts`) behind a `CombatHost` interface. No logic edits. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/rules.ts` |
| New files | `web/src/game/systems/combat/attack.ts`, `web/src/game/systems/combat/hit.ts`, `web/src/game/systems/combat/hurt.ts`, `web/src/game/systems/combat/lock.ts` |
| Assets | None |
| Dependencies | T-00, P0-06 |
| Owner decisions | — |
| Acceptance criteria | Seeded harness logs identical before and after with `?seed=1` across `web/scripts/qa.mjs`, `bossfight.mjs`, `lock.mjs`; new unit tests for damage, crit, opening and block maths |
| Automated tests | Unit + harness |
| Visual evidence | — |
| Device / human testing | — |
| Performance | No change |
| Save compatibility | None |
| Security | None |
| Rollback / flag | — (revert) |
| Definition of done | A.1 |

### IN-01

| Field | Content |
| --- | --- |
| ID / lane / stage | IN-01 / UI / 1 |
| Priority | P0 |
| Player-visible outcome | Every action has one clear button on keyboard/mouse, pad and touch; players can rebind |
| Existing problem | Bindings are hard-coded in `Game.ts` `onKeyDown`/`PAD_DOWN` and `ui/Controls.tsx`; there is no heavy on the mouse, three attack buttons and two dodge buttons on the pad, no switch-target or weapon-swap binding, and mouse drag-look conflicts with click-attack |
| Intended behaviour | The V5 action map (gameplay design §13.2): contexts, primary and secondary bindings, pointer lock with MMB-drag fallback, combat-safe interact, buffering, rebinding with conflict detection and reserved keys, "Classic controls" pad layout, the one-time change card |
| Implementation approach | New `systems/input/` with `actions.ts` (the enum and default map as data), `bindings.ts` (load/save `veyrmarch.input.v1`, conflict check), `devices.ts` (keyboard, mouse with pointer lock, pad standard mapping, touch adapter calling the same actions). `Game.ts` handlers and `Controls.tsx` call `input.on(action)` instead of key codes. Each action's handler keeps today's game call (`attack()`, `dodge()` …). |
| Files (verified) | `web/src/game/Game.ts`, `web/src/ui/Controls.tsx`, `web/src/App.tsx` |
| New files | `web/src/game/systems/input/actions.ts`, `web/src/game/systems/input/bindings.ts`, `web/src/game/systems/input/devices.ts` |
| Assets | None |
| Dependencies | T-02 |
| Owner decisions | D20 |
| Acceptance criteria | CL-05, CL-07, CL-08, CL-09, CL-10, CL-11 pass; every action in §13.2 works on all three devices; "Classic controls" reproduces today's pad exactly (scripted pad replay) |
| Automated tests | Unit for the conflict checker and reserved keys; Playwright keyboard, mouse, touch; a pad replay through the Gamepad API mock |
| Visual evidence | Controls screen at 390×844 and 844×390 |
| Device / human testing | A real pad on desktop and on Android Chrome; touch on one iPhone and one Android |
| Performance | Input handling ≤ 0.1 ms per frame |
| Save compatibility | New key `veyrmarch.input.v1`; absent → defaults; old keys untouched |
| Security | — |
| Rollback / flag | `veyrmarch.ff.input2` (old handlers when off); the new pad layout also needs D20, otherwise "Classic" is the default |
| Definition of done | A.1 |

### CB-00

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-00 / GP / 1 |
| Status | **partial** (claude/combat-stage1): `engine/anim/markers.ts` (`hitWindow`, `trail`, `sfxAt`, `steps`, `speed`, `setClips`/`loadClips` for N-02 files) and `systems/combat/types.ts` (`AttackDef`, `Moveset`, `HitEvent`, `isHitEvent`), with contract doc blocks and unit tests. `Game.ts` takes every hit time from `hitWindow`, and (claude/combat-stage1) the swing trail (`trailOn`), the swing sound (`cuesDue`, from `sfxAt`), footsteps (`strideFor`/`stepIndex`, from `stride`/`steps`) and hit feedback (`swingHit` builds a `HitEvent` per connecting blow; `hitFeedback` gives sparks, floater, hit-stop and shake) through `systems/combat/cues.ts`; test hook `__veyr.hits()`. Behaviour-identical: unit tests pin the old numbers, and seeded `qa.mjs --seed 1 --fixed` combat logs are byte-identical before and after. Missing: T-02 (swing resolution still lives in `Game.ts`); the `hitAt` lint rule is documented, not enforced (no ESLint; it belongs after CB-01); procedural bosses (BS-00) not on the interface; `HitEvent.poise` is 0 until CB-03 |
| Priority | P0 |
| Player-visible outcome | None (one shared combat and timing contract) |
| Existing problem | Hits, trails, sounds and footsteps would otherwise each invent their own timing; V4 left the contract implicit |
| Intended behaviour | One module `engine/anim/markers.ts` answers `hitWindow(clip)`, `trail(clip)`, `sfxAt(clip)`, `steps(clip)`, `speed(clip)`; one `AttackDef`/`Moveset` type (gameplay design §13.3 schema) and one `HitEvent` type (attacker, target, attack id, time, contact point, poise, damage before armour) used by combat, effects, audio and multiplayer |
| Implementation approach | Types in `systems/combat/types.ts`; the accessor reads `clips.json` (N-02) with fallback to today's `hitAt`; procedural bosses implement the same interface from `data/bossTables.ts` (BS-00). Write the contract doc block at the top of each file. |
| Files (verified) | `web/src/game/engine/models.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | `web/src/game/engine/anim/markers.ts`, `web/src/game/systems/combat/types.ts` |
| Assets | None |
| Dependencies | T-02 |
| Owner decisions | — |
| Acceptance criteria | All consumers in later tasks import only these types; a lint rule (`no-restricted-imports`) forbids reading `hitAt` elsewhere after CB-01 |
| Automated tests | Unit for the fallback |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | `HitEvent` is the payload MP-07 validates |
| Rollback / flag | — |
| Definition of done | A.1 |

### N-00

| Field | Content |
| --- | --- |
| ID / lane / stage | N-00 / RN / 1 |
| Priority | P0 |
| Player-visible outcome | None (animation can be improved without breaking today's poses) |
| Existing problem | `ModelActor.pose()` and `Poser` are called directly from many places |
| Intended behaviour | Identical behaviour through an `ActionSlot` façade |
| Implementation approach | `engine/anim/ActionSlot.ts` wraps `ModelActor.pose()` (`engine/models.ts`) and `Poser` (`engine/rig.ts`); callers switch to the façade. |
| Files (verified) | `web/src/game/engine/models.ts`, `web/src/game/engine/rig.ts`, `web/src/game/Game.ts` |
| New files | `web/src/game/engine/anim/ActionSlot.ts` |
| Assets | None |
| Dependencies | T-00 |
| Owner decisions | — |
| Acceptance criteria | Frame captures of the player, a skeleton and a wolf identical (README §7 refactor rule) |
| Automated tests | Harness capture compare |
| Visual evidence | The capture strips |
| Device / human testing | — |
| Performance | No change |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### N-02

| Field | Content |
| --- | --- |
| ID / lane / stage | N-02 / ART / 1 |
| Priority | P0 |
| Player-visible outcome | Hits, trails and sounds line up with the blade |
| Existing problem | Damage happens at a fixed fraction (`hitAt`) regardless of the clip |
| Intended behaviour | `clips.json` beside `adv_knight.glb` (18 clips) and the skeleton GLBs (13 clips), and per Quaternius animal; markers `windup_end`, `active`, `cancel_from`, `trail`, `step`, `sfx`, and `speed` for locomotion |
| Implementation approach | Hand-author from frame captures (no Blender export needed for KayKit); `speed` measured from foot-bone stride × cycle rate in the harness. |
| Files (verified) | `web/public/models`, `web/src/game/engine/anim/markers.ts` |
| New files | `web/public/models/adv_knight.clips.json`, `web/public/models/skeleton_warrior.clips.json`, `web/scripts/measure-clips.mjs` |
| Assets | As listed under New files |
| Dependencies | CB-00, N-00 |
| Owner decisions | — |
| Acceptance criteria | CT-02: for every clip, the visible blade contact frame is inside `active`; a missing file falls back with no error |
| Automated tests | CT-02 + unit for the JSON schema |
| Visual evidence | Contact frame strips per attack clip |
| Device / human testing | — |
| Performance | JSON ≤ 10 kB per model |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### CB-01 (replaces K-01)

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-01 / GP / 1 |
| Priority | P0 |
| Player-visible outcome | A swing that visibly misses never hits; a swing that visibly connects always does |
| Existing problem | `resolveSwing` tests every foe at one instant against a radius and arc (reach = range + 0.7/0.9; arc 1.2, spear 0.8, heavy 1.7, axe heavy 2.3) |
| Intended behaviour | During the `active` window the weapon segment (from `handslot.r` to tip, length `ITEMS[w].range`) is swept between frames; capsule-vs-capsule against each foe's hurt capsule; each foe hit at most once per swing |
| Implementation approach | `systems/combat/hit.ts`: segment from the bone world matrix (`engine/models.ts` helper), hurt capsules from `MOBS[kind].radius`/height in `play/mobs.ts`; procedural rigs (Cookie, rocking horse) fall back to today's arc test; boss hits still call `vm_boss_hit` once per connecting swing. |
| Files (verified) | `web/src/game/systems/combat/hit.ts`, `web/src/game/systems/combat/attack.ts`, `web/src/game/engine/models.ts`, `web/src/game/play/mobs.ts` |
| New files | — |
| Assets | None |
| Dependencies | N-02 |
| Owner decisions | — |
| Acceptance criteria | CT-01: 0 false hits in 200 swings per test placement; all existing combat harnesses pass; solo kill times within CT-09 |
| Automated tests | Unit for the capsule sweep; harness |
| Visual evidence | Frame strip: hit, near miss, arc miss |
| Device / human testing | — |
| Performance | ≤ 0.2 ms per frame with 10 foes in range (DESKTOP microbenchmark + perfLog) |
| Save compatibility | None |
| Security | Server boss pricing unchanged; MP-07 adds rate checks |
| Rollback / flag | `veyrmarch.ff.sweep` |
| Definition of done | A.1 + CB-08 |

### CB-02 (replaces K-02 (part))

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-02 / GP / 1 |
| Priority | P0 |
| Player-visible outcome | Sword, mace and spear feel different within one fight |
| Existing problem | All families share one chain with a duration scale |
| Intended behaviour | Gameplay design §13.3 rows for sword, mace and spear and the §13.4 rules: DPS within ±12% of the sword; sustained stamina within ±15%; turn 6 rad/s in wind-up and 0 in active; dagger → sword, axe → mace, greatsword → mace (with greatsword stamina) until CB-09..11 |
| Implementation approach | `MOVESETS` keyed by family in `data/items.ts` using the CB-00 types; `attack.ts` reads it; clip mapping per graphics spec §5.5 step 4. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts`, `web/src/game/engine/anim/ActionSlot.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-01 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the three families; the DPS and stamina checks above (bot against a dummy) |
| Automated tests | Unit for the moveset data; bot DPS check |
| Visual evidence | Clip strips per family |
| Device / human testing | — |
| Performance | — |
| Save compatibility | None (no stored field) |
| Security | Server heavy/light multipliers unchanged (1.6/1.0) until MP-07 |
| Rollback / flag | `veyrmarch.ff.movesets` |
| Definition of done | A.1 + CB-08 |

### CB-03 (replaces K-03)

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-03 / GP / 1 |
| Priority | P0 |
| Player-visible outcome | Foes stagger when broken, not at random |
| Existing problem | Stagger is a timed state without poise |
| Intended behaviour | Poise per foe (gameplay design §13.4 rule 5), per boss (immunity windows, MP design §4.5), per attack (moveset); regenerates after 3 s |
| Implementation approach | `poise` and `poiseMax` on `Mob`; `HitEvent.poise` from the moveset; bosses read immunity from `bossTables.ts` once BS-00 exists. |
| Files (verified) | `web/src/game/play/mobs.ts`, `web/src/game/systems/combat/hit.ts`, `web/src/game/data/items.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-02 |
| Owner decisions | — |
| Acceptance criteria | CT-05; the stagger table holds for each foe listed |
| Automated tests | Unit |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Shares MP-32 for bosses |
| Rollback / flag | `veyrmarch.ff.poise` |
| Definition of done | A.1 |

### CB-04 (replaces K-05)

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-04 / GP / 1 |
| Priority | P0 |
| Player-visible outcome | A good parry is rewarded |
| Existing problem | A parry staggers but gives no special follow-up; no guard break |
| Intended behaviour | Parry (0.22 s + Still Hand) opens a 0.8 s riposte: the next light becomes a riposte (×2 sword, ×1.6 others); a guard broken at 0 stamina staggers the player 0.9 s |
| Implementation approach | `systems/combat/hurt.ts` sets `ripUntil`; `attack.ts` consumes it. |
| Files (verified) | `web/src/game/systems/combat/hurt.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-03 |
| Owner decisions | — |
| Acceptance criteria | CT-04 |
| Automated tests | Unit + harness |
| Visual evidence | Riposte strip |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Boss parries validated in MP-32 later |
| Rollback / flag | `veyrmarch.ff.riposte` |
| Definition of done | A.1 |

### CB-05

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-05 / RN / 1 |
| Priority | P1 |
| Player-visible outcome | Foes react to where they were hit |
| Existing problem | One `Hit_A` reaction |
| Intended behaviour | Front/back/left/right additive offsets on `Hit_A`; stagger and knockdown states |
| Implementation approach | `ActionSlot` additive layer; procedural offsets until A-01 clips. |
| Files (verified) | `web/src/game/engine/anim/ActionSlot.ts`, `web/src/game/play/mobs.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-03 |
| Owner decisions | — |
| Acceptance criteria | A hit from behind plays the back reaction (frame capture) |
| Automated tests | Harness |
| Visual evidence | Four-direction strip |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.reacts` |
| Definition of done | A.1 |

### GX-01

| Field | Content |
| --- | --- |
| ID / lane / stage | GX-01 / GP / 1 |
| Priority | P1 |
| Player-visible outcome | Sharper starts and stops, a real walk, committed attacks |
| Existing problem | Acceleration 0.30 s; no walk band; turning is free during attacks; `SPEEDS.walk` is the run speed; `SPEEDS.cap` is dead |
| Intended behaviour | Gameplay design §13.1 targets: walk 1.6 m/s band and the C toggle; acceleration rates 12/20; turn 6/0 rad/s in attacks; one 0.6 s stamina pause; rename `walk`→`run` (alias kept); delete `cap` |
| Implementation approach | `content.ts` constants; the movement block in `Game.ts` ≈ lines 3270–3302; `poseAdventurer` input unchanged until N-01. |
| Files (verified) | `web/src/game/content.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | IN-01 |
| Owner decisions | — |
| Acceptance criteria | Harness: time to 95% speed ≤ 0.25 s, stop ≤ 0.15 s; unit tests of the speed curve at 0.3/0.5/0.65/0.9; run 4.2 and sprint 6.4 unchanged |
| Automated tests | Unit + harness |
| Visual evidence | — |
| Device / human testing | Feel in CB-08 |
| Performance | — |
| Save compatibility | — |
| Security | Speeds unchanged, so `vm_heartbeat`'s 9.5 m/s check is unaffected (MP-T3 test) |
| Rollback / flag | `veyrmarch.ff.move2` |
| Definition of done | A.1 |

### CB-06 (replaces K-06)

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-06 / GP / 1 |
| Priority | P1 |
| Player-visible outcome | Switch targets without losing lock |
| Existing problem | No switch binding |
| Intended behaviour | Wheel / Z,X / right-stick flick / swipe on the lock button pick the nearest foe in that screen direction within 16 m |
| Implementation approach | `systems/combat/lock.ts` `switchTarget(dir)`; bindings from IN-01. |
| Files (verified) | `web/src/game/systems/combat/lock.ts`, `web/src/ui/Controls.tsx` |
| New files | — |
| Assets | None |
| Dependencies | IN-01 |
| Owner decisions | — |
| Acceptance criteria | CL-06 |
| Automated tests | Unit for the direction pick |
| Visual evidence | — |
| Device / human testing | Touch swipe on one phone |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### CB-07 (replaces GX-02)

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-07 / GP / 1 |
| Priority | P1 |
| Player-visible outcome | Hits feel different by weapon |
| Existing problem | Hit-stop and shake are uniform |
| Intended behaviour | Hit-stop, shake caps, sound and haptics per family (gameplay design §6.5), timed from `sfxAt` (CB-00) |
| Implementation approach | Per-family feedback table in `data/items.ts`; `engine/audio.ts` and `engine/fx.ts` read `HitEvent`. |
| Files (verified) | `web/src/game/systems/combat/attack.ts`, `web/src/game/engine/audio.ts`, `web/src/game/engine/fx.ts`, `web/src/game/data/items.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-02 |
| Owner decisions | — |
| Acceptance criteria | CT-08 values; settings for shake 0% and haptics off honoured |
| Automated tests | Unit |
| Visual evidence | — |
| Device / human testing | Haptics on one Android phone |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.feel` |
| Definition of done | A.1 |

### CB-08

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-08 / QA / 1 |
| Priority | P0 |
| Player-visible outcome | Proof that the new combat is better before content is built on it |
| Existing problem | Feel cannot be proven by tests |
| Intended behaviour | Charlie plus two testers play Act I and Cookie twice, flags on and off, order randomised |
| Implementation approach | Protocol in E2E spec §5; results in `Docs/perf/GAMEPLAY_QUALITY_<date>.md`, human evidence kept separate from automated. |
| Files (verified) | — |
| New files | — |
| Assets | None |
| Dependencies | CB-01, CB-02, CB-03, CB-04, CB-05, CB-06, CB-07, GX-01 |
| Owner decisions | — |
| Acceptance criteria | ≥ 4/5 "more satisfying" with flags on; testers identify sword, mace and spear by feel; no new "I was hit but shouldn't have been" reports; CT-09 solo regression within ±10% |
| Automated tests | CT-09 |
| Visual evidence | — |
| Device / human testing | Phones and desktop both used by testers |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | Afterwards the CB flags default on |
| Definition of done | Report filed; flags on |

### MP-01

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-01 / SV / 1 |
| Status | **partial** (feature/MP-01-security): Behind `veyrmarch.ff.mpA` (off for players, on in the MP driver). `systems/net/events.ts` refuses `hurt`, `hz`, `kill`, `breset`, `bmax` and snapshots from anyone but the zone's runner, never applies a peer's `flag` (it asks the server instead), takes a `parry` only for a blow the runner sent that player, and a `hit` only from a player in reach who was just seen to swing or cast. With four clients MPT-10 now passes (SEC-13) and in MPT-20 SEC-02, SEC-03, SEC-04 and SEC-05 pass; with the flag off all 22 scenarios give the baseline result. Missing: T-01 was not done, so the file holds only the new rules and `Game.ts` calls it; `revive` is not ignored but taken only from a player seen kneeling within 4 m; the server revive (MP-12) has since landed (PR #30), so this peer-revive guard predates it; the runner still applies the damage a `hit` names (capped at 80) and does not recompute it; `bhp` is not guarded (MP-07 replaces it); SEC-02/05/13 were run at n = 4 in the driver and at n = 2, 3, 4 only in unit tests |
| Priority | P0 |
| Player-visible outcome | Other players cannot spoof the zone runner's messages |
| Existing problem | Receivers accept `hurt`, `hz`, `kill`, `breset`, `bmax` and snapshots from any peer |
| Intended behaviour | Those events accepted only from the current runner; `revive` and `flag` ignored from peers; `parry` and `hit` checked against the sender |
| Implementation approach | `systems/net/events.ts` (after T-01) guards by sender id. |
| Files (verified) | `web/src/game/systems/net/events.ts` |
| New files | — |
| Assets | None |
| Dependencies | T-01, MP-T0 |
| Owner decisions | — |
| Acceptance criteria | SEC-02, SEC-05, SEC-13 pass at n = 2, 3, 4; solo unchanged |
| Automated tests | MP driver scenarios |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Core purpose (Stage A); not cheat-proof (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpA` |
| Definition of done | A.1 |

### MP-02

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-02 / SV / 1 |
| Status | **partial** (feature/MP-01-security): Behind `veyrmarch.ff.mpA`. Every bundle carries `q` and `t`, every event an id; `room.ts` drops a bundle whose `q` is not above the last applied one from that sender and an event id seen in the last 256; `net()` reports `stale`, `dup` and each peer's `q`. Unit-tested. Missing: no driver scenario replays an old `q` (SEC-11), and MPT-08's duplicate check still fails because the driver's `forge()` sends each copy as a new event with a new id; MPT-04 was not run under reordering |
| Priority | P0 |
| Player-visible outcome | Laggy or replayed messages stop causing glitches |
| Existing problem | No sequence numbers |
| Intended behaviour | Sequence numbers and event ids on bundles and events; stale and duplicate dropped |
| Implementation approach | `systems/net/*` and `web/src/net/room.ts`. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | T-01 |
| Owner decisions | — |
| Acceptance criteria | SEC-11 passes; MPT-04 jitter-free under reordering |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | +8 bytes per message |
| Save compatibility | — |
| Security | Replay protection |
| Rollback / flag | `veyrmarch.ff.mpA` |
| Definition of done | A.1 |

### MP-03

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-03 / SV / 1 |
| Status | **partial** (feature/MP-01-security): `vm_claim_runner` and three columns on `vm_members` in `schema.sql`: a 6 s lease per world and zone, renewed by the holder's claim every 2 s (not by the heartbeat, which cannot tell a second tab of the same character from the holder), given up on leaving the zone or the world; the heartbeat answer names the holder. With `veyrmarch.ff.mpA` the client takes its role and its snapshots from the lease. MPT-14 passes; 9 tests in `rpc.test.mjs` (n = 1..4, lapse, renewal, release, the old client's calls). Against a realm without the function the client falls back to the old election (all 22 scenarios run that way: MPT-14 fails as before, nothing else changes). The SQL for the owner is `web/server/migrations/MP-03_runner_lease.sql`; it has not been run on the live realm. Missing: in MPT-20 SEC-06 passes only when the forger does not itself hold the lease (the scenario does not pick who holds it); E2E-02 fixtures were not re-checked beyond `fixtures.test.mjs` |
| Priority | P0 |
| Player-visible outcome | Only one player runs a zone at a time |
| Existing problem | The runner is elected client-side |
| Intended behaviour | `vm_claim_runner` lease renewed in the heartbeat; snapshots accepted only from the lease holder |
| Implementation approach | New SQL function and column on `vm_members`; client role from the lease. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/net/runner.ts`, `web/server/rpc.test.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-02, E2E-02 |
| Owner decisions | — |
| Acceptance criteria | SEC-06, MPT-14 pass; never two runners beyond one lease period |
| Automated tests | RPC test + MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Additive column; fixtures load |
| Security | Not cheat-proof: the lease holder still decides normal foes (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpA` |
| Definition of done | A.1 |

### U-01

| Field | Content |
| --- | --- |
| ID / lane / stage | U-01 / UI / 1 |
| Status | **partial** (feature/U-01-design-tokens): Tokens for colour, type, space, shape, motion and focus in `styles.css`; every `font-size`/`border-radius` in px, the gold/parchment/shade translucents and transition times now read a token, with computed styles on title, settings, single-player and bag unchanged against `main` at 1280×720. `?ui=sheet` draws the components; `ui-sheet.mjs` checks it at 390×844, 844×390, 1280×720 and 1920×1080 in CI. The focus ring sits behind `veyrmarch.ff.u01` (off). Missing: the controller navigation model, tokens for the one-off hex colours, four `rem` sizes and the display `clamp()` sizes, inline styles in `App.tsx`, VR-02 pixel diff, a phone and a pad pass, the HUD ≤ 1 ms measurement |
| Priority | P1 |
| Player-visible outcome | Every screen looks like the same game |
| Existing problem | Screens use ad-hoc styles |
| Intended behaviour | Design system: tokens, type scale, motion, focus ring, controller navigation model, `?ui=sheet` component page |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/styles.css`, `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | P0-05 |
| Owner decisions | — |
| Acceptance criteria | All screens use tokens; the sheet renders every component |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u01` |
| Definition of done | A.1 |

### U-20

| Field | Content |
| --- | --- |
| ID / lane / stage | U-20 / UI / 1 |
| Status | **partial** (feature/U-20-phone-layout): Behind `veyrmarch.ff.u20` (off). `ui-layout.mjs` (in CI) stands by a cache with the prompt, a hint and the objective up and compares bounding boxes with notch insets: on today's layout it finds 4 overlaps at 390×844 and 4 at 844×390; with the flag on, none, and every box is inside the safe area, at both phone sizes and at 1280×720 and 1920×1080. Missing: a layout grid (these are targeted rules), the zone title and banner still cross the objective in portrait while they show, boss bar and party list not measured, VR-02 pixel diff, a real phone and pad pass, the HUD ≤ 1 ms measurement |
| Priority | P0 |
| Player-visible outcome | Nothing overlaps on a phone |
| Existing problem | The vitals panel, hint banner and interact prompt overlap the objective and action cluster at 390×844/844×390 |
| Intended behaviour | Safe-area layout grid; the prompt never covers the attack cluster |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx`, `web/src/ui/Controls.tsx`, `web/src/styles.css` |
| New files | — |
| Assets | None |
| Dependencies | U-01 |
| Owner decisions | — |
| Acceptance criteria | CL-03 bounding-box test at 390×844 and 844×390 with notch insets |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u20` |
| Definition of done | A.1 |

### E2E-04

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-04 / QA / 1 |
| Priority | P0 |
| Player-visible outcome | Returning players keep their progress |
| Existing problem | Gate evidence |
| Intended behaviour | Test B on every PR that touches saves, quests, items or SQL |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02, P0-11 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### E2E-07

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-07 / QA / 1 |
| Priority | P0 |
| Player-visible outcome | Humans confirm it is enjoyable |
| Existing problem | Gate evidence |
| Intended behaviour | Playtests at each milestone (E2E spec §5); human evidence kept separate |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### MP-T4

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T4 / QA / 1 |
| Priority | P0 |
| Player-visible outcome | Multiplayer tests run automatically |
| Existing problem | Gate evidence |
| Intended behaviour | CI L1/L2 every PR; L3 on MP PRs; nightly L3+L4 |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | MP-T0, MP-T2 |
| Owner decisions | D9 |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### Q-03

| Field | Content |
| --- | --- |
| ID / lane / stage | Q-03 / QA / 1 |
| Priority | P1 |
| Player-visible outcome | Unexpected visual changes are caught |
| Existing problem | Gate evidence |
| Intended behaviour | Screenshot comparison in CI (README §7) |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-01 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

## Stage 2 — Resource management, rendering foundations, character and animation

### P0-12

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-12 / RN / 2 |
| Priority | P0 |
| Player-visible outcome | Phones stop drawing characters that are off-screen |
| Existing problem | `frustumCulled = false` on every glTF mesh (`engine/models.ts`), because skinned bounds come from the bind pose |
| Intended behaviour | Culling on, with bounds that cover every pose |
| Implementation approach | At template load, sample each clip at 10 points, take the union of bone-driven positions plus 15%, store as a fixed `boundingSphere`; re-enable `frustumCulled`. |
| Files (verified) | `web/src/game/engine/models.ts` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-02 |
| Owner decisions | — |
| Acceptance criteria | Calls drop in views 11 and 12 when actors are off-screen; a scripted 360° camera sweep shows zero popping (frame compare) |
| Automated tests | Harness sweep |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | BENCH-02 ceiling, `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` §6 (HEADLESS, cold, 1280×720): actors are 86 calls / 51,998 triangles in view 11 and 136 / 76,169 in view 12 at Low (main pass), 177 / 104,460 and 275 / 152,430 at Medium (main and shadow); this is the most culling can remove, the saving is the off-screen part of it and is reported in the PR |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cullactors` |
| Definition of done | A.1 |

### PERF-03

| Field | Content |
| --- | --- |
| ID / lane / stage | PERF-03 / RN / 2 |
| Priority | P0 |
| Player-visible outcome | No slowdown or crash after long play on phones |
| Existing problem | Textures grow from 292 to 785 across six zones; programs only grow; `ensureZone` (≈ `Game.ts` line 1286) never disposes |
| Intended behaviour | Zones not adjacent to the current one and not visited for 120 s are disposed: geometries, materials, textures they own; resources tagged `shared` are never disposed |
| Implementation approach | Owner tags from BENCH-02; a reference-counted cache in `engine/kit.ts` for shared resources; `world/zones/index.ts` gets `disposeZone(id)`; `Game.ts` `ensureZone` schedules disposal. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/world/zones/index.ts`, `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-02 |
| Owner decisions | — |
| Acceptance criteria | The disposal run (README §5): textures and geometries ≤ cold × 1.2; zero leaked non-adjacent resources; `shared` count unchanged; returning to a zone looks identical (screenshot compare) |
| Automated tests | Disposal run in CI (Low, 844×390); unit for the ref-count cache |
| Visual evidence | Return-to-zone compare |
| Device / human testing | 30 min zone-hopping on one phone without a crash (when D6 allows) |
| Performance | Disposal spread over frames: no frame > 8 ms extra (DESKTOP) |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.unload` |
| Definition of done | A.1 |

### PERF-04

| Field | Content |
| --- | --- |
| ID / lane / stage | PERF-04 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Fewer first-visit hitches from shader compiles |
| Existing problem | `customProgramCacheKey` contains numeric parameters (`windy${strength}_…`, `paint${amount}`, water flow/scale/murk), so each value compiles a new program |
| Intended behaviour | Cache keys contain only feature names; numbers move to uniforms or per-instance attributes |
| Implementation approach | Edit the patch functions in `engine/kit.ts` (≈ lines 109, 131, 195, 811); add the "no number in a cache key" unit test (graphics spec §4.4 rule 1). |
| Files (verified) | `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-02 |
| Owner decisions | — |
| Acceptance criteria | Low programs at a cold Hearthfen start drop to the count BENCH-02 predicts; the unit test passes; screenshots identical within 1% |
| Automated tests | Unit + bench |
| Visual evidence | Refactor compare |
| Device / human testing | — |
| Performance | BENCH-02 prediction, `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` §6 (HEADLESS, cold, 1280×720): cold Hearthfen programs 33 → 32 at Low, 65 → 61 at Medium, 69 → 65 at High (4, 7 and 7 programs carry a number in the key, over 3 feature sets); program count reported per tier |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### G-13

| Field | Content |
| --- | --- |
| ID / lane / stage | G-13 / RN / 2 |
| Priority | P0 |
| Player-visible outcome | Villages stop costing hundreds of draw calls |
| Existing problem | Procedural buildings and many props are separate meshes; foliage is already chunk-merged (`ChunkBatch`) |
| Intended behaviour | Static buildings and props merged per material per 32 m chunk; repeated whole buildings and props instanced through `Scatter` |
| Implementation approach | A `StaticBatch` pass in `engine/kit.ts` run after a zone builder finishes; builders mark static meshes with `userData.static`. |
| Files (verified) | `web/src/game/engine/kit.ts`, `web/src/game/world/overworld.ts`, `web/src/game/world/zones/kingdom.ts`, `web/src/game/world/zones/keep.ts`, `web/src/game/world/zones/waste.ts` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-02, PERF-03 |
| Owner decisions | — |
| Acceptance criteria | View 1 at Low ≤ 160 calls (interim) and screenshots within 1%; every view's calls reduced by the BENCH-02 estimate ± 20% |
| Automated tests | Bench |
| Visual evidence | Refactor compare |
| Device / human testing | — |
| Performance | Core purpose. BENCH-02 ceiling, `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` §6 (HEADLESS, cold, 1280×720): building and prop draws at Low are 21 of 161 calls in view 1, 33 in view 2, 55 in view 3, 45 in view 4, 14 in view 5, 38 in view 6, 85 in view 7, 49 in view 11; merging removes these less one call per material and chunk. View 1 measures 161 calls cold, so its ≤ 160 interim target needs 1 call |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.staticbatch` |
| Definition of done | A.1 |

### G-12a

| Field | Content |
| --- | --- |
| ID / lane / stage | G-12a / RN / 2 |
| Priority | P0 |
| Player-visible outcome | Forests cost far fewer triangles without looking thinner |
| Existing problem | Merged forest chunks have one level of detail; the triangle excess (779k in view 1) is mostly dense merged foliage |
| Intended behaviour | Two LOD levels per `ChunkBatch` chunk (full; decimated to 35%) switched by distance with a 5 m hysteresis; card impostors beyond 120 m |
| Implementation approach | Build LOD1 at chunk merge time with meshoptimizer `simplify` (`meshoptimizer` npm, MIT); swap per chunk in `ChunkBatch.update`. |
| Files (verified) | `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | BENCH-02 |
| Owner decisions | — |
| Acceptance criteria | Views 1 and 2 at Low ≤ 250k main-pass triangles; no visible pop at the switch distance in a dolly capture |
| Automated tests | Bench |
| Visual evidence | Dolly capture |
| Device / human testing | — |
| Performance | Merge time ≤ +30% per chunk. BENCH-02 floor, `Docs/perf/BUDGET_ATTRIBUTION_2026-11-29.md` §6 (HEADLESS, cold, 1280×720): foliage is 436,056 of 646,064 main-pass triangles in view 1 at Low and 462,535 of 754,906 in view 2; with every foliage chunk at 35% the views would be 362,628 and 454,258, so LOD1 alone cannot reach ≤ 250k and the impostors must carry the rest |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.chunklod` |
| Definition of done | A.1 |

### P0-13

| Field | Content |
| --- | --- |
| ID / lane / stage | P0-13 / RN / 2 |
| Status | **done** (feature/P0-13-faster-load): `Game-*.js` cut from 1,306.02 kB to 435.48 kB minified (159.58 kB gzip) via dynamic `import()` for `world/dungeon.ts`, `play/boss.ts`, `engine/music.ts`, and `KTX2Loader` plus a `three` manual chunk; first-load JS before title interactive dropped 508,113 B → 472,402 B (HEADLESS Chromium, SwiftShader; not device performance). Adjacent zones/bosses preload on zone entry; `dist/sw.js` precaches all built chunks in background with `{ ignoreVary: true }` and loads title + `castle`/`kingdom` offline after one visit; `npm run check:bundle` enforces `Game-*.js < 900 kB` in CI. Verified: `tsc --noEmit`, `npm test` (228/228), `check:assets`, `check:bundle`, `smoke.mjs` (12/12), `endings.mjs` (4/4), `music.mjs` (31/31), `music-fight.mjs` (12/12) |
| Priority | P1 |
| Player-visible outcome | The game loads faster |
| Existing problem | The `Game` chunk is about 1.2 MB minified |
| Intended behaviour | Bosses, music themes and procedural generators behind dynamic imports |
| Implementation approach | `import()` the boss modules and `engine/music.ts` generators on first need; Vite manual chunks. |
| Files (verified) | `web/vite.config.ts`, `web/src/game/Game.ts`, `web/src/game/engine/music.ts` |
| New files | — |
| Assets | None |
| Dependencies | P0-06 |
| Owner decisions | — |
| Acceptance criteria | `Game-*.js` < 900 kB minified; no load-time regression in the smoke test |
| Automated tests | Bundle-size check in CI |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Core purpose |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### G-01

| Field | Content |
| --- | --- |
| ID / lane / stage | G-01 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Characters and metal pick up the sky's colour; scenes look lit, not flat |
| Existing problem | No image-based lighting |
| Intended behaviour | Graphics spec §4.2 IBL row (32/64/128 px by tier) |
| Implementation approach | `PMREMGenerator` from the sky dome in `engine/sky.ts`; `scene.environment`; regenerate on zone change and every in-game hour, amortised over 10 frames. |
| Files (verified) | `web/src/game/engine/sky.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | P0-12, PERF-03, G-13, G-12a |
| Owner decisions | — |
| Acceptance criteria | No frame spike > 5 ms at regeneration (DESKTOP); screenshots at four hours per region approved (VR-01) |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | ≤ +2 programs |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.ibl` |
| Definition of done | A.1 |

### G-02

| Field | Content |
| --- | --- |
| ID / lane / stage | G-02 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | One coherent painted-real material look |
| Existing problem | 56 Lambert, 15 Phong, 13 Standard, 24 Basic constructions; zone files build their own materials |
| Intended behaviour | Graphics spec §4.4: the factory with six bases, role-based `mat()`, numbers as uniforms; one zone per PR (G-02a overworld, G-02b castle, …) |
| Implementation approach | `engine/materials.ts` grows the factory; each zone file switches to `mat(role, look)`; CI grep fails on `new THREE.Mesh*Material` in zone files. |
| Files (verified) | `web/src/game/engine/materials.ts`, `web/src/game/engine/kit.ts`, `web/src/game/world/overworld.ts`, `web/src/game/world/zones/index.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-01, PERF-04 |
| Owner decisions | — |
| Acceptance criteria | Programs at a cold Hearthfen start ≤ 28 at Low (or the BENCH-02 floor accepted by the owner); VR-01 approved per zone |
| Automated tests | Bench + the CI grep |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | Program target |
| Save compatibility | — |
| Security | — |
| Rollback / flag | Per zone `veyrmarch.ff.mat_<zone>` |
| Definition of done | A.1 |

### G-03

| Field | Content |
| --- | --- |
| ID / lane / stage | G-03 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Objects sit in the world; shadows read on phones |
| Existing problem | One shadow map with a radius of 34 (Medium) or 55 (High); none on Low |
| Intended behaviour | CSM 2 × 1024 at 40 m (Medium), 3 × 2048 (High); blob decals for actors and large props on Low; only actors, buildings and big rocks cast |
| Implementation approach | three.js `CSM` addon; blob decals pooled in one instanced mesh. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/engine/fx.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-02 |
| Owner decisions | D21 |
| Acceptance criteria | Shadow pass ≤ 55 calls at Medium and ≤ 130 at High in every view (per-pass counts); if Medium cannot fit, apply the fallback order in Graphics spec §4.3 and record it (D21) |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | Medium within budget on the reference Android (when D6 allows) |
| Performance | Per-pass budgets |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.csm` |
| Definition of done | A.1 |

### G-04

| Field | Content |
| --- | --- |
| ID / lane / stage | G-04 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Each region keeps its colour on every tier |
| Existing problem | Low has no grade; Medium post is "lite" without a defined cost |
| Intended behaviour | Low: grade folded into the tone-mapping output (no composer); Medium: grade + half-res bloom; High: full chain |
| Implementation approach | `engine/post.ts`; `ZONE_GRADES` reused. |
| Files (verified) | `web/src/game/engine/post.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-02 |
| Owner decisions | — |
| Acceptance criteria | Post passes within the per-pass budgets; VR-04 Low rating ≥ 3/5 |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | Low: 0 extra passes |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.post2` |
| Definition of done | A.1 |

### A-10

| Field | Content |
| --- | --- |
| ID / lane / stage | A-10 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Smaller downloads and less GPU memory once real textures arrive |
| Existing problem | No compressed texture path |
| Intended behaviour | KTX2 (ETC1S colour, UASTC normals) through `gltf-transform` + basisu; `KTX2Loader` in the client |
| Implementation approach | `tools/assets/` scripts; loader wired in `engine/models.ts`. |
| Files (verified) | `web/src/game/engine/models.ts` |
| New files | `tools/assets/ktx2.mjs` |
| Assets | None |
| Dependencies | P0-04 |
| Owner decisions | — |
| Acceptance criteria | A test texture loads compressed on iOS Safari and Android Chrome |
| Automated tests | Unit for the loader path |
| Visual evidence | — |
| Device / human testing | iOS + Android check |
| Performance | Texture memory reported |
| Save compatibility | — |
| Security | Transcoder served from our origin |
| Rollback / flag | — |
| Definition of done | A.1 |

### G-10

| Field | Content |
| --- | --- |
| ID / lane / stage | G-10 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Ground reads as grass, dirt, rock and path; no tiling |
| Existing problem | Vertex-coloured ground |
| Intended behaviour | Graphics spec §3.3 |
| Implementation approach | `engine/terrain.ts` splat with four layers from a 512 weight texture per zone; triplanar on slopes > 35°; macro tint; paths from road splines. |
| Files (verified) | `web/src/game/engine/terrain.ts`, `web/src/game/world/overworld.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-02, A-10 |
| Owner decisions | — |
| Acceptance criteria | No visible tiling at 2 m and 30 m; ≤ 1 extra program |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | ≤ 1 extra program; textures within budget |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.splat` |
| Definition of done | A.1 |

### G-11

| Field | Content |
| --- | --- |
| ID / lane / stage | G-11 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Meadows move in the wind |
| Existing problem | Grass density is a number, no ring |
| Intended behaviour | GPU grass ring 25 m (Medium), 45 m (High), off on Low (splat variation instead) |
| Implementation approach | One instanced mesh following the camera, terrain-coloured. |
| Files (verified) | `web/src/game/engine/kit.ts`, `web/src/game/engine/terrain.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-10 |
| Owner decisions | — |
| Acceptance criteria | Medium ≤ 40k blades, 1 call; budgets held |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | 1 call |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.grass` |
| Definition of done | A.1 |

### A-11

| Field | Content |
| --- | --- |
| ID / lane / stage | A-11 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Every new asset meets its budget automatically |
| Existing problem | No import pipeline |
| Intended behaviour | Graphics spec §9: one command from export to `web/public/models` with checks |
| Implementation approach | `tools/assets/import.mjs` (gltf-transform: dedupe, prune, weld, simplify, meshopt, KTX2); budget and bone-name checks; register row. |
| Files (verified) | — |
| New files | `tools/assets/import.mjs` |
| Assets | None |
| Dependencies | A-10 |
| Owner decisions | — |
| Acceptance criteria | One command; output under the per-asset budget; a failing check stops the import |
| Automated tests | Unit for the checks |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Budgets enforced |
| Save compatibility | — |
| Security | Licence row required |
| Rollback / flag | — |
| Definition of done | A.1 |

### A-20

| Field | Content |
| --- | --- |
| ID / lane / stage | A-20 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Villages look built, not assembled from boxes |
| Existing problem | Buildings are procedural primitives |
| Intended behaviour | Graphics spec §3.2 building kit and §7.1 asset #2 (route D) |
| Implementation approach | Blender pieces over CC0 trim textures; `cottage()` and similar builder calls keep their signatures and place kit pieces. |
| Files (verified) | `web/src/game/world/overworld.ts`, `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-11, G-13 |
| Owner decisions | — |
| Acceptance criteria | Hearthfen rebuilt from the kit; view 1 ≤ 120 calls at Low; VR-01 approved |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | View budgets |
| Save compatibility | — |
| Security | Licences registered |
| Rollback / flag | `veyrmarch.ff.kit_buildings` |
| Definition of done | A.1 |

### A-21

| Field | Content |
| --- | --- |
| ID / lane / stage | A-21 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Rocks and cliffs look like stone |
| Existing problem | Primitive rocks |
| Intended behaviour | Graphics spec §7.1 asset #5 |
| Implementation approach | Blender sculpt and decimate; triplanar material. |
| Files (verified) | `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-11 |
| Owner decisions | — |
| Acceptance criteria | Replaces primitive rocks in all outdoor zones; no floating rocks (ground-contact test) |
| Automated tests | Ground-contact test |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | View budgets |
| Save compatibility | — |
| Security | Licences |
| Rollback / flag | `veyrmarch.ff.kit_rocks` |
| Definition of done | A.1 |

### A-22

| Field | Content |
| --- | --- |
| ID / lane / stage | A-22 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Forests have character by region |
| Existing problem | Procedural `treeGeo` |
| Intended behaviour | Graphics spec §7.1 asset #4; three species per region |
| Implementation approach | Blender trees with cards; fed into `ChunkBatch` with G-12a LODs. |
| Files (verified) | `web/src/game/engine/kit.ts`, `web/src/game/world/overworld.ts`, `web/src/game/world/zones/hunt.ts`, `web/src/game/world/zones/mire.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-11, G-12a |
| Owner decisions | — |
| Acceptance criteria | View 2 ≤ 250k triangles at Low; Giant Forest and Blackwood rebuilt; VR-01 approved |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | View budgets |
| Save compatibility | — |
| Security | Licences |
| Rollback / flag | `veyrmarch.ff.kit_trees` |
| Definition of done | A.1 |

### N-01

| Field | Content |
| --- | --- |
| ID / lane / stage | N-01 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Natural walking, running and turning |
| Existing problem | One run cycle scaled by `speed / 4.2 × (sprint ? 1.45 : 1)` |
| Intended behaviour | Graphics spec §5.4 `Locomotion` at the nodes of gameplay design §13.1 (idle, walk 1.6, run 4.2, sprint 6.4), rates from measured clip speeds, clamp 0.8–1.25 |
| Implementation approach | `engine/anim/Locomotion.ts`; `Walking_A`/`Running_A`; strafe by hip yaw. |
| Files (verified) | `web/src/game/engine/anim/ActionSlot.ts`, `web/src/game/Game.ts` |
| New files | `web/src/game/engine/anim/Locomotion.ts` |
| Assets | None |
| Dependencies | N-02, GX-01 |
| Owner decisions | — |
| Acceptance criteria | Foot slide < 5 cm at every node (bone measurement); CT-07 unaffected |
| Automated tests | Harness measurement |
| Visual evidence | Locomotion strips |
| Device / human testing | — |
| Performance | ≤ 0.1 ms per actor |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.loco` |
| Definition of done | A.1 |

### N-03

| Field | Content |
| --- | --- |
| ID / lane / stage | N-03 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Hits, staggers and deaths look right from every side |
| Existing problem | One reaction clip |
| Intended behaviour | Directional reactions, stagger, knockdown, get-up, directional deaths for player and humanoid foes |
| Implementation approach | Additive offsets and procedural states until A-01 clips; switch to clips when delivered. |
| Files (verified) | `web/src/game/engine/anim/ActionSlot.ts`, `web/src/game/play/mobs.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-05, N-01 |
| Owner decisions | — |
| Acceptance criteria | Hit from behind plays the back reaction; knockdown → get-up completes |
| Automated tests | Harness |
| Visual evidence | Strips |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.reacts` |
| Definition of done | A.1 |

### A-01

| Field | Content |
| --- | --- |
| ID / lane / stage | A-01 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | A shared skeleton the new characters and every old clip can use |
| Existing problem | No written skeleton spec |
| Intended behaviour | Graphics spec §2 skeleton row |
| Implementation approach | Spec doc + retarget map from KayKit names; one KayKit clip retargeted to a test rig in the client. |
| Files (verified) | `web/src/game/engine/models.ts` |
| New files | `Docs/art/SKELETON_SPEC.md` |
| Assets | None |
| Dependencies | N-02 |
| Owner decisions | D4 |
| Acceptance criteria | The spec doc exists; the test rig plays `Running_A` correctly |
| Automated tests | Harness |
| Visual evidence | Test rig capture |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### A-02

| Field | Content |
| --- | --- |
| ID / lane / stage | A-02 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | The player looks considerably better |
| Existing problem | KayKit adventurer bodies |
| Intended behaviour | Graphics spec §2 and §2.1, asset #1 (route C) |
| Implementation approach | Commission or in-house per D5; integrate through `ModelActor`. |
| Files (verified) | `web/src/game/engine/models.ts`, `web/src/game/play/gear.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-01, A-11 |
| Owner decisions | D4, D5 |
| Acceptance criteria | Graphics spec §2.1 checks; owner approval of A/B screenshots |
| Automated tests | Grip and clip tests |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | LOD budgets |
| Save compatibility | Appearance codes map to the new model |
| Security | Rights assigned |
| Rollback / flag | `veyrmarch.ff.newplayer` |
| Definition of done | A.1 |

### A-03

| Field | Content |
| --- | --- |
| ID / lane / stage | A-03 / ART / 2 |
| Priority | P1 |
| Player-visible outcome | Every armour set changes how the player looks |
| Existing problem | Armour is grafted KayKit parts |
| Intended behaviour | Modular equipment on the new base (asset #6) |
| Implementation approach | Per-slot skinned meshes with masks. |
| Files (verified) | `web/src/game/play/gear.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-02 |
| Owner decisions | D5 |
| Acceptance criteria | Every set visible; no clipping in 20 poses |
| Automated tests | Clip test |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | LOD budgets |
| Save compatibility | Gear codes unchanged |
| Security | — |
| Rollback / flag | `veyrmarch.ff.newplayer` |
| Definition of done | A.1 |

### G-12b

| Field | Content |
| --- | --- |
| ID / lane / stage | G-12b / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Kit assets get LODs as they arrive |
| Existing problem | Kit assets have one level |
| Intended behaviour | LOD0/1 (and impostor where listed) for every kit asset at the distances in Graphics spec §7.1 |
| Implementation approach | As behaviour; three.js `LOD` / `LightProbeGenerator` addons. |
| Files (verified) | `web/src/game/engine/kit.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-20, A-21, A-22 |
| Owner decisions | — |
| Acceptance criteria | View budgets held; VR-01 approved |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | View budgets |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.g12b` |
| Definition of done | A.1 |

### G-06

| Field | Content |
| --- | --- |
| ID / lane / stage | G-06 / RN / 2 |
| Priority | P1 |
| Player-visible outcome | Characters are never black indoors |
| Existing problem | No probe lighting |
| Intended behaviour | Light probes from the PMREM cube; interior fill plan per interior |
| Implementation approach | As behaviour; three.js `LOD` / `LightProbeGenerator` addons. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/engine/sky.ts` |
| New files | — |
| Assets | None |
| Dependencies | G-01 |
| Owner decisions | — |
| Acceptance criteria | View budgets held; VR-01 approved |
| Automated tests | Bench |
| Visual evidence | Before/after at the views it touches, Low and High, 844×390 and 1280×720 (README §7) |
| Device / human testing | — |
| Performance | View budgets |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.g06` |
| Definition of done | A.1 |

### MP-04

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-04 / SV / 2 |
| Priority | P0 |
| Player-visible outcome | Strangers cannot listen to or inject into a world |
| Existing problem | The channel `vm-<worldId>` is public |
| Intended behaviour | Private channels with Supabase Auth linked to device keys; RLS on `realtime.messages` |
| Implementation approach | Spike first (MP design §2.3 A1); anonymous sign-in or minted JWT per D8. |
| Files (verified) | `web/src/net/supabase.ts`, `web/src/net/realm.ts`, `web/server/schema.sql` |
| New files | — |
| Assets | None |
| Dependencies | MP-03, MP-T2 |
| Owner decisions | D8 |
| Acceptance criteria | SEC-01 passes on the test project; an existing device key still plays its character |
| Automated tests | MP driver on L4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Device keys keep characters |
| Security | Core purpose |
| Rollback / flag | `veyrmarch.ff.mpPrivate` |
| Definition of done | A.1 |

### MP-05

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-05 / SV / 2 |
| Status | **partial** (feature/MP-05-real-sessions): Enter and join issue a realm session. With Stage A on, clients require matching presence and a current session on the realm roster before dispatching bundles; older SQL keeps the legacy path. RPC, receiver and multiplayer driver checks cover issuance and unknown sessions. The owner migration has not been applied. Session IDs are visible labels, not proof that the broadcast came from that member. |
| Priority | P0 |
| Player-visible outcome | Messages come from real sessions |
| Existing problem | Sender ids are client-chosen |
| Intended behaviour | `vm_enter` issues a session; presence `cid` = session; bundles from unknown sessions dropped |
| Implementation approach | SQL + net code. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/net/events.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-03 |
| Owner decisions | — |
| Acceptance criteria | Bundles from unknown sessions dropped (MP driver) |
| Automated tests | RPC + MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Additive |
| Security | Stage A |
| Rollback / flag | `veyrmarch.ff.mpA` |
| Definition of done | A.1 |

### MP-06

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-06 / SV / 2 |
| Status | **done** (feature/MP-06-hp-bounds): SEC-10 and legacy RPC coverage in rpc.test.mjs: decreases, timed regen, consumed heals, max HP, and re-applying schema and the additive MP-06 migration without changing saved health. Migration not applied to production |
| Priority | P0 |
| Player-visible outcome | No free heals by editing health |
| Existing problem | `vm_heartbeat` accepts client HP clamped to max |
| Intended behaviour | Bounded persistence (MP design §2.3 B): any decrease accepted; rises only up to `hp_last + regen × Δt + heals consumed via vm_use`, never above `max_hp`; clamp and log the rest |
| Implementation approach | SQL in `vm_heartbeat`; `last_hp_at` column. |
| Files (verified) | `web/server/schema.sql`, `web/server/rpc.test.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-03, E2E-02 |
| Owner decisions | D13 |
| Acceptance criteria | SEC-10 passes; old clients still work |
| Automated tests | RPC test |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Additive column; fixtures load |
| Security | Not health authority (MP design §13.2) |
| Rollback / flag | Server config `hp_bound` on/off |
| Definition of done | A.1 |

### MP-07

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-07 / SV / 2 |
| Priority | P1 |
| Player-visible outcome | Boss hits cannot be spammed |
| Existing problem | `vm_boss_hit` trusts swing timing |
| Intended behaviour | Heavy limited by weapon recovery; `behind` from server bearing; `dizzy` only inside runner-reported windows; swing rate ≤ the moveset's fastest chain |
| Implementation approach | SQL reads moveset timings exported to `vm_item_defs`. |
| Files (verified) | `web/server/schema.sql`, `web/server/gen-seed.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-03, CB-02 |
| Owner decisions | — |
| Acceptance criteria | SEC-09 passes; legitimate play unchanged in the boss harness at n = 1–4 |
| Automated tests | RPC + MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Still not hit authority |
| Rollback / flag | Server config |
| Definition of done | A.1 |

### MP-08

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-08 / SV / 2 |
| Priority | P0 |
| Player-visible outcome | The owner knows exactly what is and is not protected |
| Existing problem | KNOWN_ISSUES MP-2/MP-7 predate the trust model |
| Intended behaviour | KNOWN_ISSUES updated from MP design §13.2; owner sign-off |
| Implementation approach | Documentation. |
| Files (verified) | `KNOWN_ISSUES.md` |
| New files | — |
| Assets | None |
| Dependencies | MP-01, MP-02, MP-03, MP-04, MP-05, MP-06, MP-07 |
| Owner decisions | — |
| Acceptance criteria | Owner reads and accepts |
| Automated tests | — |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | Core purpose |
| Rollback / flag | — |
| Definition of done | Accepted |

### MP-10a

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10a / SV / 2 |
| Priority | P0 |
| Player-visible outcome | The live database contents are known, not guessed |
| Existing problem | Chapter II is off online (`CHAPTER2_ONLINE = false`); the live schema is an **unverified hypothesis** (MP design §13.6) |
| Intended behaviour | Read-only inventory per MP design §13.6 (select only; owner runs or approves) |
| Implementation approach | As MP design §3 and §13.6; never write to production. |
| Files (verified) | `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Report or test filed as described; production untouched |
| Automated tests | RPC / MP driver where applicable |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No production data changed; fixtures load |
| Security | Read-only on production; copies only for rehearsal |
| Rollback / flag | `CHAPTER2_ONLINE` stays false |
| Definition of done | A.1 |

### MP-10b

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10b / SV / 2 |
| Priority | P0 |
| Player-visible outcome | Chapter II migrations are tested before they touch anything live |
| Existing problem | Chapter II is off online (`CHAPTER2_ONLINE = false`); the live schema is an **unverified hypothesis** (MP design §13.6) |
| Intended behaviour | Live-schema fixture from MP-10a + migration test; `gen-seed` drift check in CI |
| Implementation approach | As MP design §3 and §13.6; never write to production. |
| Files (verified) | `web/server/gen-seed.mjs`, `web/server/rpc.test.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-10a |
| Owner decisions | — |
| Acceptance criteria | Report or test filed as described; production untouched |
| Automated tests | RPC / MP driver where applicable |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No production data changed; fixtures load |
| Security | Read-only on production; copies only for rehearsal |
| Rollback / flag | `CHAPTER2_ONLINE` stays false |
| Definition of done | A.1 |

### MP-10c

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10c / SV / 2 |
| Priority | P0 |
| Player-visible outcome | Old and new clients both work during the rollout |
| Existing problem | Chapter II is off online (`CHAPTER2_ONLINE = false`); the live schema is an **unverified hypothesis** (MP design §13.6) |
| Intended behaviour | `content_version` in `vm_config`, returned by enter and heartbeat; client opens chapter roads only when supported |
| Implementation approach | As MP design §3 and §13.6; never write to production. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/data/zones.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-10b |
| Owner decisions | — |
| Acceptance criteria | Report or test filed as described; production untouched |
| Automated tests | RPC / MP driver where applicable |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No production data changed; fixtures load |
| Security | Read-only on production; copies only for rehearsal |
| Rollback / flag | `CHAPTER2_ONLINE` stays false |
| Definition of done | A.1 |

### MP-10d

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10d / SV / 2 |
| Priority | P0 |
| Player-visible outcome | Graves can be named online |
| Existing problem | Chapter II is off online (`CHAPTER2_ONLINE = false`); the live schema is an **unverified hypothesis** (MP design §13.6) |
| Intended behaviour | `vm_take_name`, `vm_name_dead`, or an owner decision (D14) to ship without it |
| Implementation approach | As MP design §3 and §13.6; never write to production. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/data/naming.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-03 |
| Owner decisions | D14 |
| Acceptance criteria | Report or test filed as described; production untouched |
| Automated tests | RPC / MP driver where applicable |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No production data changed; fixtures load |
| Security | Read-only on production; copies only for rehearsal |
| Rollback / flag | `CHAPTER2_ONLINE` stays false |
| Definition of done | A.1 |

### MP-10e

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10e / SV / 2 |
| Priority | P0 |
| Player-visible outcome | The rollout is rehearsed on a copy |
| Existing problem | Chapter II is off online (`CHAPTER2_ONLINE = false`); the live schema is an **unverified hypothesis** (MP design §13.6) |
| Intended behaviour | Scrubbed copy on the test project; apply migration; MPT-22..24 with four clients |
| Implementation approach | As MP design §3 and §13.6; never write to production. |
| Files (verified) | `web/server/reset-test.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-T2, MP-10b, MP-10c, MP-10d |
| Owner decisions | D9 |
| Acceptance criteria | Report or test filed as described; production untouched |
| Automated tests | RPC / MP driver where applicable |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | No production data changed; fixtures load |
| Security | Read-only on production; copies only for rehearsal |
| Rollback / flag | `CHAPTER2_ONLINE` stays false |
| Definition of done | A.1 |

#### Stage 2 P2 tasks

| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| A-23 | ART | Lived-in interiors and props | Graphics spec §3.2 props and interior dressing (asset #13) | A-11 | — | Outcome visible in VR-01 screenshots; budgets held |
| A-24 | ART | Crowds and NPCs look varied before any commission | Graphics spec §2.2 on the KayKit bodies: head swaps, palette, props | N-00 | — | Outcome visible in VR-01 screenshots; budgets held |
| G-14 | RN | The next region is visible on the horizon | Graphics spec §3.4 impostors (asset #14) | G-12b | — | Outcome visible in VR-01 screenshots; budgets held |
| G-05 | RN | Honey light shafts in the forest | Fog in-scatter tied to sun direction; shafts gated by fog | G-01 | — | Outcome visible in VR-01 screenshots; budgets held |
| G-15 | RN | Weather changes the mood | Graphics spec §3.5 weather row | G-02 | — | Outcome visible in VR-01 screenshots; budgets held |
| G-16 | RN | Interiors lit by their own fires and windows | Interior light plan: warm key, cool fill (art bible) | A-20, G-06 | — | Outcome visible in VR-01 screenshots; budgets held |
| G-17 | RN | Desktop players can choose Ultra | Graphics spec §4.2 Ultra column | G-03, G-04 | — | Outcome visible in VR-01 screenshots; budgets held |
| G-07 | RN | A measured choice of post library | Spike: pmndrs/postprocessing + N8AO vs current; adopt only if ≥ 15% faster at equal look | P0-09 | — | Outcome visible in VR-01 screenshots; budgets held |
| N-04 | RN | Drinking while walking looks right | Upper-body layer | N-01 | — | Outcome visible in VR-01 screenshots; budgets held |
| N-05 | RN | Feet stay on slopes | Foot IK, feet within 3 cm on 20° slopes | N-01 | — | Outcome visible in VR-01 screenshots; budgets held |
| N-06 | RN | Wolves and hounds move like animals | Quadruped blend sets on the Quaternius rigs with `clips.json` | N-02 | — | Outcome visible in VR-01 screenshots; budgets held |
| A-04 | ART | Foe families look distinct | Graphics spec §7.1 asset #12 | A-01 | D5 | Outcome visible in VR-01 screenshots; budgets held |

## Stage 3 — Enemies and bosses

### BS-00

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-00 / GP / 3 |
| Priority | P0 |
| Player-visible outcome | None (boss numbers become data that can be tuned and tested) |
| Existing problem | Boss attack numbers are literals inside `play/boss.ts`, `play/bosses/boe.ts`, `play/bosses/finlay.ts` |
| Intended behaviour | `data/bossTables.ts` holds every attack's tell, active, recovery, damage, range, phase, parryability and immunity; modules read it; behaviour identical |
| Implementation approach | Extract literals (e.g. Cookie peck 14 / 0.6 s tell; Finlay rite 42) one boss per PR; implement the CB-00 timing interface from the table. |
| Files (verified) | `web/src/game/play/boss.ts`, `web/src/game/play/bosses/boe.ts`, `web/src/game/play/bosses/finlay.ts` |
| New files | `web/src/game/data/bossTables.ts` |
| Assets | None |
| Dependencies | T-00, CB-00 |
| Owner decisions | — |
| Acceptance criteria | Seeded harness identical for every boss harness (`web/scripts/boss.mjs`, `bossfight.mjs`); the gameplay design §13.6 tables match the data (a test prints them) |
| Automated tests | Unit + harness |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### EN-01 (replaces I-04, K-04 (tell minimum))

| Field | Content |
| --- | --- |
| ID / lane / stage | EN-01 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Each region's fights feel different |
| Existing problem | Most foes share one approach-and-swing loop |
| Intended behaviour | Gameplay design §6A roles and §13.5 rules: each region mixes ≥ 3 roles; every attack has a tell ≥ 0.35 s and a sound; new behaviours (croc surface tell, drowned grab, necromancer raise) |
| Implementation approach | Role data on `MOBS[kind]` in `play/mobs.ts`; behaviours as small state functions. |
| Files (verified) | `web/src/game/play/mobs.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-03, BS-00 |
| Owner decisions | — |
| Acceptance criteria | A static check: every attack has `tell ≥ 0.35` and a sound id; each region ≥ 3 roles; one unit test per new behaviour |
| Automated tests | Unit + static |
| Visual evidence | Tell strips |
| Device / human testing | — |
| Performance | ≤ 0.05 ms per foe |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.roles` |
| Definition of done | A.1 |

### I-02

| Field | Content |
| --- | --- |
| ID / lane / stage | I-02 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Groups are dangerous but fair |
| Existing problem | Any number of foes can attack at once |
| Intended behaviour | At most 2 committed attackers per player; others circle, feint or reposition (MP design §13.4) |
| Implementation approach | Token pool per player in `play/mobs.ts`. |
| Files (verified) | `web/src/game/play/mobs.ts` |
| New files | — |
| Assets | None |
| Dependencies | EN-01 |
| Owner decisions | — |
| Acceptance criteria | Unit: never > 2 attackers per player; bot run shows circling |
| Automated tests | Unit + bot |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.tokens` |
| Definition of done | A.1 |

### EN-02 (replaces I-03, I-05)

| Field | Content |
| --- | --- |
| ID / lane / stage | EN-02 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Foes see, hear, search, patrol and ambush |
| Existing problem | Foes aggro by radius only |
| Intended behaviour | Gameplay design §13.5 perception rules; night variants |
| Implementation approach | Sight cone + line of sight via `world/collide.ts`; hearing radius from sprint and combat; search state 8 s; return home. |
| Files (verified) | `web/src/game/play/mobs.ts`, `web/src/game/world/collide.ts` |
| New files | — |
| Assets | None |
| Dependencies | EN-01 |
| Owner decisions | — |
| Acceptance criteria | Sneaking up on a camp works; breaking line of sight ends a chase within 8 s; harness per rule |
| Automated tests | Unit + harness |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Line-of-sight checks ≤ 0.1 ms per frame (budgeted round-robin) |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.perception` |
| Definition of done | A.1 |

### I-01

| Field | Content |
| --- | --- |
| ID / lane / stage | I-01 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Foes path round obstacles indoors |
| Existing problem | Straight-line steering |
| Intended behaviour | Navmesh pathing in interiors and towns |
| Implementation approach | recast-navigation-js (MIT) baked at zone build; register licence. |
| Files (verified) | `web/src/game/play/mobs.ts`, `web/src/game/world/zones/kennel.ts`, `web/src/game/world/zones/keep.ts` |
| New files | `web/src/game/engine/nav.ts` |
| Assets | None |
| Dependencies | EN-02, P0-04 |
| Owner decisions | — |
| Acceptance criteria | Kennels and Keep harness: no foe stuck > 3 s |
| Automated tests | Harness watchdog |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Bake ≤ 200 ms per zone (DESKTOP) |
| Save compatibility | — |
| Security | Licence |
| Rollback / flag | `veyrmarch.ff.nav` |
| Definition of done | A.1 |

### BS-01

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-01 / GP / 3 |
| Priority | P0 |
| Player-visible outcome | The final boss is a different fight: a seated court, braziers, a commanding duel, a mass call |
| Existing problem | `play/bosses/graveking.ts` (23 lines) constructs a `Finlay` with new colours |
| Intended behaviour | Gameplay design §13.6 default fight (approved canon and shipped content only); naming pay-off reduces the roll-call cap; tells non-verbal; all D18 extras off |
| Implementation approach | New `GraveKing` class implementing `Boss` (`play/bossapi.ts`) with states `throne`, `rollcall`, `descend`, `duel`, `masscall`, `ward`, `final`, `dying`; courtiers are `skeleton` mobs flagged `courtier`; niches, braziers and dais built in `world/zones/citadel.ts`; laid names read from the Codex (solo) or server (MP-10d); numbers in `bossTables.ts`; placeholder `skeleton_warrior.glb` with the crown until A-08. |
| Files (verified) | `web/src/game/play/bosses/graveking.ts`, `web/src/game/play/bossapi.ts`, `web/src/game/world/zones/citadel.ts`, `web/src/game/data/bossTables.ts`, `web/src/game/data/naming.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-00, CB-01, CB-03, EN-01 |
| Owner decisions | — |
| Acceptance criteria | BT-GRAVEKING-01..06 + the §13.6 per-phase checks (including the roll-call cap table); humans: "different from Finlay" ≥ 4/5 for every tester |
| Automated tests | Boss harness solo and n = 2, 4 (after MP-30); unit for phase triggers and the cap |
| Visual evidence | Each phase at 844×390 and 1280×720 |
| Device / human testing | — |
| Performance | Arena ≤ Medium budget with 4 courtiers |
| Save compatibility | Worlds where `grave_king` is set stay finished; id, HP (1,800) and rewards unchanged |
| Security | Online hits still priced by `vm_boss_hit` (id `grave_king`) |
| Rollback / flag | `veyrmarch.ff.gk2` (old fight when off) |
| Definition of done | A.1 + human test filed |

### BS-02

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-02 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Cookie teaches parry and spacing |
| Existing problem | Cookie's fight is good but has no dizzy window or capped spin |
| Intended behaviour | Gameplay design §13.6 Cookie changes (slide dizzy 1.5 s, spin cap 3 ticks) |
| Implementation approach | `play/boss.ts` reading `bossTables.ts`. |
| Files (verified) | `web/src/game/play/boss.ts`, `web/src/game/data/bossTables.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-00, CB-03 |
| Owner decisions | — |
| Acceptance criteria | BT-COOKIE-01..06 + per-phase checks |
| Automated tests | Boss harness |
| Visual evidence | Phase screenshots |
| Device / human testing | — |
| Performance | — |
| Save compatibility | `cookie` flag unchanged |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cookie2` |
| Definition of done | A.1 |

### BS-03

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-03 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Boe teaches rolling through and punishing dizziness |
| Existing problem | No weak point |
| Intended behaviour | Gameplay design §13.6 Boe changes (collar weak point 2 s after each pulse ×1.5); ending text as shipped until D18 (P3) |
| Implementation approach | `play/bosses/boe.ts`. |
| Files (verified) | `web/src/game/play/bosses/boe.ts`, `web/src/game/data/bossTables.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-00 |
| Owner decisions | D18 |
| Acceptance criteria | BT-BOE-01..06 + per-phase checks |
| Automated tests | Boss harness |
| Visual evidence | Phase screenshots |
| Device / human testing | — |
| Performance | — |
| Save compatibility | `boe` flag unchanged |
| Security | — |
| Rollback / flag | `veyrmarch.ff.boe2` |
| Definition of done | A.1 (mechanics do not wait for D18) |

### BS-04

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-04 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Finlay punishes button-mashing |
| Existing problem | No arena change between phases |
| Intended behaviour | Gameplay design §13.6 Finlay change: two of eight floor segments fall at each phase change; kneel ending as shipped until D15 |
| Implementation approach | `play/bosses/finlay.ts`, `world/zones/keep.ts`. |
| Files (verified) | `web/src/game/play/bosses/finlay.ts`, `web/src/game/world/zones/keep.ts`, `web/src/game/data/bossTables.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-00 |
| Owner decisions | D15 |
| Acceptance criteria | BT-FINLAY-01..06 + per-phase checks |
| Automated tests | Boss harness |
| Visual evidence | Phase screenshots |
| Device / human testing | — |
| Performance | — |
| Save compatibility | `finlay` flag unchanged |
| Security | — |
| Rollback / flag | `veyrmarch.ff.finlay2` |
| Definition of done | A.1 (mechanics do not wait for D15) |

### C-01

| Field | Content |
| --- | --- |
| ID / lane / stage | C-01 / RN / 3 |
| Priority | P1 |
| Player-visible outcome | Cinematic moments use one reliable system |
| Existing problem | Boss reveals are hand-coded camera moves |
| Intended behaviour | Shot system: camera keys, letterbox (2.35:1 wide, 2:1 phones), hold, skip after first view; never hides a tell |
| Implementation approach | `engine/shots.ts` data-driven; existing reveals ported. |
| Files (verified) | `web/src/game/Game.ts` |
| New files | `web/src/game/engine/shots.ts` |
| Assets | None |
| Dependencies | T-02 |
| Owner decisions | — |
| Acceptance criteria | Existing boss reveals ported with identical framing (screenshots) |
| Automated tests | Harness |
| Visual evidence | Reveal frames |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | A.1 |

### BS-05

| Field | Content |
| --- | --- |
| ID / lane / stage | BS-05 / UI / 3 |
| Priority | P1 |
| Player-visible outcome | Boss moments land |
| Existing problem | Intros and defeats are minimal |
| Intended behaviour | Intros, defeat sequences, reward cards and world-change beats per boss with the shot system |
| Implementation approach | C-01 shots; reward card in `App.tsx`. |
| Files (verified) | `web/src/App.tsx` |
| New files | `web/src/game/engine/shots.ts` |
| Assets | None |
| Dependencies | C-01, BS-01, BS-02, BS-03, BS-04 |
| Owner decisions | — |
| Acceptance criteria | Each world change in campaign §7 visible after the kill (screenshots); skippable after the first view |
| Automated tests | Harness |
| Visual evidence | Each beat |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Seen-flags additive |
| Security | — |
| Rollback / flag | `veyrmarch.ff.bossshots` |
| Definition of done | A.1 |

### CB-09

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-09 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Daggers play close and sneaky |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Dagger moveset (Gameplay design §13.3), quickstep, backstab ×2.0 |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cb09` |
| Definition of done | A.1 |

### CB-10

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-10 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Axes break groups and shields |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Axe moveset; cleave ignores 40% of frontal guard |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cb10` |
| Definition of done | A.1 |

### CB-11

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-11 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Greatswords trade through hits |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Greatsword moveset; hyper-armour in the heavy; shieldless block |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cb11` |
| Definition of done | A.1 |

### CB-12

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-12 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Armour weight costs roll timing, not defence |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Equip load bands (light/medium/heavy) changing roll time and i-frames as §13.1 |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts`, `web/src/game/play/gear.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cb12` |
| Definition of done | A.1 |

### CB-13

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-13 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Charged and running attacks |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Per family; sprint + light = running attack |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-09, CB-10, CB-11 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | Server multipliers updated with MP-07 |
| Rollback / flag | `veyrmarch.ff.cb13` |
| Definition of done | A.1 |

### CB-14

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-14 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Crits break poise; backstabs |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Crit as a poise hit; back attacks on unaware foes |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | None |
| Security | Server multipliers updated with MP-07 |
| Rollback / flag | `veyrmarch.ff.cb14` |
| Definition of done | A.1 |

### CB-16

| Field | Content |
| --- | --- |
| ID / lane / stage | CB-16 / GP / 3 |
| Priority | P1 |
| Player-visible outcome | Swap between two weapons |
| Existing problem | Not in the MVP (gameplay design §13.3) |
| Intended behaviour | Two quick slots; 0.3 s swap; `alt_uid` saved (additive column) |
| Implementation approach | Moveset data + `systems/combat/*` using the CB-00 types. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/systems/combat/attack.ts`, `web/server/schema.sql` |
| New files | — |
| Assets | None |
| Dependencies | CB-08, E2E-02 |
| Owner decisions | — |
| Acceptance criteria | CT-03 for the family or feature; DPS within ±12% of the sword; CT-09 regression |
| Automated tests | Unit + bot |
| Visual evidence | Clip strips |
| Device / human testing | Human check in the next playtest milestone |
| Performance | — |
| Save compatibility | Additive (`alt_uid`); fixtures load |
| Security | — |
| Rollback / flag | `veyrmarch.ff.cb16` |
| Definition of done | A.1 |

### MP-11

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-11 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Rewards know who actually fought |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | `vm_mob_engage` + `vm_engagements` with spawn generations |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql` |
| New files | — |
| Assets | None |
| Dependencies | MP-03, E2E-02 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-12

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-12 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Every partner levels fairly; leeching limited |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | `vm_mob_killed` (lease, minimum time to kill) + `vm_mob_reward` (personal XP split among eligible members, personal roll, kill credit); `vm_loot` kept for solo; revive pool |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/net/events.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-11 |
| Owner decisions | D11 |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-13

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-13 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Standing still in a boss fight no longer pays |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Boss eligibility: ≥ 3% damage, or a revive, or 60% arena time |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql` |
| New files | — |
| Assets | None |
| Dependencies | MP-12 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-14

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-14 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Downed players can be rescued, fairly |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Downed state and validated revive (`vm_down`, `vm_revive_start/finish/cancel`) per MP design §6 |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/net/events.ts`, `web/src/game/systems/combat/hurt.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-05, T-02 |
| Owner decisions | D12 |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-30

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-30 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Boss fights scale with the party |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Encounter system on `vm_boss_reset`: join, `n_locked`, 20 s grace, disconnect rule, `party` Config A as data |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/data/bossTables.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-03, BS-00 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-31

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-31 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Bosses fight a party, not one player |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Damage multiplier and threat with target switching; one multi-target and one arena-wide attack per phase at n ≥ 2 |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/src/game/play/boss.ts`, `web/src/game/play/bosses/finlay.ts`, `web/server/schema.sql`, `web/server/rpc.test.mjs`, `web/src/game/Game.ts`, `web/src/game/systems/net/events.ts`, `web/src/game/systems/net/revive.test.ts`, `web/src/game/play/bossapi.ts`, `web/src/net/realm.ts`, `web/scripts/mp/scenarios.mjs` |
| New files | — |
| Assets | None |
| Dependencies | MP-30 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-32

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-32 / SV / 3 |
| Priority | P0 |
| Player-visible outcome | Four players cannot stun-lock a boss |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Boss stagger immunity (one per 8 s); `vm_parry` for bosses |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/data/bossTables.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-30, CB-03 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-15

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-15 / SV / 3 |
| Status | **partial** (PR #38 (GP-quests)): The shared side-mission flow, party kill and step credit, one-time rewards and late-join sync are implemented and covered by the RPC tests. Missing: MP-15 requires the MPT and SEC scenarios at n = 1, 2, 3, 4 and solo-equivalence MPT-26; no MPT scenario was added or run, and the four-client driver was not run locally. The pre-sync CI run on f25de09 passed 6/6 checks but did not verify these MP-15 scenarios. |
| Priority | P1 |
| Player-visible outcome | Partners both progress kill steps |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Party quest credit for kill and boss steps |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/quests.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-12 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-33

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-33 / SV / 3 |
| Priority | P1 |
| Player-visible outcome | Mechanics that reward cooperation |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | MP design §4.4 and §13.4 mechanics, Cookie and Boe first |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/src/game/play/boss.ts`, `web/src/game/play/bosses/boe.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-31, BS-02, BS-03 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

### MP-34

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-34 / SV / 3 |
| Priority | P1 |
| Player-visible outcome | Adds and revive pool scale with the party |
| Existing problem | See MP design §2.2, §4 and §13.1 |
| Intended behaviour | Adds by party size; revive pool on the boss bar |
| Implementation approach | As MP design §2.3 B and §4; SQL in `schema.sql`; client glue in `systems/net/*`. |
| Files (verified) | `web/src/game/play/boss.ts`, `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | MP-30, MP-14 |
| Owner decisions | — |
| Acceptance criteria | The MPT and SEC scenarios named for it in the MP test spec pass at n = 1, 2, 3, 4; solo identical (MPT-26) |
| Automated tests | RPC tests + MP driver at n = 1–4 |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Within the per-world message cap (MP-24) |
| Save compatibility | Additive tables and columns; fixtures load |
| Security | Stage B: limits, does not eliminate, the dishonest-runner cases (MP design §13.2) |
| Rollback / flag | `veyrmarch.ff.mpB` |
| Definition of done | A.1 |

#### Stage 3 P2 tasks

| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| BS-06 | GP | Optional Grave King lore extras | The D18 proposals behind `veyrmarch.ff.gk_lore`: spoken roll words, the dais naming, "last roll", the P2 ending | BS-01 | D18 | Flag off: no proposal string appears (RT-10); flag on: each extra works and difficulty is unchanged (BT-GRAVEKING-04 within ±10%) |
| CB-15 | GP | Finishers on staggered humanoids | Under 30% HP while staggered; invulnerable during; never on bosses (CT-06) | CB-03, CB-05 | — | As behaviour; boss or combat tests unchanged or improved |
| EN-03 | GP | Foe mix-ups | ≥ 3 attack patterns per family | EN-01 | — | As behaviour; boss or combat tests unchanged or improved |
| K-11 | GP | Mastery shows | Earlier tell cue at bestiary "Mastered" | EN-01 | — | As behaviour; boss or combat tests unchanged or improved |
| K-12 | GP | Fights adapt | Within-fight adaptation (Gameplay design §13.5) | EN-01 | — | As behaviour; boss or combat tests unchanged or improved |
| A-05 | ART | Cookie model upgrade | Asset #11 (route C; D5) | BS-02 | D5 | As behaviour; boss or combat tests unchanged or improved |
| A-06 | ART | Boe model upgrade | Asset #10 (route C; D5) | BS-03, N-06 | D5 | As behaviour; boss or combat tests unchanged or improved |
| A-07 | ART | Finlay model upgrade | Asset #9 (route C; D5) | BS-04, A-01 | D5 | As behaviour; boss or combat tests unchanged or improved |
| A-08 | ART | Grave King model and arena art | Asset #8 (arena route D; King route C; D5) | BS-01 | D5 | As behaviour; boss or combat tests unchanged or improved |

## Stage 4 — World, campaign, progression and endgame

### GP-mining

| Field | Content |
| --- | --- |
| ID / lane / stage | GP-mining / GP / 4 |
| Status | **partial** (feature/GP-mining): Tier-gated instanced seams, Lanternvein Mine, Holt smelting, additive character persistence and idempotent realm strikes. The hosted realm migration and physical-device performance are not verified. |
| Priority | P1 |
| Player-visible outcome | Swing a pick to split open stone and ore seams |
| Existing problem | Gathering ore gives one item per tap; walls break once and only in solo play. |
| Intended behaviour | Equipped picks crack and deplete respawning seams across the surface and in Lanternvein Mine. Deeper seams need higher tiers. Holt smelts iron and coal into steel. |
| Implementation approach | Shared pick and drop catalog, instanced rock meshes and an additive per-character realm RPC. |
| Files (verified) | `web/src/game/data/mining.ts`, `web/src/game/Game.ts`, `web/src/game/world/nodes.ts`, `web/server/schema.sql`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | — |
| Owner decisions | — |
| Acceptance criteria | Mine with multiple visible hits, harvest tier-gated ore once, smelt it, and reload the same character without losing progress. |
| Automated tests | Mining unit tests, realm RPC and old-save fixtures, scripts/mining.mjs. |
| Visual evidence | Scripted entrance, cave, crack stages, ore drop and smelting screenshots. |
| Device / human testing | Headless browser evidence only; device budget not claimed. |
| Performance | At most two instanced rock meshes per zone, no per-seam mesh or shadow pass. |
| Save compatibility | Additive; old characters start with untouched seams. |
| Security | Realm validates position, equipped pick, rates and server-side rewards; accepted strike IDs cannot replay. |
| Rollback / flag | The client detects vm_mine; a realm without the migration retains its legacy gathering. |
| Definition of done | Local checks green; host migration is separate. |

### CP-09

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-09 / UI / 4 |
| Priority | P1 |
| Player-visible outcome | New players are playing within three taps |
| Existing problem | The title asks for world choices before play |
| Intended behaviour | Begin / Play with friends; a first character skips world creation; link-join (Gameplay design §2) |
| Implementation approach | `App.tsx` title flow; `net/solo.ts` default world. |
| Files (verified) | `web/src/App.tsx`, `web/src/net/solo.ts` |
| New files | — |
| Assets | None |
| Dependencies | P0-06, IN-01 |
| Owner decisions | — |
| Acceptance criteria | ≤ 3 taps to control (CL-01); old worlds still listed |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp09` |
| Definition of done | A.1 |

### CP-10

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-10 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | The first hour teaches roll, block, parry and lock without a manual |
| Existing problem | Tutorialising is text-heavy |
| Intended behaviour | Gameplay design §3–§4 sequence: cold open prompts, the sheep-pen wolf, Mara's forge lesson, the Redcap as parry |
| Implementation approach | Quest steps and prompts in `data/quests.ts` (data contract, quest map §10); `Game.ts` prompt hooks. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets | None |
| Dependencies | CP-09, CB-08, E2E-02 |
| Owner decisions | — |
| Acceptance criteria | Human testers use roll, block, parry and lock unprompted (E2E-07); fixtures mid-`q_bell` still finish (Test B) |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp10` |
| Definition of done | A.1 |

### CP-03

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-03 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Main quests have a reason, a memorable activity and a conclusion |
| Existing problem | Several main steps are "go there, kill N" |
| Intended behaviour | Quest map §2 rewrites using the §10 data contract and step mapping table |
| Implementation approach | Per quest one PR: data in `data/quests.ts` + mirrored `vm_quests` via `gen-seed.mjs`; `retired` steps mapped. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/server/gen-seed.mjs`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02, P0-11, CP-08 |
| Owner decisions | — |
| Acceptance criteria | Every fixture at every step loads and finishes (E2E-04); EC-00 shows the XP change is ≥ 0 at every gate |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp03` |
| Definition of done | A.1 |

### CP-04

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-04 / GP / 4 |
| Status | **partial** (GP-missions-kingdom): Four level 5–6 Harrenvale commissions use the existing town and countryside. Realm seed, legacy checkpoint and party-credit coverage included; EC-00 main-path XP is unchanged. The card-wide side-quest review and D16 changes are not part of this delivery. |
| Priority | P1 |
| Player-visible outcome | Side quests worth doing |
| Existing problem | Several side quests are filler |
| Intended behaviour | Quest map §3 keep/rewrite/cut; cut quests auto-complete with their old reward |
| Implementation approach | As CP-03. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02, CP-03 |
| Owner decisions | D16 |
| Acceptance criteria | No in-progress quest strands (Test B); EC-00 shows no main-path XP loss |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp04` |
| Definition of done | A.1 |

### RG-01

| Field | Content |
| --- | --- |
| ID / lane / stage | RG-01 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Act I toys come alive while Cookie lives |
| Existing problem | Act I has no regional mechanic |
| Intended behaviour | Toy Aggro (Gameplay design §5) |
| Implementation approach | Mob variant `toy` in `play/mobs.ts`; world flag `cookie` ends it. |
| Files (verified) | `web/src/game/play/mobs.ts`, `web/src/game/world/dungeon.ts` |
| New files | — |
| Assets | None |
| Dependencies | EN-01 |
| Owner decisions | — |
| Acceptance criteria | Toys wake while Cookie lives and stop after (RT-01) |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.rg01` |
| Definition of done | A.1 |

### CP-05

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-05 / GP / 4 |
| Status | **partial** (GP-missions-ch2): Caldus offers three Chapter II party missions at levels 15–17, including The Last Drummer. These use existing places, foes, items and quest steps and are gated with the Chapter II roads. The other regional stories and full RT-10 review are outside this slice. |
| Priority | P1 |
| Player-visible outcome | Six authored side stories |
| Existing problem | Side content lacks people and turns |
| Intended behaviour | Quest map §3 six stories using approved or shipped lore only; proposals behind `lore_*` flags (Gameplay design §9A) |
| Implementation approach | Quest data + NPC dialogue. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/src/game/play/npcs.ts` |
| New files | — |
| Assets | None |
| Dependencies | CP-04, RG-01 |
| Owner decisions | D18 |
| Acceptance criteria | Each has a place, a person and a turn (human review); RT-10 passes |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp05` |
| Definition of done | A.1 |

### CP-01

| Field | Content |
| --- | --- |
| ID / lane / stage | CP-01 / GP / 4 |
| Priority | P0 |
| Player-visible outcome | A real ending after the Grave King |
| Existing problem | The campaign stops at a title card |
| Intended behaviour | Gameplay design §8 epilogue using only the approved elements of §9A by default; proposals behind flags |
| Implementation approach | `q_epilogue` quest + ending sequence with C-01 shots; village changes from flags. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/src/App.tsx`, `web/src/game/world/overworld.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-01, C-01, CP-02 |
| Owner decisions | D17 |
| Acceptance criteria | The ending plays after the Grave King, solo and online; RT-10 passes |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.cp01` |
| Definition of done | A.1 |

### RG-03

| Field | Content |
| --- | --- |
| ID / lane / stage | RG-03 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | The Mire is a place you wade through |
| Existing problem | Water only slows |
| Intended behaviour | Knee-deep water rules and the rot status; Rot Tonic cures |
| Implementation approach | `Game.ts` water block; status in `systems/combat/hurt.ts`. |
| Files (verified) | `web/src/game/Game.ts`, `web/src/game/world/zones/mire.ts`, `web/src/game/data/items.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-08 |
| Owner decisions | — |
| Acceptance criteria | RT-04; Rot Tonic purchasable before the Mire |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.rg03` |
| Definition of done | A.1 |

### RG-04

| Field | Content |
| --- | --- |
| ID / lane / stage | RG-04 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Naming the dead matters |
| Existing problem | Naming is solo-only and its pay-off is not felt |
| Intended behaviour | Naming feeds the Grave King's roll-call cap (BS-01); dread fields |
| Implementation approach | Reads `data/naming.ts` state; online after MP-10d. |
| Files (verified) | `web/src/game/data/naming.ts`, `web/src/game/world/zones/waste.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-01 |
| Owner decisions | — |
| Acceptance criteria | Roll-call cap table holds (§13.6); RT-08 |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.rg04` |
| Definition of done | A.1 |

### EX-01

| Field | Content |
| --- | --- |
| ID / lane / stage | EX-01 / RN / 4 |
| Priority | P1 |
| Player-visible outcome | Exploring is rewarded with places, not checklists |
| Existing problem | Per-zone collectible checklists |
| Intended behaviour | Three curated exceptional places per region (Gameplay design §5), each with a hint and a reward with a job (graphics spec §3.5 dressing rule) |
| Implementation approach | Zone builders + `data/explore.ts`. |
| Files (verified) | `web/src/game/data/explore.ts`, `web/src/game/world/overworld.ts` |
| New files | — |
| Assets | None |
| Dependencies | A-20, A-21, A-22 |
| Owner decisions | — |
| Acceptance criteria | Each place has a hint and a reward; RT-01..09 human check |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.ex01` |
| Definition of done | A.1 |

### EC-02

| Field | Content |
| --- | --- |
| ID / lane / stage | EC-02 / GP / 4 |
| Status | **partial** (feature/GP-new-items): Adds a tier-5 spear, tier-6 mace and tier-7 dagger, plus a Grave Iron shield and a boar drop used in a new healing meal. Catalog, realm crafting and old-save tests cover the expansion; EC-00 is unchanged. The full family-by-tier matrix and visual evidence remain open. |
| Priority | P1 |
| Player-visible outcome | Every weapon family exists at every tier |
| Existing problem | Families are missing at several tiers |
| Intended behaviour | Quest map §6.1 tiers |
| Implementation approach | Item data in `data/items.ts`; shops and recipes in `data/shops.ts`, seed. |
| Files (verified) | `web/src/game/data/items.ts`, `web/src/game/data/shops.ts`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | CB-13, A-11 |
| Owner decisions | — |
| Acceptance criteria | PM-04 static check; one weapon per family per tier obtainable in its act |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.ec02` |
| Definition of done | A.1 |

### EC-03

| Field | Content |
| --- | --- |
| ID / lane / stage | EC-03 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Uniques stay useful |
| Existing problem | Boss uniques fall behind tier weapons |
| Intended behaviour | Reforging uniques (`vm_items.tier`) at 200/400/800/1,600 crowns per tier, unlocked by *Maren's Name* |
| Implementation approach | SQL + item data. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/data/items.ts` |
| New files | — |
| Assets | None |
| Dependencies | CP-05, E2E-02 |
| Owner decisions | — |
| Acceptance criteria | PM-03; old uniques unchanged until reforged |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.ec03` |
| Definition of done | A.1 |

### EC-04

| Field | Content |
| --- | --- |
| ID / lane / stage | EC-04 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Crowns have something worth buying |
| Existing problem | Crowns accumulate unspent |
| Intended behaviour | Quest map §7.2 sinks |
| Implementation approach | Shop and service data. |
| Files (verified) | `web/src/game/data/shops.ts`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | EC-03 |
| Owner decisions | — |
| Acceptance criteria | PM-05 economy band; EC-00 shows unspent ≤ 3,000 at the epilogue |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.ec04` |
| Definition of done | A.1 |

### EC-01

| Field | Content |
| --- | --- |
| ID / lane / stage | EC-01 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Mining progression is earned |
| Existing problem | The Iron Pick is sold at `hv_holt`, bypassing Cookie's Pickaxe |
| Intended behaviour | Remove `wpn_iron_pick` from `hv_holt`; craftable after `cookie` (recipe `requires_flag` in `vm_craft`) |
| Implementation approach | Data + SQL. |
| Files (verified) | `web/src/game/data/shops.ts`, `web/server/schema.sql`, `web/server/seed.sql` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02 |
| Owner decisions | D19 |
| Acceptance criteria | Owned picks kept; shop test; recipe gate test |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.ec01` |
| Definition of done | A.1 |

### R-01

| Field | Content |
| --- | --- |
| ID / lane / stage | R-01 / GP / 4 |
| Priority | P1 |
| Player-visible outcome | Levels and Marks both mean something |
| Existing problem | Talents and Marks overlap |
| Intended behaviour | Disciplines (D1 option c) with migration keeping spent points |
| Implementation approach | Data + SQL; quest map §5. |
| Files (verified) | `web/src/game/data/talents.ts`, `web/server/schema.sql` |
| New files | — |
| Assets | None |
| Dependencies | E2E-02, P0-11 |
| Owner decisions | D1 |
| Acceptance criteria | Old saves keep every node; new nodes need evidence (fixture test) |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Additive; E2E-04 (Test B) passes on every fixture |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `veyrmarch.ff.r01` |
| Definition of done | A.1 |

### MP-10f

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-10f / SV / 4 |
| Priority | P0 |
| Player-visible outcome | Two friends can play Chapter II online |
| Existing problem | Chapter II is off online |
| Intended behaviour | Production rollout in an owner-approved window: backup, migrate, inventory diff, set `content_version`, two-phone check |
| Implementation approach | Owner-run; Q-01 checklist. |
| Files (verified) | `Docs/ops/RELEASE_CHECKLIST.md` |
| New files | — |
| Assets | None |
| Dependencies | MP-10e, Q-01 |
| Owner decisions | D14 |
| Acceptance criteria | Two friends reach the Wasteland online; inventory diff filed |
| Automated tests | A.1 + E2E PM/RT tests named in the acceptance |
| Visual evidence | Screenshots of the new content at 844×390 and 1280×720 |
| Device / human testing | Human check at the next E2E milestone (E2E-07) |
| Performance | Region views within budget |
| Save compatibility | Backup before; rollback plan in Q-01 |
| Security | Server validates any new reward or step (no client-decided outcome) |
| Rollback / flag | `CHAPTER2_ONLINE` / `content_version` |
| Definition of done | A.1 |

#### Stage 4 P2 tasks

| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| GP-base-stations | GP | Return to your homestead to craft optional gear and supplies | Five buildable solo stations, each with two tiers. Personal chests supply base recipes; town recipes and the main road stay available as before. | P0-11 | — | Build a forge from gathered materials and craft with chest stock; show station, tier and online lock in the recipe book; verify old saves and rollback; compare campaign simulation before and after. |
| CP-07 | GP | Tanic's reveals | Bible reveal 1 by default; the P4 version behind a flag | CP-05 | D18 | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| RG-02 | GP | Law in Harrenvale | Warn, fine, `q_oath` salute; never a fail state | EN-02 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EX-02 | GP | Hunts replace the bounty board | Nine named elites with lairs; bounty progress converted to crowns on first load | EN-01, E2E-02 | D19 | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EX-03 | GP | Rumours at Odo's tavern | Bought hints for exceptional places | EX-01 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EC-05 | GP | Set bonuses that change play | Grave Iron 3-piece; Ruined Banner gets a use or is cut | CB-12 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| R-02 | GP | Weapon-family Marks | One move per family | R-01, CB-13 | D1 | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| R-04 | GP | Boss uniques open new ways through old zones | e.g. Soulbreaker opens more than the ossuary | EX-01 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| E-04 | GP | Hearthfen NPC day schedules | Villagers sleep, work, eat | I-01 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| R-05 | GP | Hearthfen reputation | Reputation from help given | E-04 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| E-05 | GP | Roaming merchant | On the Kingsroad | E-04 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| E-06 | GP | World events | Goblin raid; night of the dead (party-scaled via MP-30) | EN-02, MP-30 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EG-01 | GP | Boss rematches | Warden Rematches with variants and modifiers; online via MP-44 | BS-01, BS-02, BS-03, BS-04 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EG-02 | GP | The Ossuary Deep | Five floors from existing spaces; Wardens' Rest only with P5 | BS-01 | D18 | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EG-03 | GP | Mark "Sworn" rank | A rank beyond III for mastery | R-01 | D1 | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| EG-05 | GP | Levels 21–25 from endgame only | Verified with EC-00 and the E2E bands | CP-08, EG-01 | — | Outcome demonstrated in a bot or human run; Test B passes; EC-00 shows no main-path regression |
| GX-01b | GP | Vault and drop at authored ledges | Context vault or drop at authored ledges only; no free jump | GX-01, N-01 | D19 | Harness at each authored ledge |

## Stage 5 — Interface, audio, presentation and co-op content

### U-06

| Field | Content |
| --- | --- |
| ID / lane / stage | U-06 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | A clearer HUD and boss bar |
| Existing problem | HUD is busy and the boss bar has no phases |
| Intended behaviour | HUD redesign; boss bar with phase pips and revive pool |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-20 |
| Owner decisions | — |
| Acceptance criteria | No overlap (CL-03); boss phases readable at 844×390 |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u06` |
| Definition of done | A.1 |

### U-07

| Field | Content |
| --- | --- |
| ID / lane / stage | U-07 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Touch controls fit every hand |
| Existing problem | Fixed layout |
| Intended behaviour | Layout editor, size slider 0.8–1.5×, mirror; multi-touch stress |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/ui/Controls.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-01, IN-01 |
| Owner decisions | — |
| Acceptance criteria | CL-02 4 simultaneous touches; layout persists |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u07` |
| Definition of done | A.1 |

### U-08

| Field | Content |
| --- | --- |
| ID / lane / stage | U-08 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | The bag shows what matters |
| Existing problem | Item cards lack deltas and art |
| Intended behaviour | Bag and equipment with item cards, stat deltas, character preview; family move preview (U-23) |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-01 |
| Owner decisions | — |
| Acceptance criteria | VR-02; pad reachable in ≤ 3 presses |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u08` |
| Definition of done | A.1 |

### U-10

| Field | Content |
| --- | --- |
| ID / lane / stage | U-10 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | The journal is easy to navigate |
| Existing problem | Flat journal |
| Intended behaviour | Two-level navigation (L opens; tabs) |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-01, IN-01 |
| Owner decisions | — |
| Acceptance criteria | Every tab reachable by pad in ≤ 3 presses |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u10` |
| Definition of done | A.1 |

### U-15

| Field | Content |
| --- | --- |
| ID / lane / stage | U-15 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Settings cover comfort and access |
| Existing problem | Few settings |
| Intended behaviour | Tiers with preview, FPS cap, reduced motion, subtitles, text size, colour-blind tells, remap (IN-01 UI), haptics, toggles from gameplay design §13.2 rule 5 |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-01, IN-01 |
| Owner decisions | — |
| Acceptance criteria | Settings persist; remap works for keyboard and pad |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u15` |
| Definition of done | A.1 |

### U-04

| Field | Content |
| --- | --- |
| ID / lane / stage | U-04 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Character creation shows the character |
| Existing problem | No live preview |
| Intended behaviour | Creator with live 3D preview, body type, face presets, randomise |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx`, `web/src/game/engine/models.ts` |
| New files | — |
| Assets | None |
| Dependencies | U-01 |
| Owner decisions | — |
| Acceptance criteria | Choices persist into the world (fixture test) |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u04` |
| Definition of done | A.1 |

### U-18

| Field | Content |
| --- | --- |
| ID / lane / stage | U-18 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Menus are accessible |
| Existing problem | No audit |
| Intended behaviour | Contrast ≥ 4.5:1, focus order, aria labels, reduced motion |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx`, `web/src/styles.css` |
| New files | — |
| Assets | None |
| Dependencies | U-01, U-06, U-08, U-10, U-15 |
| Owner decisions | — |
| Acceptance criteria | axe-core clean on menus (AX-01) |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u18` |
| Definition of done | A.1 |

### U-21

| Field | Content |
| --- | --- |
| ID / lane / stage | U-21 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | The objective line says why |
| Existing problem | Objectives say only where |
| Intended behaviour | Text for every main step |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/game/data/quests.ts`, `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | CP-03 |
| Owner decisions | — |
| Acceptance criteria | Every main step has a why line (static check) |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u21` |
| Definition of done | A.1 |

### U-22

| Field | Content |
| --- | --- |
| ID / lane / stage | U-22 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Quick bar for weapons and items |
| Existing problem | No quick slots |
| Intended behaviour | Main, alt, Ember, heal; touch weapon icon swaps (gameplay design §13.2) |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx`, `web/src/ui/Controls.tsx` |
| New files | — |
| Assets | None |
| Dependencies | IN-01, CB-16 |
| Owner decisions | — |
| Acceptance criteria | CL-03; swap via the icon works |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u22` |
| Definition of done | A.1 |

### U-23

| Field | Content |
| --- | --- |
| ID / lane / stage | U-23 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Item cards preview how a weapon plays |
| Existing problem | Cards show numbers only |
| Intended behaviour | Card art, stat deltas, family move preview |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | U-08, CB-02 |
| Owner decisions | — |
| Acceptance criteria | VR-02 |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.u23` |
| Definition of done | A.1 |

### MP-39

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-39 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Partners' state is readable |
| Existing problem | No party frame |
| Intended behaviour | Party frame with Marks, down and revive indicators |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx` |
| New files | — |
| Assets | None |
| Dependencies | MP-14, U-06 |
| Owner decisions | — |
| Acceptance criteria | Readable at 844×390 |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mp39` |
| Definition of done | A.1 |

### CO-07

| Field | Content |
| --- | --- |
| ID / lane / stage | CO-07 / UI / 5 |
| Priority | P1 |
| Player-visible outcome | Co-op works without voice chat |
| Existing problem | No pings |
| Intended behaviour | Pings (G / D-pad down / long-press map) and audio cues for co-op mechanics |
| Implementation approach | React components in `web/src/ui/` and `App.tsx` using U-01 tokens; game state through the existing `Game` API. |
| Files (verified) | `web/src/App.tsx`, `web/src/game/systems/net/events.ts` |
| New files | — |
| Assets | None |
| Dependencies | U-06, IN-01, T-01 |
| Owner decisions | — |
| Acceptance criteria | A human party completes boss mechanics without voice |
| Automated tests | Playwright screen tests; VR-02 pixel diff |
| Visual evidence | The screen at 390×844, 844×390, 1280×720 and 1920×1080 |
| Device / human testing | One phone and one pad pass (CL-03/CL-04) |
| Performance | UI work ≤ 1 ms per frame on the HUD (DESKTOP) |
| Save compatibility | Settings additive under existing keys |
| Security | — |
| Rollback / flag | `veyrmarch.ff.co07` |
| Definition of done | A.1 |

### AU-01

| Field | Content |
| --- | --- |
| ID / lane / stage | AU-01 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Footsteps by surface |
| Existing problem | Audio is largely procedural and generic |
| Intended behaviour | Grass, dirt, stone, wood, water, ash, straw via `surfaceAt`; on `steps` markers |
| Implementation approach | Recorded CC0 or licensed sets registered in P0-04; played through `engine/audio.ts` using CB-00 timing (`sfxAt`, `steps`). |
| Files (verified) | `web/src/game/engine/audio.ts`, `web/src/game/engine/music.ts` |
| New files | — |
| Assets | None |
| Dependencies | N-02, P0-04 |
| Owner decisions | — |
| Acceptance criteria | The AU-T test for it passes (E2E spec §13) |
| Automated tests | AU-T tests |
| Visual evidence | — |
| Device / human testing | Phone speaker and headphones check |
| Performance | Audio decode ≤ 2 MB per zone resident |
| Save compatibility | — |
| Security | Licences registered |
| Rollback / flag | `veyrmarch.ff.au01` |
| Definition of done | A.1 |

### AU-02

| Field | Content |
| --- | --- |
| ID / lane / stage | AU-02 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Impacts by material |
| Existing problem | Audio is largely procedural and generic |
| Intended behaviour | Flesh, bone, wood, metal, shield, toy |
| Implementation approach | Recorded CC0 or licensed sets registered in P0-04; played through `engine/audio.ts` using CB-00 timing (`sfxAt`, `steps`). |
| Files (verified) | `web/src/game/engine/audio.ts`, `web/src/game/engine/music.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-01 |
| Owner decisions | — |
| Acceptance criteria | The AU-T test for it passes (E2E spec §13) |
| Automated tests | AU-T tests |
| Visual evidence | — |
| Device / human testing | Phone speaker and headphones check |
| Performance | Audio decode ≤ 2 MB per zone resident |
| Save compatibility | — |
| Security | Licences registered |
| Rollback / flag | `veyrmarch.ff.au02` |
| Definition of done | A.1 |

### AU-03

| Field | Content |
| --- | --- |
| ID / lane / stage | AU-03 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Every tell has a sound |
| Existing problem | Audio is largely procedural and generic |
| Intended behaviour | A distinct cue per foe and boss attack |
| Implementation approach | Recorded CC0 or licensed sets registered in P0-04; played through `engine/audio.ts` using CB-00 timing (`sfxAt`, `steps`). |
| Files (verified) | `web/src/game/engine/audio.ts`, `web/src/game/engine/music.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-00, EN-01 |
| Owner decisions | — |
| Acceptance criteria | The AU-T test for it passes (E2E spec §13) |
| Automated tests | AU-T tests |
| Visual evidence | — |
| Device / human testing | Phone speaker and headphones check |
| Performance | Audio decode ≤ 2 MB per zone resident |
| Save compatibility | — |
| Security | Licences registered |
| Rollback / flag | `veyrmarch.ff.au03` |
| Definition of done | A.1 |

### AU-06

| Field | Content |
| --- | --- |
| ID / lane / stage | AU-06 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Victory and reward stings |
| Existing problem | Audio is largely procedural and generic |
| Intended behaviour | Stings for boss kills, rewards, rank-ups |
| Implementation approach | Recorded CC0 or licensed sets registered in P0-04; played through `engine/audio.ts` using CB-00 timing (`sfxAt`, `steps`). |
| Files (verified) | `web/src/game/engine/audio.ts`, `web/src/game/engine/music.ts` |
| New files | — |
| Assets | None |
| Dependencies | BS-05 |
| Owner decisions | — |
| Acceptance criteria | The AU-T test for it passes (E2E spec §13) |
| Automated tests | AU-T tests |
| Visual evidence | — |
| Device / human testing | Phone speaker and headphones check |
| Performance | Audio decode ≤ 2 MB per zone resident |
| Save compatibility | — |
| Security | Licences registered |
| Rollback / flag | `veyrmarch.ff.au06` |
| Definition of done | A.1 |

### F-01

| Field | Content |
| --- | --- |
| ID / lane / stage | F-01 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Impacts look like what was hit |
| Existing problem | Effects are generic |
| Intended behaviour | Surface-specific impact particles and decals |
| Implementation approach | `engine/fx.ts`, `engine/particles.ts`; one call per system. |
| Files (verified) | `web/src/game/engine/fx.ts`, `web/src/game/engine/particles.ts` |
| New files | — |
| Assets | None |
| Dependencies | CB-01 |
| Owner decisions | — |
| Acceptance criteria | Effect visible at Low and High (screenshots); call count unchanged per system |
| Automated tests | Bench |
| Visual evidence | Strips |
| Device / human testing | — |
| Performance | ≤ 1 call per system |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.fx2` |
| Definition of done | A.1 |

### F-02

| Field | Content |
| --- | --- |
| ID / lane / stage | F-02 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Dust and prints |
| Existing problem | Effects are generic |
| Intended behaviour | Roll and landing dust; footprints in mud and snow (pooled decals) |
| Implementation approach | `engine/fx.ts`, `engine/particles.ts`; one call per system. |
| Files (verified) | `web/src/game/engine/fx.ts`, `web/src/game/engine/particles.ts` |
| New files | — |
| Assets | None |
| Dependencies | N-02 |
| Owner decisions | — |
| Acceptance criteria | Effect visible at Low and High (screenshots); call count unchanged per system |
| Automated tests | Bench |
| Visual evidence | Strips |
| Device / human testing | — |
| Performance | ≤ 1 call per system |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.fx2` |
| Definition of done | A.1 |

### F-09

| Field | Content |
| --- | --- |
| ID / lane / stage | F-09 / RN / 5 |
| Priority | P1 |
| Player-visible outcome | Impacts read on Low |
| Existing problem | Effects are generic |
| Intended behaviour | Low-tier variants for every effect (graphics spec §6) |
| Implementation approach | `engine/fx.ts`, `engine/particles.ts`; one call per system. |
| Files (verified) | `web/src/game/engine/fx.ts`, `web/src/game/engine/particles.ts` |
| New files | — |
| Assets | None |
| Dependencies | F-01 |
| Owner decisions | — |
| Acceptance criteria | Effect visible at Low and High (screenshots); call count unchanged per system |
| Automated tests | Bench |
| Visual evidence | Strips |
| Device / human testing | — |
| Performance | ≤ 1 call per system |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.fx2` |
| Definition of done | A.1 |

### CO-02

| Field | Content |
| --- | --- |
| ID / lane / stage | CO-02 / SV / 5 |
| Priority | P0 |
| Player-visible outcome | Quest credit is fair in a party |
| Existing problem | Co-op campaign rules are not implemented (MP design §11) |
| Intended behaviour | MP design §11 credit rules |
| Implementation approach | Server quest logic + client prompts. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/quests.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-15 |
| Owner decisions | — |
| Acceptance criteria | E2E Tests C and E scenarios for it pass at n = 2, 3, 4; solo unchanged |
| Automated tests | MP driver + E2E |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Fixtures load; mixed-stage fixtures from E2E-02 |
| Security | Server-validated |
| Rollback / flag | `veyrmarch.ff.coop` |
| Definition of done | A.1 |

### CO-03

| Field | Content |
| --- | --- |
| ID / lane / stage | CO-03 / SV / 5 |
| Priority | P0 |
| Player-visible outcome | No soft locks across mixed quest stages |
| Existing problem | Co-op campaign rules are not implemented (MP design §11) |
| Intended behaviour | Mixed progression and finished-world rules |
| Implementation approach | Server quest logic + client prompts. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/quests.ts` |
| New files | — |
| Assets | None |
| Dependencies | CO-02 |
| Owner decisions | — |
| Acceptance criteria | E2E Tests C and E scenarios for it pass at n = 2, 3, 4; solo unchanged |
| Automated tests | MP driver + E2E |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Fixtures load; mixed-stage fixtures from E2E-02 |
| Security | Server-validated |
| Rollback / flag | `veyrmarch.ff.coop` |
| Definition of done | A.1 |

### CO-06

| Field | Content |
| --- | --- |
| ID / lane / stage | CO-06 / SV / 5 |
| Priority | P0 |
| Player-visible outcome | Everyone sees the ending |
| Existing problem | Co-op campaign rules are not implemented (MP design §11) |
| Intended behaviour | Epilogue for every participant and late arrivals |
| Implementation approach | Server quest logic + client prompts. |
| Files (verified) | `web/server/schema.sql`, `web/src/game/systems/quests.ts` |
| New files | — |
| Assets | None |
| Dependencies | CP-01, CO-03 |
| Owner decisions | — |
| Acceptance criteria | E2E Tests C and E scenarios for it pass at n = 2, 3, 4; solo unchanged |
| Automated tests | MP driver + E2E |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | Fixtures load; mixed-stage fixtures from E2E-02 |
| Security | Server-validated |
| Rollback / flag | `veyrmarch.ff.coop` |
| Definition of done | A.1 |

### MP-20

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-20 / SV / 5 |
| Priority | P1 |
| Player-visible outcome | Remote attacks start on time |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Urgent action-start events; send-on-change |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-02 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-21

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-21 / SV / 5 |
| Priority | P1 |
| Player-visible outcome | Partners move smoothly |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Sender-time interpolation, 150 ms extrapolation clamp |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-02 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | Two phones in the soak |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-22

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-22 / SV / 5 |
| Priority | P1 |
| Player-visible outcome | Zones do not flood each other |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Per-zone topics |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-04 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-23

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-23 / SV / 5 |
| Priority | P1 |
| Player-visible outcome | Reconnects recover cleanly |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | `sync?` resync; fetch world JSON on reconnect |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-02 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | Two phones in the soak |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-24

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-24 / SV / 5 |
| Priority | P1 |
| Player-visible outcome | The project never hits its message quota |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Per-world message cap and project warning |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-20 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | Project peak ≤ 80% of quota in the soak |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-50

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-50 / SV / 5 |
| Priority | P0 |
| Player-visible outcome | Balance is measured |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Encounter log + `balance-report.mjs` |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-30, MP-14 |
| Owner decisions | — |
| Acceptance criteria | The MPT scenarios for it pass at n = 1–4 on L3/L4 |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

### MP-51

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-51 / SV / 5 |
| Priority | P0 |
| Player-visible outcome | Co-op numbers set by playtests |
| Existing problem | MP design §7 and §9 |
| Intended behaviour | Human sessions per party size per boss; Config A vs B |
| Implementation approach | `systems/net/*`, `web/src/net/room.ts`, SQL where needed. |
| Files (verified) | `web/src/game/systems/net/events.ts`, `web/src/net/room.ts` |
| New files | — |
| Assets | None |
| Dependencies | MP-31, MP-32, MP-34, MP-50 |
| Owner decisions | D11 |
| Acceptance criteria | MP design §9 bands met or the owner accepts the deviation; solo within ±5% |
| Automated tests | MP driver |
| Visual evidence | — |
| Device / human testing | — |
| Performance | — |
| Save compatibility | — |
| Security | — |
| Rollback / flag | `veyrmarch.ff.mpSync` |
| Definition of done | A.1 |

#### Stage 5 P2 tasks

| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| GP-building | GP | Build and return to a personal Hearthfen homestead in Single Player | Fenced snap grid with functional props, material costs and partial salvage across keyboard, touch and pad | — | — | Verify placement, salvage, chest storage and an additive per-character save; capture desktop and phone layouts and measure Low instancing |
| U-02 | UI | Living title screen | Parallax and embers ≤ 2 ms | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-03 | UI | Character cards with portraits | Portrait render | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-05 | UI | Loading screens with region art | Zone painting and a lore line (approved lore only) | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-09 | UI | Crafting recipe book | — | U-08 | — | Outcome demonstrated; budgets and saves unaffected |
| U-11 | UI | Painted map with discovery | Fog and pins | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| C-04 | UI | Dialogue camera | Over-shoulder | C-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-12 | UI | Dialogue with portraits | Choice layout | C-04 | — | Outcome demonstrated; budgets and saves unaffected |
| U-13 | UI | Shop comparison | — | U-08 | — | Outcome demonstrated; budgets and saves unaffected |
| U-14 | UI | Online worlds polish | Every error state in plain text | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-16 | UI | Death and respawn screen | — | U-01 | — | Outcome demonstrated; budgets and saves unaffected |
| C-05 | UI | Ceremonies | Rank-up and reward | C-01 | — | Outcome demonstrated; budgets and saves unaffected |
| U-17 | UI | Reward reveal | — | C-05 | — | Outcome demonstrated; budgets and saves unaffected |
| U-19 | UI | Haptics | `navigator.vibrate` on Android; iOS unsupported (documented) | U-15 | — | Outcome demonstrated; budgets and saves unaffected |
| C-02 | UI | Authored boss intros | All four with C-01 | C-01 | — | Outcome demonstrated; budgets and saves unaffected |
| C-03 | UI | Region reveals | First-entry shots | C-01 | — | Outcome demonstrated; budgets and saves unaffected |
| F-03 | RN | Fire light | Flicker light capped per tier | G-06 | — | Outcome demonstrated; budgets and saves unaffected |
| F-04 | RN | Ember spell effects | Trail, light, scorch | F-01 | — | Outcome demonstrated; budgets and saves unaffected |
| AU-04 | RN | Armour sounds | Leather, mail, plate | AU-01 | — | Outcome demonstrated; budgets and saves unaffected |
| AU-05 | RN | Region ambience | Layers | AU-01 | — | Outcome demonstrated; budgets and saves unaffected |
| CO-01 | SV | Personal cold open online | For each new online character | CP-10 | — | Outcome demonstrated; budgets and saves unaffected |
| CO-04 | SV | Choice consequences in shared worlds | — | CP-05 | — | Outcome demonstrated; budgets and saves unaffected |
| CO-05 | SV | Shared intros, personal skip | — | C-01 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-40 | SV | Server codex | Server-observed counters; one-time import | MP-12 | D1 | Outcome demonstrated; budgets and saves unaffected |
| MP-41 | SV | Hidden finds online | `vm_member_flag` | MP-40 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-42 | SV | Mining walls online | World state | MP-11 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-43 | SV | Hunts online | Party kills count | MP-12, EX-02 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-44 | SV | Boss rematches online | Server boss JSON | MP-13 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-45 | SV | Shared Oath token | Co-op token with a per-boss cap | MP-13 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-25 | SV | Mark visuals on partners | — | MP-40 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-35 | SV | Normal pack scaling | Support foes and roles | MP-30, EN-01 | D1 | Outcome demonstrated; budgets and saves unaffected |
| MP-36 | SV | Two-lever co-op doors | — | MP-30 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-37 | SV | The Long Night scaled by party | — | MP-30, E-06 | — | Outcome demonstrated; budgets and saves unaffected |
| MP-30S | SV | Stage C host study | Options, costs, one boss prototype | MP-31 | D10 | Outcome demonstrated; budgets and saves unaffected |

## Stage 6 — Full verification

### E2E-05

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-05 / QA / 6 |
| Priority | P0 |
| Player-visible outcome | The co-op campaign works start to finish |
| Existing problem | Gate evidence |
| Intended behaviour | Tests C and D: L3 nightly, L4 before release |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | E2E-01, MP-T2 |
| Owner decisions | D9 |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### E2E-06

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-06 / QA / 6 |
| Priority | P0 |
| Player-visible outcome | Mixed progression and failures recover |
| Existing problem | Gate evidence |
| Intended behaviour | Tests E and F |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | E2E-05 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### E2E-09

| Field | Content |
| --- | --- |
| ID / lane / stage | E2E-09 / QA / 6 |
| Priority | P1 |
| Player-visible outcome | Quality is reported each milestone |
| Existing problem | Gate evidence |
| Intended behaviour | Gameplay quality report (audit §11 criteria) |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | E2E-07 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### MP-T5

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T5 / QA / 6 |
| Priority | P0 |
| Player-visible outcome | Four friends can play for an hour without problems |
| Existing problem | Gate evidence |
| Intended behaviour | Soak (test spec §5): four contexts plus two real phones, ≥ 60 minutes |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | MP-01, MP-02, MP-03, MP-04, MP-05, MP-06, MP-11, MP-12, MP-14 |
| Owner decisions | D9 |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### MP-T6

| Field | Content |
| --- | --- |
| ID / lane / stage | MP-T6 / QA / 6 |
| Priority | P1 |
| Player-visible outcome | Bot balance runs |
| Existing problem | Gate evidence |
| Intended behaviour | 10 per boss per party size |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | MP-30, MP-31, MP-32, MP-33, MP-34, MP-50 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### Q-02

| Field | Content |
| --- | --- |
| ID / lane / stage | Q-02 / QA / 6 |
| Priority | P1 |
| Player-visible outcome | Every stage is checked on real devices |
| Existing problem | Gate evidence |
| Intended behaviour | Device matrix run before each stage exit |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | P0-09 |
| Owner decisions | D6 |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

### Q-04

| Field | Content |
| --- | --- |
| ID / lane / stage | Q-04 / QA / 6 |
| Priority | P1 |
| Player-visible outcome | Long sessions stay stable |
| Existing problem | Gate evidence |
| Intended behaviour | PF-03 and PF-07 runs |
| Implementation approach | Per the E2E / MP test specs; reports under `Docs/perf/` or `Docs/programme/`. |
| Files (verified) | `.github/workflows/ci.yml` |
| New files | — |
| Assets | None |
| Dependencies | PERF-03 |
| Owner decisions | — |
| Acceptance criteria | Report filed and linked from the stage report; human and automated evidence separate |
| Automated tests | Itself |
| Visual evidence | As the spec |
| Device / human testing | As the spec |
| Performance | Labelled per README §1 |
| Save compatibility | — |
| Security | — |
| Rollback / flag | — |
| Definition of done | Report accepted by the owner |

#### Stage 6 P2 tasks

| ID | Lane | Outcome | Behaviour | Dependencies | Decisions | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| E2E-08 | QA | Balance from real play (opt-in) | Opt-in anonymous telemetry | E2E-07 | D17 | Report filed |
| Q-05 | QA | Faster first load | Preload hints, chunk order, PGlite deferred | P0-13 | — | Report filed |
| Q-06 | QA | Crash-free sessions ≥ 99% | From error reporting over 14 days | P0-10 | D7 | Report filed |

# Part C — Game-complete gate (V5)

The game is complete only when **every** item holds. Each item needs a filed report.

- Automated evidence and human evidence are listed separately.
- Performance figures carry the evidence labels.
- A design, a proposal or a single run on one device does not count.

1. Stages 0–5 exits met (Part A.2); every flag default-on or removed with the owner's agreement.
2. Multiplayer release R2 gate met (MP design §13.5): SEC-01..18 pass on the test project; the MP-T5 soak (≥ 60 min, four players, test spec §5) was accepted. **Public matchmaking is not part of this gate**; it needs R3 and D10.
3. Campaign (automated): the E2E Test A bot completes title → Grave King → epilogue with no main-path level lock (PM-02); act-end levels inside the quest map §5.1 bands ± 1 (PM-01); RT-10 passes with every lore proposal flag off.
4. Combat and bosses: CT-01..CT-09 green (automated); every boss passes BT-*-01..06 and the gameplay design §13.6 per-phase checks at n = 1, 2, 3, 4 (automated); CB-08 and the boss human sessions filed (human).
5. Graphics (counts): every benchmark view inside its per-pass budget at Low, Medium and High and all four viewports (HEADLESS or DESKTOP); disposal run passes (PF-03).
6. Graphics (human): VR-01 and VR-04 approved by the owner; VR-03 readability.
7. Real devices: every reference device in the plan §4 has run PF-02, PF-04 and PF-06 (DEVICE); p95 ≤ 33.3 ms on Low and Medium phones and ≤ 16.7 ms on High desktop. **Cannot pass until D6 provides devices.**
8. Saves: E2E-04 (Test B) passes for every E2E-02 and v1 fixture; PM-06 shows no stored value reduced.
9. Co-op: E2E Tests C–F pass (automated) and a human four-player run is filed (human).
10. Controls and access: CL-01..CL-11 and AX-01..AX-05 pass at 390×844 and 844×390, keyboard/mouse, pad and touch.
11. Audio: AU-T1..AU-T5 pass (automated); AU-H filed (human).
12. Legal: the P0-04 register is complete with no "provenance: ask owner" entries left.
13. Human: full runs by at least three people filed (E2E spec §5); the latest quality report (E2E-09) shows every criterion in the audit §11 inside its band or accepted in writing by the owner.
14. No open P0 or P1 in `KNOWN_ISSUES.md`.

# Part D — Retired and deferred IDs

Retired IDs must not be implemented. Their work lives in the successor.

| Retired ID | Successor |
| --- | --- |
| K-01 | CB-01 |
| K-02 | CB-02 + CB-09..CB-11 + CB-13 |
| K-03 | CB-03 |
| K-04 | EN-01 (0.35 s tell rule) + AU-03 |
| K-05 | CB-04 |
| K-06 | CB-06 |
| K-07 | CB-15 |
| K-08 | EN-03 |
| K-09 | CB-12 |
| K-10 | CB-14 + CB-15 |
| GX-02 | CB-07 |
| P0-14 | P0-04 |
| G-12 | G-12a + G-12b |
| I-03 | EN-02 |
| I-04 | EN-01 |
| I-05 | EN-02 |
| I-06 | EX-02 |
| E-01 | EX-01 |
| E-02 | EX-02 |
| E-03 | EX-01 |
| EC-06 | R-01 |
| R-03 | EC-05 |
| EC-07 | — (withdrawn in V5: changes no gate; quest map §5.1) |
| MP-10 | MP-10a..MP-10f |

**Deferred (P3, not active; revisit after the game-complete gate):**

| ID | Idea |
| --- | --- |
| N-07 | Blink, look-at, jaw for player and named NPCs |
| E-07 | Hearthfen rebuilds as bosses fall |
| E-08 | Companion hound |
| R-06 | Cooking and timed draughts |
| EG-04 | The Unshriven mode; New Game Plus |
| MP-38 | Co-op optional boss: the Twin Wardens |
| Q-07 | Unity re-evaluation report (plan §9) |

**New IDs in V5** (checked against all earlier IDs):

- IN-01, CB-00, PERF-04, G-12a, G-12b, G-17, A-24, BS-06, GX-01b;
- the test IDs CL-07..CL-11, PM-06, PM-07, RT-10, PF-07 and AU-T1..AU-T5.

**IDs whose content changed in V5:**

- CP-08 now also sets the recommended levels;
- MP-06 is bounded persistence;
- G-13 now covers buildings and props, since foliage is already batched;
- EC-07 is withdrawn.
