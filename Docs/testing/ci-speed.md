# CI speed: the two-hour browser job

Charlie, 21 Dec 2026: fix the two-hour browser CI without weakening tests,
preserving the full regression before production. Branch
`muse/prep-c-ci-speed`, branch-only under the PR cap.

## Before (measured, `gh api` step timings)

Run 50812981262, browser job **108 min**; PR #176 run **121 min**:

| Step | 50812981262 | #176 |
| --- | ---: | ---: |
| setup + unit tests + build | 2.0 | — |
| smoke | 13.2 | 16.4 |
| endings | 4.1 | 4.5 |
| character sheet UI | 0.1 | 0.2 |
| music | 5.3 | 6.5 |
| music in a fight | 4.0 | 4.4 |
| region loading | 1.1 | 1.2 |
| location notice + map | 18.2 FAIL | 25.2 timeout (cap) |
| HUD layout | SKIPPED | SKIPPED |
| death screen | SKIPPED | SKIPPED |
| black-frame | 60.2 timeout (cap) | 60.2 timeout (cap) |

## Root cause

**Black-frame could never finish.** It ran 3 profiles × 6 passes
(Low/Medium/High ×2) sequentially in one 60-min step. Measured
desktop-dpr1 passes: low 9m16, medium 17m15, high 23m44, low pass 2 8m28 —
profile 1 alone projects ~99 min, and the step timed out at 4/18 passes
with **0 black frames**. Each pass waited ~30 rendered frames
(`settle(10)` + `view()` `settle(10)` + 10 samples) at SwiftShader
~30–50 s/frame on Medium/High. The test was not failing; it was
arithmetically impossible inside its cap.

**Location notice + map** ran two scripts × 3 profiles sequentially in one
25-min step, and its failure **skipped HUD layout and death screen** —
coverage was being lost, not just time.

