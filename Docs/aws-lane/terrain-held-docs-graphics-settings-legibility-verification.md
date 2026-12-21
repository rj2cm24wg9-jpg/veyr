# Graphics Settings Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are phrased as things to verify once a graphics-settings UI exists in Veyrmarch.

---

## 1 · Purpose

Veyrmarch (browser action RPG — terrain traversal, mining, boss encounters, co-op up to 4 players) will expose graphics settings that affect visual fidelity and performance. This checklist verifies that the settings screen is **legible, accessible, and safe to operate** — specifically:

| Concern | Why it matters |
|---|---|
| Quality-preset readout | Players need to confirm which preset is active before entering demanding scenes (e.g. boss arenas, dense mining zones). |
| Per-setting effect description | Each individual setting should explain what it changes so players can make informed trade-offs. |
| Performance-warning indication | Warnings about heavy settings must not rely on colour alone (accessibility). |
| Apply-versus-revert confirmation | Destructive changes need a clear confirm/revert flow so players are never locked into an unplayable state. |

---

## 2 · Verification Checks

### 2.1 Quality-Preset Readout

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| P-1 | Active preset is displayed on settings open | Open the graphics-settings panel from any game state. | The currently active preset name (or "Custom") is visible without scrolling or hovering. |
| P-2 | Preset label updates on selection | Select each available preset in turn. | Label text updates immediately to reflect the selected preset. |
| P-3 | "Custom" state shown when any setting diverges | Choose a preset, then manually change one setting. | Preset readout changes to "Custom" or an equivalent indicator. |
| P-4 | Preset readout legible at minimum supported resolution | Set the browser to the smallest supported viewport size. | Preset text is not truncated, overlapped, or smaller than the base UI font size. |
| P-5 | Preset readout announced to screen readers | Navigate to the readout with a screen reader active. | The preset name is announced as a live-region update or equivalent. |

### 2.2 Per-Setting Effect Description

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| D-1 | Every exposed setting has a description | Tab or hover through each setting row. | A short description (≥ 1 sentence) is visible or revealed for every setting. |
| D-2 | Descriptions are contextual to Veyrmarch | Read each description. | Descriptions reference game-relevant visuals (terrain detail, particle density, lighting in caves, etc.) rather than only generic GPU terminology. |
| D-3 | Descriptions do not claim specific FPS impact | Read each description. | No hard FPS numbers are promised; qualitative language ("may reduce performance on lower-end hardware") is acceptable. |
| D-4 | Descriptions are readable at default font size | View descriptions without zooming. | Text meets minimum contrast ratio (WCAG AA, 4.5 : 1) and is no smaller than the base UI font. |
| D-5 | Descriptions reachable by keyboard alone | Use Tab / Enter to reach each description. | Every description can be revealed and read without a pointer device. |

### 2.3 Performance-Warning Indication

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| W-1 | Warning is present for settings expected to be heavy | Enable the highest value for each setting that may carry a performance cost. | A warning indicator appears adjacent to the setting or in a summary area. |
| W-2 | Warning does not rely on colour alone | View the warning in a greyscale screenshot or with a colour-blindness simulator. | The warning is still identifiable via icon, text label, pattern, or shape. |
| W-3 | Warning text is explicit | Read the warning content. | The warning states *what* may be affected (e.g. "frame rate may drop in co-op sessions") rather than only showing a generic caution icon. |
| W-4 | Warning is associated programmatically | Inspect the DOM or use a screen reader. | The warning is linked to its setting via `aria-describedby`, `aria-live`, or equivalent. |
| W-5 | Cumulative warning when multiple heavy settings are active | Enable several heavy settings simultaneously. | A summary-level warning appears indicating combined performance risk. |

### 2.4 Apply-versus-Revert Confirmation

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| A-1 | Changes are not applied until explicitly confirmed | Alter a setting and do not press Apply/Confirm. | The in-game visuals remain unchanged. |
| A-2 | Confirm and Revert buttons are visually distinct | View the confirmation prompt. | The two actions differ in label text, position, and visual weight (not colour alone). |
| A-3 | Auto-revert timer on resolution/display changes | Apply a display-affecting change and wait without input. | Settings revert automatically within a reasonable timeout (verify the chosen duration is displayed as a countdown). |
| A-4 | Revert restores previous state exactly | Apply settings, then trigger Revert. | Every setting returns to its prior value; preset readout also reverts. |
| A-5 | Keyboard focus lands on the safer action | Trigger the confirmation prompt via keyboard. | Initial focus is on "Revert" or "Cancel", not "Apply", to prevent accidental confirmation. |
| A-6 | Unsaved-changes warning on panel close | Change a setting, then attempt to close the settings panel without applying. | A prompt warns that unapplied changes will be lost, with clear Keep Editing / Discard options. |

---

## 3 · Edge Cases to Verify

| Edge case | What to look for |
|---|---|
| Co-op mid-session settings change | Verify that one player changing settings does not force a visual hitch or desync for other players in the session. |
| Browser tab visibility change during apply-revert countdown | If the tab loses focus while the auto-revert timer is running, verify the timer still reverts correctly on return. |
| Rapid preset switching | Cycle through presets quickly; verify no description or warning is left in a stale state. |
| Settings opened during boss encounter | Confirm the apply/revert flow still functions while gameplay is paused or running in the background. |
| Extremely long setting names or descriptions (localisation) | Inject an artificially long string; verify text wraps or truncates gracefully without breaking layout. |
| WebGL context loss during apply | Simulate context loss; verify the UI recovers and does not leave settings in an indeterminate state. |

---

## 4 · Transfer Notes for Primary Lane

1. **This checklist is a proposal.** No settings, presets, or warning systems are assumed to exist yet. Adapt checks to match whatever settings surface is actually built.
2. Checks reference WCAG AA as a baseline; if the project targets a stricter level, update contrast and interaction criteria accordingly.
3. Performance-warning thresholds will need to be defined per target hardware tier — this checklist verifies *presentation*, not the thresholds themselves.
4. The apply/revert flow (especially auto-revert) should be tested on each supported browser, as fullscreen and resolution behaviour varies.
5. Co-op edge cases (3 · row 1) may require a dedicated multiplayer test pass beyond this checklist's scope.
6. File owner should update the STATUS line at the top of this document once any portion moves from proposal to implementation.
