# Slice 3 prep: Controls settings and touch gameplay

**WIP handoff only.** This branch is based on `main` at `23b4475de96cd8c1ec07802da40cd9ec9e02c214`. It records prior preparation; no Slice 3 implementation or game-code changes were made.

The measurements below are historical: they were taken on `29aaf76`, with `c9362fa` as the comparison baseline where available, not on this WIP base. Raw text logs and measurements are in [slice3-measurements/](slice3-measurements/). Screenshots referenced below were not committed.

## A. Controls settings

The intended matrix covers title Settings and in-game Pause separately. “Reachable” means browser pointer input opened the disclosure and activated the final row and Reset after scrolling. The audit moves the scroll position with `scrollIntoView`; that establishes reachability, not natural thumb-scroll ergonomics. Minimum target dimensions are CSS pixels, not row dimensions. Raw evidence is in the `settings-*.jsonl` and `base-title.jsonl` logs.

| Viewport | Title scroller W×H / expanded content H | Pause scroller W×H / expanded content H | Target / reachability |
|---|---|---|---|
| 390×844 touch | 324×720 / 2285 | 323×626 / 2285 | Last row, Reset and Back/Resume reached in both; smallest key button 35×38; Reset 170×38 title, 168×38 Pause. |
| 844×390 touch | 475×270 / 2212 | 475×231 / 2212 | Both reached; smallest key button 35×37 title, 35×38 Pause. |
| 568×320 touch | 483×209 / 2212 | 483×170 / 2212 | Both reached; smallest key button 35×38. More than twelve Pause scroller heights from start to end. |
| 768×1024 touch | 475×748 / 2212 | 475×748 / 2212 | Both reached; smallest key button 35×38. |
| 1024×768 touch | 477×645 / 2212 (fresh isolated retry) | 475×603 / 2212 | Both reached; smallest key button 35×38. |
| 1366×768 mouse | 475×642 / 2212 | 475×603 / 2194 | Both reached; smallest key button 35×37. |

In all completed samples: 23 rows across six categories; the shortest rows were 45–46px tall but **every key button** was under 44px on at least one axis. The disclosure target was **24px high**, Reset **37–38px**; no same-row text/button overlap or horizontal clipping was measured. Tap on a key button focused it and displayed “Press a key…” with no input field. A second tap left it in that state. Tapping the disclosure collapsed it and cleared capture via blur; there is no visible Cancel while editing. Title Back returned focus to the first Play button, not Settings; Pause Resume returned focus to BODY. Physical-key Escape behavior is code-inspected, not a browser assertion in this matrix. The baseline has only Controls prose (no editor to compare); its 390×844 title sample was a 328×729 scroller with 831px of content and Back focused Play. Other baseline title attempts were inconclusive after a resize/tap timeout.

Screenshots: `29aaf76-title-{390x844,568x320,768x1024}.png` and corresponding `29aaf76-pause-*.png`.

## B. Touch gameplay

The scratch Playwright/CDP audit uses coarse pointer, low quality, and fixed simulation steps; hooks prepare locations/inventory and read outcomes rather than trigger the tested action. No native-device or native-notch claim. For site-specific or fixture failures, use “unverified,” not “game failed”; preserve the raw tap hit and game state so the distinction is reproducible.

| Viewport | Movement, sprint, release, drag, two fingers | Attack, dodge, block, lock, Ember, heal | Eight slot centers and selection | Bag/equip, Craft, Journal, Pause/Resume, Map, NPC | Targeted check |
|---|---|---|---|---|---|
| 390×844 | Pass | Pass | Pass | Pass | [HUD](29aaf76-touch-390x844.png) |
| 844×390 | Pass | Pass | Pass | Pass | [HUD](29aaf76-touch-844x390.png) |
| 568×320 | Pass | Pass | Pass | Pass | Live shrine deferral passed. [HUD](29aaf76-touch-568x320.png) |
| 768×1024 | Pass | Pass | Pass | Pass | Homestead: Fence selected, Rotate tapped, ground aimed, count 0→1, exited. [HUD](29aaf76-touch-768x1024.png) |
| 1024×768 | Pass | Pass; isolated Ember retry registered `cast` after completing both Tanic conversations | Pass | Pass | Homestead: Fence selected, Rotate tapped, ground aimed, count 0→1, exited. [HUD](29aaf76-touch-1024x768.png) |