**Repeated work:** one sequential job for everything; bench re-downloaded
Chromium uncached every run; a `.claude/`-only PR (#177) burned the full
~2 h browser job for config files.

## Fix (no assertion, sample count or profile removed)

- **Parallel jobs, shared build.** `web-core` (checks, unit tests, build,
  bundle check) uploads `web/dist` once; browser jobs download it and run
  in parallel: smoke group, music group, location notice (matrix ×3
  profiles), map (matrix ×3), HUD layout + death, black-frame (matrix
  3 profiles × 3 tiers, 2 passes each = the same 18 passes). Setup is one
  composite action (`.github/actions/browser-setup`) with cached Playwright.
- **Fewer frames waited, same frames judged.** Black-frame still samples
  10 frames per pass and fails on any black/transparent one; it now waits
  `settle(2)` instead of `settle(10)` twice per pass (~14 frames waited per
  pass instead of ~30). Zone-notice `settle(10)` → `settle(3)`. Diagnostic
  screenshot timeouts 180 s/60 s → 30 s (zone-notice's was already
  best-effort; map's screenshot is asserted non-empty, so a >30 s screenshot
  now fails that profile instead of eating the step — watch first runs).
- **Targeted vs full.** A PR touching only `.claude/`, `Docs/` or markdown
  runs `web-core` only. Every other PR, every main push and every manual
  dispatch runs the full regression — full suite before production stands.
  `.github/workflows/**` counts as code, so CI changes test themselves fully.
- **Caching:** bench now caches Playwright like the other jobs; npm cache
  was already on.
- Scripts gained `--passes` (black-frame) and `--only` (zone-notice, map)
  filters for the matrix; bare local runs still default to full coverage.

One behaviour change to know: browser jobs now need `web-core`, so a unit
test/build failure blocks them (fail-fast) where black-frame previously ran
despite earlier failures. If the build itself fails there is no dist to
test; if only unit tests fail, the run is already red.

## Projected after (projection until measured)

Wall-clock = web-core (~3 min) + longest parallel leg. Legs from the
before timings: smoke group ~19 min, music ~12, notice/map one profile
~4–7 each, layout ~10, black-frame high tier 2 passes at ~14 frames waited
per pass ≈ 27–31 min (desktop-dpr1; dpr2 legs unmeasured, job cap 45).
**Projected total ~30–35 min vs 108–121**, and every leg can actually
finish — including HUD layout/death, previously skipped.

## Measure it (no PR needed)

```sh
gh workflow run ci.yml --ref muse/prep-c-ci-speed
gh run watch   # then compare job timings: gh api repos/<owner>/<repo>/actions/runs/<id>/jobs
```

`workflow_dispatch` always runs the full suite. Record the measured
wall-clock and the black-frame dpr2 leg here after the first dispatch.

## Verify at merge

- Branch protection: verified 21 Dec 2026 evening GMT via `gh api` —
  `branches/main/protection` returns 404 "Branch not protected",
  `rulesets` is `[]` and `rules/branches/main` is `[]`. There is no
  required-check gate to update; the merge gate is process, not GitHub.
  If protection is ever added, the old "browser reference client" name
  is gone; require the new names instead and make skipped jobs on
  docs/config-only PRs count as passing, or the gate waits forever.
  New check names: `changed paths`, `web core (checks, unit tests,
  build)`, `sim, server, client core, Unity compile checks`,
  `benchmark method validation and Low cold views 1-6 (HEADLESS
  counts)`, `multiplayer, four clients on the local realm (MP-T0)`,
  `browser: smoke`, `browser: endings and character sheet`,
  `browser: music`, `browser: music in a fight and region loading`,
  `browser: location notice (<profile>)` ×3, `browser: map
  (<profile>)` ×3, `browser: HUD layout and death screen`,
  `browser: black-frame (<profile>, <tier> pass <n> samples <range>)`
  ×24.
- First full run: confirm map screenshots complete inside 30 s on the
  runner, and black-frame dpr2/high finishes inside its 45-min job cap.

## Measured after, run 50853164851 (21 Dec, dispatch, 0f263f33)

Wall-clock **45.6 min** (17:03:10→17:48:47Z) vs 108–121 min browser job
before. Location notice passed all 3 profiles (previously 25-min timeout /
FAIL); smoke 39.1, music 22.4, map desktop 19.0/phone 3.9, layout 9.8.
Failures, classified from log lines:

- **Known game bugs, now visible instead of skipped/timed out:** HUD layout
  overlaps at 844x390 (`.vm-vitals×.vm-top`, `.vm-vitals×.vm-hotbar`),
  568x320 (`.vm-topright×.vm-home-entry` 46×44 in every state) and 480x280
  tappability; map phone-wide 844x390 prompt-over-minimap (same family as
  main 6ad524ee/d42aa371). Game-code fixes, not CI.
- **Black-frame harness:** desktop-dpr2/phone medium+high failed in ~4 min
  with `Graphics <tier> button did not activate` — the 30 s UI wait is too
  short for the first low→medium/high switch under SwiftShader; no frame
  was sampled. Raised to 180 s (same assertion).
- **Black-frame duration:** one high pass = 31.2 min desktop-dpr1,
  >38.7 min desktop-dpr2 (40-min step cap hit); medium pass 17.5 min
  desktop-dpr1. Two passes per job cannot fit. Matrix is now
  profile × tier × pass (18 jobs, 55-min step cap), settle 2→1 frame,
  per-sample timing logged. Longest leg is now a single high pass;
  re-measure on the next dispatch.

Slice 3 (same measured run): smoke step alone 32.8 min, endings 5.5 min
sequential after it; music 9.7 + music-fight 9.4 + zone-loading 2.7 min
sequential; death-screen step skipped outright when HUD layout failed.
Endings+character-sheet and music-fight+zone-loading are now their own
parallel jobs, and the trailing script in each pair runs `if: always()`
so a failure no longer silently drops the next script's coverage. Same
scripts, same assertions, same per-script timeouts. Projection: critical
path drops ~5.5 min (smoke leg) until the next dispatch measures it.

Slice 4: smoke's swing loop waited a full `settle(20)` frames after every
attack press before checking the wolf's HP — under SwiftShader that is
seconds per frame paid even when the hit lands early. It now polls HP
every 2 frames inside the same 20-frame-per-swing budget (same 12
attempts, same assertion), exiting the wait as soon as the hit registers.
Projection only until a dispatch measures the smoke leg.

Slice 5 (dispatch 50862567971, slice-2 matrix): black-frame legs measured
desktop-dpr2 medium 47/53 min, high pass 1 hit the 55-min cap at 4/10
samples with 0 black/0 transparent (per-sample 289/763/655/739 s — one
high-dpr2 frame is ~11 min under SwiftShader at 2560x1440, so a whole
10-sample pass projects ~110 min and fits no sane cap), high pass 2 also
failed at the cap, phone-landscape high both >52 min; phone medium
20/25 min and every low/dpr1 leg passed whole. The tier-switch 180 s wait
worked (passes started and sampled). Fix: `--sample-range a-b` in
black-frame.mjs judges only samples a..b of a pass (spawn view for 1-5,
over view for 6-10, exactly as a full pass), and the three slow
profile/tier combos (desktop-dpr2 medium+high, phone high, both passes)
run as parallel half jobs (6 jobs → 12, 75-min step cap). Same 18 passes,
same 10 judged frames each, same assertions; reducing samples or DPR
would weaken the test and was not done. Projection: longest leg is now a
half pass (~45-60 min) until a dispatch measures it.

Slice 7 (dispatch 50875304850 interim, slice-5 matrix): smoke passed in
25.2 min (swing now 15 s after slice 4; save-file imports 11.5 min of it),
notice phone/phone-wide and map desktop/phone passed, black-frame halves
passed at 18-42 min. Remaining failures all known families (notice desktop
repeat-on-re-entry, map phone-wide prompt-over-minimap, HUD layout
overlaps). New bottleneck is runner queueing: 35 browser jobs released
together, ~20 run concurrently, 15 queued — a phone high half started
26 min in purely by queue order, so wall-clock is queue + longest late
leg, not longest leg. Fix, no assertion changed: black-frame job defined
before the other browser jobs with its matrix slowest-first (longest legs
claim slots first; GitHub does not document scheduling order, so this is a
hypothesis the next dispatch measures), and smoke's import + Royal Kennels
block split into `smoke-import.mjs` as its own parallel job (assertions
verbatim; projected smoke leg ~13.5 min, import leg ~13 min). Projection
until a dispatch on this slice measures it.

Slice 5 measured final (dispatch 50875304850, 053e1439): wall-clock
**68.0 min** (18:59:39→20:07:38Z) vs 108–121 min before — worse than the
45.6 min first dispatch because that run's black-frame legs failed fast
(~4 min tier-switch) instead of sampling. All 24 black-frame legs passed,
0 black everywhere, including desktop-dpr2 high spawn halves (job
47.8/51.7 min; over halves 41.7/24.0 min) — the sample-range split works,
no leg hit its cap. Smoke 25.6 min job. Only failures: notice desktop
repeat-on-re-entry, map phone-wide prompt-over-minimap, HUD layout
overlaps — all known families, no new family. Critical path was queue
delay (spawn half pass 1 started 20 min in) + 47.8 min leg. Slice 7
measurement dispatched as run 50890898427 on 908226f5.

Slice 8 (dispatch 50890898427 interim, slice-7 matrix): slowest-first
ordering is not scheduling order — desktop-dpr2 high spawn halves claimed
slots at release, but desktop-dpr1 high whole passes (38.8/44.8 min
measured) and phone medium only started 16-17 min in, projecting dpr1 high
as the critical path past the dpr2 halves. Smoke split measured: smoke job
11.2 min, import job 11.6 min in parallel (was 25.6 min combined). Fix, no
assertion changed: desktop-dpr1 high passes split into sample-range halves
(same 10 judged frames), and location-notice + map share one job per
profile (6 jobs → 3; measured 3.2-5.7 + 2.6-6.7 min, per-script 25-min
caps unchanged, map `if: always()`) to free runner slots for queued
black-frame legs. Projection until a dispatch on this slice measures it;
not dispatched while 50890898427 is still measuring slice 7, to avoid the
two runs competing for runners. Main ebad97aa old-CI run 50868079490
finished for comparison: browser 122 min, notice desktop
repeat-on-re-entry FAIL, HUD/death skipped, black-frame 60-min timeout
after low+medium pass 1 (0 black) — the families this branch removes.

Slice 7 final (dispatch 50890898427): cancelled 21:25Z with only the two
slowest legs left (desktop-dpr2 high pass 2 spawn half, desktop-dpr1 high
pass 2 whole — the leg slice 8 splits); 36 success, 3 failures all known
families (notice phone cold-open, map phone-wide prompt-over-minimap, HUD
layout overlaps). No clean wall-clock; slice 8 dispatch 50902645107
(3f990d63) started 21:24Z instead. Interim slice 8: smoke 13.3 min and
import 11.3 min in parallel, notice+map desktop pass 12.9, phone notice
cold-open FAIL with map still run and passed (`if: always()` preserved
coverage), phone-wide prompt-over-minimap, HUD layout — known families
only. Queue still binds: 40 jobs, 21 started by 21:27Z, last leg
(desktop-dpr1 high pass 2 spawn half) only started 21:49Z; per-job setup
is only ~0.5 min, so slot count, not setup, is the cost.

Slice 9: free slots by merging short jobs, no assertion changed. Low
black-frame passes measured 7.4-16.4 min whole, so both low passes per
profile share one job/invocation (`--passes low:1,low:2`, same 2 passes x
10 judged frames, one browser load; projected ~20-25 min sequential).
Endings (4.8 min) + music (7.1 min) share one job (~12 min sequential,
trailing steps `if: always()`, per-script caps unchanged). 40 jobs -> 36;
matrix coverage verified programmatically: exactly 18 passes x 10 samples,
each judged once. Projection until a dispatch measures queue delay and
wall-clock; not dispatched while 50902645107 is measuring slice 8.

Slice 10 (dispatch 50902645107 interim, slice-8 matrix): 35 success /
3 known-family failures (notice phone cold-open, map phone-wide
prompt-over-minimap, HUD layout) with only the desktop-dpr2 high spawn
halves left, still running past 48/55 min job time; over halves finished
42.6/43.8 min, per-sample 389-551s, setup to pass start only ~3 min — the
leg is sample-bound, not setup-bound. Desktop-dpr2 high passes now run as
quarter ranges (1-3/4-5/6-8/9-10, same 10 judged frames, 55-min cap),
projected ~20-30 min per leg, leaving phone high spawn (35.0 min) and
desktop-dpr1 medium whole (33.7 min) as the next-longest legs. The +4 jobs
are offset by slice 9's -4 (36 -> 40, back to the slice-8 job count), so
queue pressure should not grow. Matrix coverage re-verified
programmatically: exactly 18 passes x 10 samples, each judged once; every
browser script still invoked once. Projection until a dispatch measures
slices 9+10; not dispatched while 50902645107 is still running (same-ref
concurrency would cancel it, and runner competition would contaminate
both measurements).

Slice 8 final (dispatch 50902645107, 3f990d63): completed 22:30Z,
wall-clock 65.3 min (21:24:43→22:30:00Z) vs 68.0 min slice 5 and
108-121 min before. 37/40 jobs success; only failures known families
(notice phone cold-open Hearthfen, map phone-wide prompt-over-minimap,
HUD layout overlaps). Critical leg desktop-dpr2 high pass 1 samples 1-5
62.3 min job (started at release 21:27Z; pass 2 spawn half 50.7, over
halves 43.8/42.6, all pass, 0 black) — the leg slice 10 quarters.
Next-longest phone high spawn 35.0, desktop-dpr1 medium whole 33.7.
Slices 9+10 measurement dispatched as run 50919072786 on dfd29444 at
22:53Z; projection until it completes.

Slices 9+10 final (dispatch 50919072786, dfd29444): completed 23:47Z,
wall-clock 54.2 min (22:53:06→23:47:16Z) vs slice 8 65.3, slice 5 68.0,
108-121 min before. 37/40 jobs success; only failures known families
(notice desktop repeat-on-re-entry, map phone-wide prompt-over-minimap,
HUD layout overlaps). Quartered desktop-dpr2 high legs 9.4-38.2 min job
(was 62.3 spawn half); all black-frame legs pass, 0 black. Critical path
is now runner queueing + medium/low whole legs: longest job desktop-dpr2
medium pass 1 samples 1-5 40.2 min (started 23:04Z), last to finish
desktop-dpr2 low pass 1+2 30.5 min after a 21-min queue delay; medium
whole legs 26.5-32.1 min queued 12-23 min. Slice 11 frees two more
runner slots at release without dropping coverage: music-fight +
zone-loading join the endings job (14.4 + 7.0 min measured), notice+map
phone and phone-wide share one job (5.9 + 6.2 min; desktop 13.9 stays
alone); 40 -> 38 jobs, same scripts/assertions/caps, if: always() /
exit-code-collecting loops so no failure drops later coverage.
Projection until a dispatch measures slice 11 (branch push triggers no
CI; dispatch only when no other measurement is running on this ref).

Slice 11 interim (dispatch 50929712194, c18ce629, ~30 min in): 16 success,
2 failures known families only (map phone-wide prompt-over-minimap; HUD
layout overlaps, death-screen still ran via if: always() and passed), 18
black legs running, 2 queued. Smoke 8.2 + import 11.6 min parallel,
notice+map desktop 12.0 pass, phone+phone-wide 9.0 (map FAIL known),
layout 18.4. Medium whole legs still the tail risk (dpr1 medium p1 21.8,
phone medium p2 26.2 min job); endings+music merged job running past
27 min (endings step alone 16.4 this run — variance, watch final).
Slice 12 rebalances the tail: desktop-dpr1 + phone medium whole passes
split into sample-range halves (same 10 judged frames per pass, projected
~13-18 min/leg), +4 jobs offset by re-merging now-short jobs — smoke
import back into smoke (if: always(), ~20 min sequential) and HUD
layout + death screen into the notice+map desktop leg (if: always(),
~30 min sequential) — net 38 -> 40 job instances. Matrix re-verified
programmatically: exactly 18 passes x 10 samples, each judged once;
every browser script still invoked once; YAML parses. Projection until a
dispatch measures it; not dispatched while 50929712194 is measuring
slice 11 (same-ref concurrency would cancel it).

Slice 11 near-final (dispatch 50929712194, c18ce629, checked 00:52Z):
34 success / 3 failure / 1 running (desktop-dpr2 medium pass 1 samples
1-5, started 00:20:55Z after a ~24-min queue; sibling half took 35.9
min, so wall-clock projects ~63 min, worse than slices 9+10's 54.2 —
variance + queue, not a new failure family). Failures classified from
log lines, all known families: map phone-wide prompt-over-minimap, HUD
layout overlaps, and music piece-restart counts (chronicle x3/x4,
forgotten-kingdom restarts; same music family as #175/#178). Root
cause of the long leg: slices 9+11 merged endings+sheet+music+fight+
zone on median step times, but this run endings took 16.4 min and
music 17.4 min, making one 43.0-min job — longest completed leg.
Total completed runner-minutes 685.7 over ~20 concurrent slots is a
~34-min floor; tail imbalance is the loss. Slice 13 splits that job
into endings+sheet (~16.6 min this run) and music+fight+zone (~26.1
min) in parallel, +1 job (40 -> 41), same scripts/assertions/caps,
if: always() preserved. Merge decisions from here use worst observed
step times. Not dispatched while 50929712194 is still running
(same-ref concurrency would cancel it); slices 12+13 measure together
in the next dispatch. Branch push alone triggers no CI.

Slice 11 final (dispatch 50929712194, c18ce629): completed 00:56:12Z,
wall-clock 61.9 min (23:54:18→00:56:12Z) vs slices 9+10 54.2, slice 8
65.3, before 108-121. 35/38 success; failures known families only
(map phone-wide prompt-over-minimap, HUD layout overlaps, music
piece-restart). Longest legs: endings+music merged 43.0 min (slice 13
splits it), black-frame dpr2 medium halves 35.9/35.3 min (second half
queued ~24 min — queue + tail imbalance, not assertion failure; all
black legs pass, 0 black). Slices 12+13 measurement dispatched run
50944039961 on 08c0ce4d at 01:22:53Z 22 Dec. Projection until it
completes; branch push alone triggers no CI.

Slices 12+13 interim (dispatch 50944039961, 08c0ce4d, checked ~01:52Z
22 Dec): 21 success / 1 failure / 18 black legs running or queued.
Failure classified from log lines, known family: map phone-wide
844x390 prompt-over-minimap (notice steps passed). Slice 13 split
works so far: endings+sheet 7.4 min, music+fight+zone 20.0 min
parallel (was one 43.0-min job). Slice 12 smoke+import re-merge
16.8 min. Desktop notice+map+layout+death: notice+map 11.8 min,
layout 11.5 min (known HUD overlap FAIL), death still running —
watch final vs the ~30-min projection. Queue still binds: late black
legs started up to ~27 min after release. No new slice until this
dispatch's final wall-clock lands (merge/split decisions on measured
worst cases, not interim medians).

Queue classification 22 Dec ~01:52Z: #179 run 50925793861 completed
failure, known families only — music-fight entry timeout (632s of
240s, load family) + black-frame 60-min timeout after dpr1 low+medium
pass 1, 0 black; core/benchmark/MP success. Main 8d56e2ce run
50922183140 attempt 1 browser failure known families only — notice
desktop repeat-on-re-entry + black-frame 60-min timeout after dpr1
low+medium, 0 black; attempt 2 re-running MP-T0 (MPT-06 regression
classification still owed by owner). No new failure family from #179
or main; both are exactly what this branch's parallelisation + changes
gate address. Live bundle index-oUnkR1pj.js unchanged.

Slices 12+13 FINAL (dispatch 50944039961, 08c0ce4d): wall-clock
54.8 min (01:22:53→02:17:39Z 22 Dec) vs slices 9+10 54.2, slice 11
61.9, before 108–121. 39/41 success; both failures classified from
log lines, known game-bug families only: map 844x390 prompt-over-
minimap; HUD layout overlaps (844x390 vitals×top/hotbar, 568x320
topright×home-entry 46×44, 480x280 tappability). All 18 black-frame
passes (180 samples) pass, 0 black. Slice 13 split confirmed
(endings+sheet 7.4, music+fight+zone 20.0 vs 43.0 merged); slice 12
smoke+import 16.8, desktop notice+map+layout+death 38.9 job.
Critical path = queue + variance tail (dpr2 low merged leg finished
last, 36.9-min job after ~18-min queue). ~55 min is the measured
plateau at ~20 runner slots; further splitting trades leg length
for queue delay. Branch merged with main a43db769 (#179) 22 Dec;
ready for PR when main chat assigns a slot (only #88 open).
Main 8d56e2ce MP-T0 attempt 2 PASSED — MPT-06 was timing/flake,
not a regression. #179 merged 01:59Z, live index-Ci3oAtpK.js.
