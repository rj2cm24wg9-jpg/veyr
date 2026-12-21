# Settings Menu Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of fact.
> Game: **Veyrmarch** (browser action RPG — terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Ensure the settings menu is legible, logically grouped, and fully operable via
both keyboard and gamepad. Every setting should show its current value at a
glance, and any "reset to default" behaviour should be safe and predictable.

This checklist is intended for manual QA and can later be adapted into automated
UI tests.

---

## 2 · Checks

### 2.1 Grouping & Layout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| G-1 | Settings are divided into clearly labelled groups (e.g. Audio, Video, Controls, Gameplay, Accessibility). | Open the settings menu; note whether headings or tabs separate categories. | Each setting belongs to exactly one visible group; no orphaned items. |
| G-2 | Group order is consistent across sessions. | Open settings, close, reopen. Repeat after a page refresh. | Order does not change. |
| G-3 | Related settings are adjacent within a group. | Review each group for any setting that seems mis-categorised. | No setting requires scrolling past an unrelated section to find its logical neighbour. |
| G-4 | Groups are visually distinct (dividers, spacing, or colour). | Screenshot the menu at default browser zoom and at 150 %. | Group boundaries remain obvious at both zoom levels. |

### 2.2 Current-Value Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| V-1 | Every setting displays its current value or state. | Scan all settings after a fresh load. | No setting shows a blank, placeholder, or "undefined" value. |
| V-2 | Changed-but-unsaved values are visually distinguished. | Alter a setting without confirming; look for an indicator (highlight, asterisk, etc.). | Modified settings are distinguishable from saved ones. |
| V-3 | After saving, the readout matches the applied value. | Change a setting, save, close and reopen the menu. | Displayed value equals the saved value. |
| V-4 | Numeric sliders show a precise number alongside the slider position. | Inspect any volume or sensitivity slider. | A numeric label updates in real time as the slider moves. |

### 2.3 Reset / Defaults Behaviour

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| R-1 | A "Reset to Defaults" action exists and is discoverable. | Look for a button or link in the settings menu. | The action is present and labelled clearly. |
| R-2 | Reset asks for confirmation before applying. | Trigger the reset action. | A confirmation prompt appears; cancelling leaves settings unchanged. |
| R-3 | After confirming reset, all settings return to their documented defaults. | Confirm reset, then compare every value to the expected default list. | All values match defaults. |
| R-4 | Reset does not affect unrelated player data (inventory, progress, co-op party). | Reset defaults, then verify game state outside settings. | No side-effects on non-settings data. |
| R-5 | Per-setting reset (if offered) only affects the targeted setting. | Use any single-setting reset control. | Other settings remain unchanged. |

### 2.4 Keyboard Navigation

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| K-1 | All settings are reachable via Tab / Shift-Tab. | Tab through the entire menu without using a mouse. | Focus visits every interactive element in a logical order. |
| K-2 | Focus indicator is clearly visible. | Tab through elements and observe the focus ring or highlight. | Focus is never invisible or clipped. |
| K-3 | Sliders respond to Arrow keys. | Focus a slider and press Left / Right arrows. | Value changes by one step per press; held key repeats. |
| K-4 | Dropdowns / toggles respond to Enter or Space. | Focus a dropdown or toggle and press Enter / Space. | Element activates or opens as expected. |
| K-5 | Escape closes the settings menu (or backs up one level). | Press Escape at various depths. | Menu closes or navigates up without losing unsaved-change warnings. |

### 2.5 Controller (Gamepad) Navigation

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C-1 | D-pad or left stick moves focus between settings. | Connect a standard gamepad; navigate the menu. | Focus moves in the expected direction with no skipped elements. |
| C-2 | Face button (e.g. A / Cross) activates the focused setting. | Press the confirm button on various control types. | Toggles flip, sliders enter adjustment mode, dropdowns open. |
| C-3 | Back button (e.g. B / Circle) closes or goes up a level. | Press back at each menu depth. | Behaviour mirrors Escape on keyboard. |
| C-4 | Shoulder buttons or triggers switch between groups/tabs (if tabbed). | Press LB/RB or L1/R1. | Active group changes; focus moves to the new group. |
| C-5 | Prompts update to show controller glyphs when a gamepad is active. | Switch from keyboard to gamepad mid-menu. | Button prompts change from key labels to controller icons. |

---

## 3 · Edge Cases

- **Co-op mid-session settings change:** Verify that changing video or audio
  settings while in a 2–4 player co-op session does not disconnect other
  players or cause a desync.
- **Browser resize / fullscreen toggle:** Confirm the settings menu remains
  usable after the browser window is resized or fullscreen is toggled.
- **Multiple input devices connected:** Ensure no conflict when both a keyboard
  and a gamepad are active simultaneously.
- **Rapid toggling:** Quickly toggle a setting on/off many times; confirm the
  final displayed state matches the actual applied state.
- **Minimum-spec browser:** Open settings on the lowest supported browser
  version; verify no layout breakage or missing readouts.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed alongside any future settings-spec document
   to confirm coverage.
2. Any settings added for terrain, mining, or boss-specific features (e.g.
   camera shake intensity, mining-vibration feedback) should be slotted into the
   appropriate group and re-verified against checks G-1 through G-4.
3. Accessibility-related settings (text size, colour-blind modes, input
   remapping) may warrant their own dedicated verification pass once scoped.
4. Automated regression: once manual checks pass, consider encoding pass
   criteria as integration tests keyed to DOM / UI-component selectors.

---

*End of checklist.*
