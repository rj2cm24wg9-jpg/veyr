# Visual QC baselines — convention

A baseline is a named capture run that later runs are compared against.
Pictures are large and renderer-specific, so they never enter the repo.
What enters the repo is a small index; the pictures live beside it elsewhere.

## The two halves

1. **Index (repo):** `baselines/<name>.json` beside this file, made by
   `visual_qc.py baseline RUN --name <name> --gate-pct <gate>`. It records
   commit, branch, engine, preset, per-suite renderer and draw/triangle
   counts, and per-picture size, sha256, mean colour and black share.
2. **Pictures (outside repo):** the run folder itself — a CI artifact
   (`.github/workflows/visual-qc.yml`, 14 days) for short-lived baselines, or
   a Drive folder under the Veyrmarch asset library for ones kept longer
   (Drive-first, as with other finished work; upload only with the usual
   approvals, never claim Drive-complete from a local count).

Name: `<date>-<suites>-<preset>`, e.g. `2026-12-27-stage-balanced`.
Baselines are **never overwritten**: a new capture is a new name, so a
comparison always says exactly which two states it compared. The tool
refuses to overwrite an index without `--force`.

## Matching rules

Compare only like with like, or the diff measures the setup, not the game:

- same renderer (the manifest records what actually drew the pictures —
  OpenGL Compatibility fallback on this VM is not Forward+, and neither is
  Xbox; see README), same preset, same resolution, same suite list;
- `check-index INDEX RUN` hash-checks a run against an index when the
  baseline pictures are not to hand; `compare OLD NEW` is the pixel proof
  when they are.

## Gates (measured noise, 27 Dec 2026)

Identical code does not produce identical pictures in a living world.
Measured same-commit, same-renderer re-captures:

- `world`: 0.0–4.1% changed pixels per picture (NPC/boss motion, damage
  numbers, speed-overlay text, shadow drift). Mask the overlay
  (`--mask 940,0,340,320` at 1280x720) and gate at **5%**.
- `stage`: still poses 0.03–0.29% changed, the walk pose 2.3% (animation
  phase under slow rendering). Gate stills at **0.5%**; treat the walk
  picture as eyeball-only or gate it separately. First index:
  `baselines/2026-12-27-stage-balanced.json` (gate 0.5%).
- `hero` (in the living world, not on a stage): fronts/swings/player view
  0.32–0.67% changed, dodge 5.4% (animation phase). Gate at **1%** with the
  dodge picture eyeball-only. Index:
  `baselines/2026-12-27-hero-balanced.json` (gate 1%).

A gate failure is a prompt to read the heatmaps and file findings
(`visual_qc.py findings`), not proof of a regression; a pass with a
coherent changed region is still a change worth a finding.

## Updating a baseline

When a visual change is intended and verified (findings closed by a
re-capture compare): capture the new run, index it under a new name, keep
the old index, and say in the commit which findings the new baseline
absorbs. Deleting an old index is a deliberate act with a reason in the
commit, never tidying.

## Freeze-time proposal (for owning lanes, not implemented here)

The world suite's noise would mostly vanish if shot scenes could freeze
the world clock, NPC/boss animation and particles at a named instant and
hide the speed overlay — the stage scene already controls its own clock
("the clock is ours, so that a picture is the same on every machine").
Proposal to the lanes that own `tests/shots.gd` and friends: an optional
user arg (e.g. `--freeze <seconds>`) that, after settling, sets
`Engine.time_scale = 0`, pauses animation players, and turns `show_speed`
off before each picture. No game code changes; shot scenes only. Until
then the 5% world gate and heatmap reading are the honest method.