### Funded play-through (local test preview)

Both revisions were built to scratch with `VITE_MP_TEST=1` for the server-backed solo inventory fixture; no shipped sources were changed. In the completed 568×320 branch run: partial stick 0.935 vs full-stick sprint 2.404 world units in 28 steps, settled drift under 0.08; a 45px look drag changed yaw by −0.336 rad, with 1.216 world units moved during the two-finger test. The block proxy measured 0.751 units during the guard and 2.584 after release/restarting motion. All eight 38×44 slot centers hit the intended button and selected it. Attack registered `light1`, dodge `dodge`, lock returned a foe position, Ember registered `cast`, and Heal raised HP 99→100. These are point taps in a zero-inset fixture, not full edge or notch coverage.

The initial 390×844 comparison validated movement/look, attack, dodge and lock on both revisions. Local item grants did not persist through the solo inventory refresh and invalidated the initial hotbar/Bag and dependent menu results; the funded branch runs supersede those fixture failures. The funded baseline at 568×320 passed the same checks **except Ember and shrine deferral**: the Ember center hit Homestead instead; at the shrine no hint was displayed at either sample, but the hint was marked seen by the away sample. That last observation does not establish whether the hint rendered between samples. [Baseline HUD](c9362fa-touch-568x320.png), [near](c9362fa-touch-shrine-near.png), [away](c9362fa-touch-shrine-away.png). Raw logs: `touch-funded.jsonl`, `touch-phones.jsonl`, `touch-phone-landscape.jsonl`, `touch-tablet-landscape.jsonl`, `touch-tablet-targeted.jsonl`, `touch-base-funded.jsonl`. Other baseline sizes were not covered by the funded run.

At the real Ruined shrine in the 568×320 world, the Rest prompt appeared with no tip or seen flag; after moving out of prompt range the shrine hint appeared and the flag was saved. [Near](29aaf76-touch-shrine-near.png) / [away](29aaf76-touch-shrine-away.png). The screenshots also show a truncated prompt and, with the prompt gone, the hint overlapping lower-priority HUD. The already-visible-tip pause/resume path was not separately exercised. No build changes are justified by the shrine result.

Tablet rotation coverage checks that Rotate is tappable and that placement succeeds afterward, not that the saved orientation changes. The final landscape tablet Ember result is in `touch-tablet-ember.jsonl`; the first targeted run only completed Tanic's introductory conversation and did not learn Ember.

## Binding model and display findings

| Code | Finding / judgement |
|---|---|
| `web/src/ui/Bindings.tsx:18–50`; `web/src/App.tsx:320–326` | 23 keyboard rows under one disclosure, one override per action. Touch help and gamepad prose flank the editor. Clicking a row starts physical-key capture; clicking it again restarts capture. Escape (while the row has focus) or blur cancels. No explicit touch cancel affordance, touch key chooser, or per-action restore. |
| `web/src/styles.css:365–369,2555–2569` | `.vm-mbtn.small` has higher specificity than `.vm-binding-row button`, so its 38px height wins despite the later 44px rule. Single-key buttons have no 44px width floor. Summary has no minimum height, and Reset inherits the small-button dimensions. |
| `web/src/game/bindings.ts:29–46`; `web/src/game/Game.ts:5698–5772,5820–5920` | Build-only vs play-only sharing is intentional: E can be Interact and Place, X can be Next target and Salvage. Build dispatch returns before ordinary play dispatch. Movement, sprint, dodge, Bag, Map, Heal and Steed are not all suppressed in building; do not blindly allow their keys to collide with building actions. No default build/play collision was demonstrated. The fixed R play shortcut is an additional route beyond the editable Lock binding, so conflict checks must continue to reserve R even after Rotate is rebound. |
| `web/src/game/bindings.ts:40–45`; `web/src/game/Game.ts:5721–5749,5767–5772` | Tab only for Bag, R only for Rotate (even after Rotate moves, R remains the play lock or cb16 swap fallback), 1–8 hotbar, Esc close/pause, Enter and Space wake on death. Space is allowed for play actions after Dodge moves, but fixed wake takes precedence when dead; Enter, digits and Escape are outside the allowlist. “Reserved or unsupported” conflates those cases; help omits the fixed wake shortcuts and the actual R default in build. |
| `web/src/game/Game.ts:6889–6947`, `web/src/App.tsx:326` | Hard-coded gamepad standard-index dispatch; `padOn` flips on input, not on connection alone. Prose omits RT attack, B dodge/back, D-pad down Steed, locked-target stick flick, L3 Build and build context (A/RT Place, B Exit, X Salvage, Y Rotate, D-pad left/right pieces). No editable gamepad model. |
| `web/src/ui/Controls.tsx:23–89`, `web/src/game/Game.ts:5797–5812` | Mouse is fixed and help is incomplete: button-drag look, short click attack, primary short click in build aims and places, wheel cycles occupied slots or locked targets. Right/auxiliary mouse presses share the non-build short-click path (no button check); branching on “mouse” alone is not a safe remapping model. Do not promise mouse remapping in this cosmetic/layout slice. |
| `web/src/game/bindings.ts:1–25` | Sprint (left/right Shift) and Block (F, press/release) already exist. No player jump action in the browser input examined. Do not add an inert Jump control or rename Dodge. |

