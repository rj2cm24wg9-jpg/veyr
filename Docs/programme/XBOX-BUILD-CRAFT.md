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

## Checked
`node scripts/xbox-build.mjs` with a simulated controller at 1920x1080 in Chromium. Not tried on a real
Xbox, at 720p or 4K, or with a full hotbar (unit test only). No frame-rate measurement.
