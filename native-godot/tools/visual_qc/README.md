# Automated visual QC (Godot, Xbox first)

Repeatable pictures and recordings of the real game, compared run to run, so a
visual change is judged on evidence instead of memory. It extends the shot
scenes that already exist (`native-godot/tests/**/shots*`); it adds the runner,
the manifest, the comparison and the correction loop around them. No game code
is touched.

**Offline is not performance.** Captures run under xvfb with a software
renderer. They give pictures and draw-call/triangle **counts**. Their timings
mean nothing and are labelled `seconds_offline`. Frame rate is judged
separately, on a named console/GPU (first console: Xbox One, shader model
5.1). Never quote an offline time as performance.

**Check the renderer in the manifest.** On a machine without a Vulkan ICD
(this VM, 27 Dec 2026: no lavapipe ICD installed) Godot falls back to OpenGL 3
Compatibility on llvmpipe, not Forward+. Pictures are still real and
comparisons are valid run-to-run on the same renderer, but lighting/material
judgements must allow for the fallback, and baseline/candidate must use the
same renderer. The manifest records `renderer` per suite for exactly this.

## The loop

```sh
cd native-godot/tools/visual_qc

python3 visual_qc.py list                       # suites by category + known gaps

# 1. Capture a baseline (before the change) and a candidate (after it)
python3 visual_qc.py capture --out ~/vqc/baseline
python3 visual_qc.py capture --out ~/vqc/candidate --preset performance
python3 visual_qc.py capture --out ~/vqc/combat --category combat
python3 visual_qc.py capture --out ~/vqc/quick --suite world,fight

# 2. Compare: before / after / difference, with a gate
python3 visual_qc.py compare ~/vqc/baseline ~/vqc/candidate --fail-on-removed --fail-on-black
#    exit 1 if any picture changed over --max-changed-pct (default 2%) or resized
#    byte-identical pictures short-circuit; --stride 2 samples for a fast estimate

# 3. Inspect: open candidate/contact-sheet.html and candidate/compare/compare.html,
#    and look at the actual PNGs with a vision tool. Blind old-vs-new where the
#    change is meant to be an improvement (critic does not know which is new).

# 4. Assign corrections
python3 visual_qc.py findings ~/vqc/candidate/compare/compare.json --out findings.json
#    fill verdict/category/severity/what_is_wrong/correction/owner_lane per finding;
#    the record carries provenance (runs, gate, mask, timestamps). Reviewed
#    records worth keeping live in findings/ — see 2026-12-27-world.json:
#    8 closed as living-world noise, 2 open observations for owning lanes
#    (tunnel darkness, Cookie telegraph saturation; both fallback-renderer
#    caveated, verify on Forward+/Xbox before changing anything).

python3 visual_qc.py counts ~/vqc/balanced ~/vqc/performance
#    draw/triangle counts side by side (counts only, never performance).
#    Measured 27 Dec 2026, world suite: performance preset draws ~30% less
#    than balanced (Hearthfen 310 vs 440 draws, 164k vs 232k triangles);
#    quality draws more (Hearthfen 534 draws/234k, Cookie view 473/255k).

# 5. Verify: recapture the same suites, compare against the same baseline;
#    a finding closes only when its picture shows the correction.
```

**Measured noise floor (27 Dec 2026, world suite, same commit, same OpenGL
fallback renderer, two captures):** all 10 pictures differed; changed-pixel
share ran 0.0–4.1% (mean delta 0.05–4.1). The world is alive between captures
— NPC/boss animation and position, damage numbers, the speed overlay's own
text, shadow/time drift under slow software rendering — so a 2% gate fails on
identical code. Mask the speed overlay (`--mask 940,0,340,320` at 1280x720)
and treat ~5% as the world suite's noise gate until shot scenes freeze time
and animation; tighter gates suit still scenes (hero/stage). Measured the
same day, the stage suite's still poses re-capture at 0.03–0.29% changed
(walk pose 2.3%, animation phase), so 0.5% is its honest gate. Always read
the heatmaps: noise is scattered edges and overlay text, a real regression
is a coherent region. Baseline naming, matching rules and gates:
`BASELINES.md`; `baseline` writes a committable index, `check-index`
hash-checks a run against one.

Each run folder holds one subfolder per suite, a `<suite>.log`, `manifest.json`
(commit, branch, engine, preset, per-picture size/sha256/mean colour/black %,
per-view draw/triangle counts) and `contact-sheet.html`. Near-black pictures
(>98% black) are flagged in the manifest, the contact sheet and the compare —
a black frame is a failed capture or a broken view, never a pass.