## Proposed work by file

| File | Change | Why |
|---|---|---|
| `web/src/ui/Bindings.tsx` | One Controls section with Keyboard, Touch and Gamepad views. Let the keyboard capture row show a visible Cancel that works without a physical key and exits on collapse or menu close. For touch with no hardware keyboard, offer an explicit chooser populated from supported keys or clearly label the editor “requires a physical keyboard”; keep the key table readable either way. Keep a dedicated live status and restore defaults; consider per-action reset only with conflict coverage when restored defaults overlap another override. | Make controls discoverable and exit reliably without leaving the settings menu or resetting everything. |
| `web/src/styles.css` | Give `.vm-bindings summary`, `.vm-bindings .vm-binding-row .vm-mbtn.small` and `.vm-bindings > .vm-mbtn.small` min-height and min-width 44px. Keep one `.vm-settings` scroll container and sticky outside header/footer actions as presently laid out; wrap labels and chips, move action button under label only at the narrow breakpoint if needed. | Address the measured undersized targets without increasing unrelated small button sizes or adding a nested scroll trap. |
| `web/src/App.tsx` (Controls/Settings only) | Consolidate the touch/gamepad prose in Controls. Supply a clear ownership model for where focus lands on open/close and restore the opener where it still exists. Keep Pause Resume reachable and title Back returning to title; retain PR #57 `data-vol`. | Reduce hunting and avoid resetting focus to an unrelated primary action. |
| `web/src/game/bindings.ts`, `web/src/game/Game.ts` | Keep keyboard persistence and context defaults. Export reusable control-display metadata for fixed shortcuts and supported keys, with distinct reasons for reserved vs unsupported. Test sharing only where actual build/play gates permit it. Document gamepad by context before opening a separate rebinding design; describe use/connection accurately. | Keep Settings aligned with runtime dispatch without changing hotbar, weapon, or build mechanics. |
| `web/src/ui/Controls.tsx`, `web/src/ui/Homestead.tsx`, `web/src/styles.css` | Start with the compact HUD lane plan from slice 2; only change pointer handlers or builder markup for reproducible failures outside geometry. Touch-specific build help should say tap the ground to aim, then tap Place, not “Aim and click.” Tooltips/labels should not advertise keyboard glyphs on touch unless useful for a paired keyboard. | Avoid changing successful touch behavior; make gestures discoverable. |
| `web/scripts/ui-layout.mjs`, dedicated touch smoke under `web/scripts/`, existing binding model/codex suites | Assert 44px Controls hit areas and reachability by real swipe on the two short phone heights; exercise Back/Resume, visible cancel, focus restore, paired-key capture/reset, no gameplay action consumed. Repeat per-device game input smoke with named free touch origins, verify both independent pointer releases/cancel, all eight hit targets and game selection, tap menu/navigation, NPC, and tablet building. Run live shrine near/away in a fresh codex per scenario including active-tip pause/resume. | Regression coverage should prove behavior, not only bounding boxes. |

Ownership exclusions: no hotbar slot-selection, upper-left vitals, character selection, black-screen, or weapons files. Build and inventory fixture items should use the local solo backend for server-backed outcomes; do not treat local-only grants as persistence evidence. Coordinate before changing Homestead or rewriting device input mapping.
