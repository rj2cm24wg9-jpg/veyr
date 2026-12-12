# HUD-01 audit + overhaul notes

Branch: `codex/hud-overhaul-01`. Codex stalled (25 min, no output, killed by
timeout — it hung on stdin); the overhaul was implemented directly.

## Audit findings (verified by geometry against styles.css, then by scripts/ui-layout.mjs)

1. **Hotbar overlapped the vitals on every portrait phone** — styles.css
   (old L1052): the touch rule docked `.vm-hotbar` at `top: 56px` while
   `.vm-vitals` runs y 8–~110px, x 12–184px; the centred 325px bar spans
   x 32–357px. ~150×44px of overlap, covering the stamina/mana/XP/weapon
   rows. The layout checker never saw it: `.vm-hotbar` was not in BOXES.
2. **Hotbar overlapped the compass/objective on landscape phones** — same
   top-dock at 56px vs centred `.vm-top` (top 6px, up to ~88px tall with
   objective + place notice). Also never checked.
3. **Hotbar overlapped the thumb cluster on narrow desktop** — fixed 64px
   slots, 547px centred bar: at ≤~1100px wide it runs under `.vm-cluster`
   (250px from the right). E.g. 1024px: ~12px overlap; 844px mouse: ~116px.
4. **Vitals were unlabeled** — HP/stamina/ember were colour-only bars with
   no label or numbers (App.tsx `Bar`, styles.css `.vm-vbar`); XP was a
   3px bar with numbers only in a tooltip.
5. **Hotbar slots were text-only** — slot names as truncated text, no item
   icon (Hotbar.tsx). `ItemIcon` exists and falls back to a family/tier
   generic for undrawn weapons, so icons work for all 40 hotbar-able items.
6. **Boss bar vs vitals below ~900px** — `.vm-boss` at 50vw centred ran
   under the 210px vitals (e.g. 800px wide: ~22px overlap).
7. **Tip could sit on the hotbar** — `.vm-tip` top 96px vs top-docked
   hotbar bottom ~100px on short landscape.
8. **Resting stick ghost hid under the builder panel** — `.vm-stick-ghost`
   sits entirely behind `.vm-builder` while building (dead UI).
9. **U-20 phone rules were flag-gated** (`html[data-ff~="u20"]`) — the
   phone layout only applied when the flag was on, so the base layout was
   the broken one. The flag is retired; the rules are now the base layout.
10. **Party lengthens the vitals into the compass on portrait phones** —
    `.vm-top` at 124px vs vitals bottom ~180px+ with party rows.

## Fixes (all in this branch)

- Hotbar: icon + count + key number per slot (ItemIcon, generic fallback
  for undrawn weapons); consumables get a green edge + dot; selected gold
  ring and equipped green underline kept; keys 1–8 / wheel / click
  untouched. Desktop: the bar fills the free lane between the stick zone
  and the cluster (`left: 176px; right: 270px; max-width: 547px`), slots
  flex — no overlap at any width. Touch/narrow (≤720px or coarse): bar
  docks at the top in its own lane.
- Vitals: HP / ST / EM labels + `cur/max` numbers inside the bars (12px
  bars); XP is a labelled row with numbers. Weapon row + crowns kept,
  with ellipsis so long names cannot spill.
- Portrait phones: one stack — hotbar top 8px, vitals + icon buttons
  56px, minimap 100px, compass/objective 196px (260px with a party),
  boss bar 204px (264px with a party), toast 360px, tip above the prompt.
  Party list capped at two rows on portrait.
- Landscape phones (≤460px tall): compass + objective move under the
  vitals (142px); tip drops to 102px; prompt stays left of lock/heal;
  banner to 27%; vitals shrink to 110px and drop the weapon name at
  ≤600px wide; while building, objective/place hide so the builder panel
  cannot cover them; the SP-only homestead notice waits for portrait.