## In CI (manual only)

`.github/workflows/visual-qc.yml` is `workflow_dispatch` only — software
rendering is slow, so it never runs on push and never gates a merge. Run it
from the Actions tab on the branch whose pictures you want (suites + preset
inputs), download the `visual-qc-<sha>` artifact (pictures, manifest, contact
sheet, logs; 14 days), and `compare` two downloaded runs locally. The job
summary names the renderer that actually drew the pictures.

## Recording motion

```sh
python3 visual_qc.py record --out ~/vqc/fight-rec \
  --scene res://tests/fight/shots/fight_shots.tscn --frames 900 --fps 30 --sample-every 30
python3 visual_qc.py record --out ~/vqc/build-rec \
  --scene res://tests/build/shots/build_shots.tscn --frames 600 --fps 30 --sample-every 30
# proven 27 Dec 2026: scripted building sequence, 142 frames written before
# the scene quit itself, 6 sampled frames, pieces floor/wall/roof in the log
python3 visual_qc.py record --target cookie-fight --out ~/vqc-runs/record-cookie-fight
python3 visual_qc.py record --target mining-caves --out ~/vqc-runs/record-mining-caves
# catalogue targets (cookie-fight, bram-fight, mining-caves, building) carry
# scene/args/frames; proven 27 Dec: Cookie fight 93 frames (final frame the
# strike landing, eyeballed), caves 900 frames. Shot scenes disable 3D while
# waiting, so some movie frames are grey void: the manifest reports
# uniform_sampled_pct (lum_std in image stats) so nobody mistakes them for
# gameplay. The mining first-loop recording stays blocked by the
# loop_shots.gd:19 script error until its owning lane fixes it.
python3 visual_qc.py validate-recordings baselines/recordings-2026-12-27.json \
  --runs ~/vqc-runs
# checks index vs run folders (exit, errors, frame files, sampled presence);
# uniform/waiting shares and blocked recordings print as FLAGs, never hidden
```

Uses Godot's movie writer (`--write-movie`, fixed fps) to write a PNG frame
sequence under `frames/`, samples every Nth frame into `sampled/` for vision
inspection, and manifests the lot. Frame sequences compare with the same
`compare` command, so animation/motion changes (gait, telegraphs, sliding,
stiff placeholders) get before/after evidence. A recording is offline: it proves
what motion looks like, never how fast the console runs it.

## Suites

`catalog.json` is the catalogue: environment (`world`, `caves`,
`cookie-to-bram`), combat (`fight`, `bram`), mining (`first-loop`), building
(`building`), NPC/story (`story`, `stage`), equipment (`gatherables`, `hero`),
UI/co-op (`rescue`).
`hero` runs `hero_loadouts.json` by default (starter and bronze loadouts,
front/swing/dodge/player view) and `stage` runs `stage_loadouts.json` (the five
people, bronze/steel suits, walk/swing/guard, day/dusk/night); override either
with `--shots-json`. Note: hero_shots' `act: "swing"` presses a non-existent
InputMap action `attack` (proven 27 Dec 2026, capture fails on it); the
loadouts use `do: ["attack"]` through Pad instead. `building` is a new shot
scene (`tests/build/shots/`, new files only) mirroring lane 3's building logic
test with controller inputs; the building system itself remains lane 3's.
Known gaps are listed in the catalogue and printed by `list`.

Adding a suite: write the shot scene under `native-godot/tests/` following the
existing ones (saving off, isolated Settings file, folder as first user arg,
print draw/triangle counts), then add one catalogue entry. The catalogue test
fails if an entry points at a missing scene.

## Rules this tool enforces

- Same suites, same preset, same resolution for baseline and candidate, or the
  comparison is meaningless (`resized` fails the gate).
- A visual change needs a picture actually looked at (CLAUDE.md visual loop,
  max two rounds) — the contact sheet and compare report are that picture.
- Blender/Drive/Motion still apply to the correction itself: real
  licence-checked assets, Blender for 3D/rigging/animation, smooth grounded
  motion. This tool only proves the result.
- Notion plans first: check the Game Brain/command centre page for the area
  before assigning a correction, and name it in the finding.

## Tests

```sh
python3 -m unittest test_visual_qc -v   # synthetic PNGs, stdlib only
```

The real capture path is proven by running `capture` on a suite, not by the
unit tests.
