# CI harness: gates, timings, classification

Measured 27 December 2026 against main `574cda70` (last 60 runs per workflow).
The Godot game for Xbox One (shader model 5.1) is the priority; the web game is
the preserved reference. Standard runners are free for this public repository,
so the cost of CI here is queue and wall time, not minutes.

| Workflow | Jobs | Median wall | Last 60 runs |
| --- | --- | --- | --- |
| `godot.yml` | game, same-game | 5.7 min | 34 success, 19 cancelled, 7 failure |
| `xbox-native.yml` | host, engine, game, package, 9 console, 3 starts | 9.1 min (p90 22) | 40 success, 15 cancelled, 5 failure |
| `ci.yml` (web reference) | 41 incl. 31 black-frame legs | 85.7 min | 0 success, 55 cancelled, 5 failure |
| `legacy-unity.yml` | sim | 0.7 min | 31 success, 2 cancelled |

The web workflow almost never completes: a newer push cancels it long before
the black-frame tail finishes. That is by design (stale runs are worthless),
but it means the run-level conclusion says nothing about the merge gates.

## The core gates

One check, `core gates (web core and sim, benchmark, MP-T0, endings)`, carries
the merge rule. It passes only when web core (asset/decision checks, campaign
simulator, unit tests, build, bundle check), benchmark, MP-T0 and endings all
pass — or, on a docs-only pull request where the last three are skipped by
design, when web core passes. A cancelled or failed gate fails the check:
unclassified is not green. Every other job still runs exactly as before;
the aggregator removes no coverage.

## Classifying a failure

Classify from the job's API conclusion and its readable log, never from
`gh pr checks`, which labels cancelled jobs "fail". On PR #296 that turned
36 cancellations into apparent failures; the one real failure was MP-T0.
A failure is mergeable past only when proven pre-existing on main with the
same failure lines; anything else blocks until a lane owns the fix or a
rerun with new evidence clears it.

## Performance numbers: real-time vs offline

Benchmark and black-frame jobs run on a software renderer (SwiftShader).
Their counts (draw calls, triangles, frames judged) are comparable run to
run; their wall times are not frame rates and say nothing about Xbox One
performance. Console performance is proven only by the `xbox-native`
console/starts jobs and, finally, by the package running on the console.

Gate timings over the last 25 web runs: web core median 5.5 min, benchmark
2.5 min, endings 5.9 min (after web core), MP-T0 10.9 min. MP-T0 is both
the slowest gate and the flakiest — 8 failures in 20 completed runs — so a
core-gates signal lands in roughly 11–13 minutes, against an 86-minute
median for the whole workflow.