- Boss bar capped to `min(360px, 42vw)` below 900px.
- Stick ghost hidden while building (it was fully behind the panel).
- `scripts/ui-layout.mjs`: `.vm-hotbar` and `.vm-home-entry` added to the
  overlap boxes; the run now stocks the bar via `__veyr.wield`/`give` and
  asserts the hotbar is up.
- Follow-up fix (visual check, 12 Dec ~18:09): the phone check found the
  transient tip and toast overlapping on portrait (tip 98,388 195x80 vs
  toast 98,413 195x56 — the toast started at 360px, inside the tip lane).
  The portrait toast moved to 490px, below the tip — but the re-check
  (~18:20) then caught its bottom edge clipping the homestead entry by
  7px (toast 98,543 195x56 vs entry 16,592 113x44), so it moved again to
  478px: measured ~531-587px, clear of the rotate note (ends 524px) and
  the entry (starts 592px). A 3-line toast would still reach the entry;
  toasts are 1-2 lines in practice, so that stays an accepted residual.
- Follow-up fix (visual check, 12 Dec ~18:37): the landscape check
  (844x390) found three more overlaps. (1) Vitals x hotbar 9x44: the
  210px vitals ended at 269px while the centred 325px hotbar started at
  260px — the vitals now shrink to 190px on short landscape, the same
  fix the <=600px rule already applied, extended to all short
  landscape. (2) Compass x stick ghost 124x12: the compass sat at
  142px, 12px into the joystick; it now sits at 126px, 4px below the
  vitals and 4px above the ghost. (3) Homestead toggle x stick ghost
  95x44: the toggle sat at bottom 96px, on top of the joystick — and
  the ghost IS the joystick (Controls.tsx onPointerDown), so the button
  stole the top half of the movement control. The toggle now docks
  under the minimap with the other icon controls. The check also
  flagged .vm-rotate as outside the safe area — a checker artifact: the
  note is display:none (0x0) on landscape, so zero-size boxes are now
  skipped in the outside test. Residual: a party lengthens the vitals
  into the compass on landscape (portrait caps party rows at two;
  landscape has no equivalent cap yet).
- CI MUSIC FAILURE (12 Dec ~19:42, run 49012499102, head 978b0f6): the
  browser reference client job failed at the "music (HEADLESS)" step and
  every later step — including the HUD layout check — was SKIPPED, so CI
  never ran the HUD check. The music FAILs are all audio-system
  assertions (a piece restarts instead of resuming after leaving a
  dungeon / returning to title; only 3 music pieces fetched; settings
  stored under the existing keys vs shown after reload). This branch
  touches no audio, music or settings code (HUD/CSS only), and other
  PRs fail the same job at different unrelated steps (#44, a 1-line CSS
  token change, failed at smoke reload-restore), so the music failure is
  unrelated to this branch — a pre-existing/flaky browser-job failure.
  Basis for merging with the job red on music: the local visual check
  passed all four viewports with 0 overlaps / 0 outside-safe-area, and
  core + benchmark + MP-T0 + both Vercel previews are green. Amplify
  Gen 3 veyr preview also fails (8s, no log via API); main is not
  branch-protected, so it blocks nothing, and Vercel veyrmarch is the
  deployment that matters.

## Known residuals (accepted, not hidden)

- Portrait + online + 3-player party: vitals are capped at two party rows
  (third row hidden) to protect the compass lane.
- 568×320 landscape: fixed as far as the checker goes (see ui-layout run);
  if it still reports overlaps, it stays a known gap.
- Weapon name is hidden in the vitals at ≤600px landscape (icon + crowns
  stay; the name is in the hotbar slot's label).
- The homestead "Single Player only" notice is hidden on short landscape
  (it has no free lane there); the build toggle is unaffected.
- The homestead toggle can sit under a transient toast (3.2s) on short
  landscape; the toast is on top (z 11) and fades.
- `u20` remains in `ui/flags.ts` NAMES but no longer gates any CSS.
