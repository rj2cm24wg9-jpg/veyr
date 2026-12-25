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
