# Xbox building + crafting lane: shared queue notes

Branch `claude/dreamy-rubin-87rm8a`. Button map: the #283 defaults, unchanged.

## What this lane adds (controller only; phone and computer are unchanged)
- Build mode: a piece that cannot be paid for says what is short and where to get it. The first-person
  aim hint names salvage-mode buttons correctly. LB / RB keep the chosen piece in sight.
- Crafting: Y raises the quantity and wraps to one. X crafts that many.
- Backpack: Y puts the chosen item in the first free hotbar slot, or takes it off.

## Files
Owned: `web/src/ui/PadBench.tsx`, `padBench.ts`, `padBench.test.ts`, `web/scripts/xbox-build.mjs`.
Touched: `ui/Homestead.tsx`, `ui/Crafting.tsx`, `App.tsx` (two imports, the `Homestead` props, one line
in the backpack's action bar). `busy-bohr` also edits `App.tsx`: expect a small merge there.
Not touched: `input/*`, `ui/PadLayer.tsx`, `ui/xbox.css`, `scripts/xbox.mjs`, `xbox/`.

## For the input and HUD lanes
- The panels use the existing `data-pad-y` hook in `padMenu.ts`. Keep it.
- The bottom hint row (`PadHints`) does not list Y; the panels say it beside the control instead.

- Seen while testing, not changed: a creature attacking keeps `hud.combat` on, and then `RT` attacks instead of
  holding to mine (`X` still strikes). In one 3840x2160 build-mode picture the health and stamina numbers were
  missing while hunger's showed; they show at 1280x720. Not investigated.

## Checked
`node scripts/xbox-build.mjs` with a simulated controller in Chromium: 23/23 at 1280x720 and at 3840x2160,
including a full hotbar, hold-RT wood gathering and hold-RT seam mining (mine creatures cleared first by a
test hook). It needs a test build: `VITE_MP_TEST=1 npm run build`. 1920x1080 was run before the new cases.
A second run, `--only cancel`, checks these, 9/9 at 1280x720: B leaves build mode with nothing placed or spent; Y turns the
piece a quarter; salvage gives half back, rounded down. There is no crafting queue: "Craft N" makes one at a
time, B closes the backpack and stops the ones not yet started (what was made is charged, the rest never is).
A craft takes about a frame here, so the test pressed B from inside the page (3 of 4 made); a thumb on a fast
machine will usually be too late. Rotate and salvage are read through `?bench=1`.
A third run, `--only invalid`: short of materials, an occupied snap point, a tree in the way and out of reach each
show a red ghost and their reason; `A` builds and spends nothing; `B` leaves cleanly. 15/15 at 1280x720. The reason
is 14 px at 720p (a line about 2.2% of screen height), from the Xbox type scale in `ui/xbox.css`; `A` on a refused
spot adds no sound or message of its own. Neither was changed.
Only a real Series X can show: the controller in the console's own WebView, 4K output scaling and TV safe
area, legibility from a sofa, trigger thresholds and feel, frame rate, and suspend/resume while holding RT.

## Emergency, 25 Dec: menu unusable on Series X 0.1.6.0
The shell loads the live site, so web fixes need no new package. On a software renderer (stand-in, not a console) the
title menu drew the whole village behind its opaque art: 0.86 fps, 70 s from Single Player to the character list.
`worldHidden` (`engine/menuCover.ts`) stops that draw in `title` mode: 19 fps and 4 s in the same run.
`node scripts/xbox-boot.mjs` checks it. Not confirmed on hardware. Still slow without a GPU: the character screens and
the world. Ask for the shell's report (hold both sticks in 1.5 s): first line GPU or SOFTWARE, fps, shell memory.

### Verdict on hotfix 48a4be77 against the performance candidate (fc6994b4, cd259a4d on determined-noether)
**Duplicate, and textually conflicting: do not cherry-pick it if that candidate merges.** cd259a4d also draws nothing
behind the title on Xbox (and fc6994b4 adds Low on first start, fewer pixels, slower drawing behind character screens).

| 48a4be77 web/ file | onto main | onto cd259a4d |
|---|---|---|
| `web/src/game/Game.ts` (import, one draw line) | clean | conflict on the draw line: keep theirs |
| `web/src/game/engine/menuCover.ts`, `menuCover.test.ts` | new, clean | not needed; the test expects my line in Game.ts |
| `web/scripts/xbox-boot.mjs` | new, clean | clean; take the later version (it seeds Xbox mode) |

Only if the candidate is dropped: apply all four (main has no overlap). The one behaviour theirs lacks is skipping the
covered title on desktop and phones, which no emergency needs.
**Correction:** the first `xbox-boot.mjs` used `?platform=xbox` only, which does not select Xbox mode, so its 3/3 was a
desktop run. Now seeded as the shell seeds it, same software renderer: title menu 8 s and world 51 s with cd259a4d,
109 s and 239 s with this branch; 4/4 both. Not console timings.

### Two frames a second (`xbox-build.mjs --only slow`, 10/10, simulated)
Held presses act once, LB+Y in one frame opens build, one B closes one layer, the highlight stays on a control.
A button pressed and released between two frames is not seen: the pad is read once a frame (`input/pad.ts`, and the
shell's bridge.js keeps only the latest state). Input lane and package, not fixed here.

### #289 (cd259a4d) checked with these harnesses, then on the live site after its merge (e6304b63)
Software renderer, Xbox mode, 1920x1080; not console timings. `xbox-boot.mjs` 4/4: title menu 9.0 s (live 11.3),
world 54 s (live 55). `xbox-build.mjs --only slow` 11/11 at a 501 ms frame.
**Quick taps:** seen about in proportion to tap length over frame length, certain only from one frame (500 ms here).
Two sweeps of 12 taps each, seen of 24: 50 ms 3, 100 ms 2, 200 ms 10, 300 ms 13, 400 ms 18, 500 ms 23, 600 ms 24.
Input lane's to fix. At 30 fps the same rule would give a threshold near 33 ms (not measured).
