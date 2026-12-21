# Audio Settings Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify* once an audio-settings UI exists in Veyrmarch.
> Do not treat any line as documentation of current behaviour.

---

## 1 · Purpose

Veyrmarch (browser action RPG — terrain traversal, mining, boss encounters, co-op up to 4 players) will expose audio settings so players can tune volume per channel, mute individual channels, and preview changes before committing. This checklist defines the legibility and accessibility criteria those controls should meet.

Goals:

- Every volume value should be **readable as a number**, not only as a slider position.
- Mute state should be perceivable **without relying on colour alone**.
- Each audio channel should be **visually and semantically distinct**.
- Preview behaviour should give **immediate, reversible** feedback.

---

## 2 · Verification Checks

### 2.1 Volume Slider Readouts

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| V-1 | Numeric readout exists beside each slider | Inspect the settings panel visually and in the DOM | A text element displays the current integer percentage (0–100) next to or above the slider thumb |
| V-2 | Readout updates in real time | Drag the slider slowly from 0 to 100 | Displayed number tracks the thumb position on every input event, not only on release |
| V-3 | Readout is screen-reader accessible | Navigate to the slider with a screen reader (NVDA / VoiceOver) | `aria-valuenow`, `aria-valuemin`, `aria-valuemax` are present and announced correctly |
| V-4 | Keyboard operability | Focus the slider and press Arrow keys | Value increments/decrements by a reasonable step (verify step size is documented) |
| V-5 | Readout legibility at extremes | Set volume to 0 and to 100 | Text does not overflow, truncate, or overlap adjacent elements |

### 2.2 Mute State Indication

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| M-1 | Mute toggle exists per channel | Open settings; locate mute control for each channel | A dedicated button or checkbox is present for every listed channel |
| M-2 | Muted state uses an icon change, not colour alone | Toggle mute on and off; compare icons | Icon changes shape (e.g., speaker with strike-through vs. speaker with waves) regardless of colour |
| M-3 | Muted state has an accessible label | Inspect `aria-pressed` or `aria-checked` and visible label text | Assistive tech announces "muted" / "unmuted" distinctly |
| M-4 | Greyscale test | View the panel through a greyscale filter or screenshot | Muted vs. unmuted remains distinguishable without any colour information |
| M-5 | Mute persists across panel close/reopen | Mute a channel, close settings, reopen | Mute state is preserved and visually indicated on reopen |

### 2.3 Per-Channel Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C-1 | Each channel has a unique text label | Read the settings panel | Labels such as "Master", "Music", "SFX", "Ambient", "Voice" (or equivalent) are present and non-ambiguous |
| C-2 | Labels remain visible at all supported resolutions | Resize the browser to minimum supported width | No label is hidden, clipped, or overlapping another |
| C-3 | Channel grouping is logical | Compare channel list to in-game audio sources (terrain SFX, mining SFX, boss music, co-op voice, UI sounds) | Every audible category maps to at least one channel; no orphan sounds exist outside all channels |
| C-4 | Visual separation between channels | Inspect spacing, dividers, or grouping boxes | Adjacent channels are separated by whitespace, lines, or distinct rows — not only by colour |

### 2.4 Preview Behaviour

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| P-1 | Slider changes are audible immediately | Adjust a slider while in-game audio is playing | Volume change is heard without needing to confirm or close the panel |
| P-2 | Preview does not commit on cancel | Change a value, then cancel/close without saving (if a cancel path exists) | Audio returns to previous levels; stored setting is unchanged |
| P-3 | Preview works during gameplay | Open settings mid-boss-fight or while mining | Audio adjusts in real time; no freeze or audio dropout occurs |
| P-4 | Co-op voice preview (if applicable) | In a co-op session, adjust the voice channel slider | Only the local player's output changes; remote players are unaffected |
| P-5 | No clipping on rapid adjustment | Drag a slider quickly back and forth several times | No pops, clicks, or distortion are produced by rapid value changes |

---

## 3 · Edge Cases to Verify

- **All channels at zero**: verify the game does not treat this as an error; a "no audio" state should be valid.
- **Master at zero, sub-channel non-zero**: confirm sub-channel sliders still display their independent values and are still adjustable.
- **Settings opened before any audio has loaded** (e.g., on first launch): controls should render correctly and accept input.
- **Multiple rapid mute/unmute toggles**: no audio glitch or UI desync.
- **Browser tab loses and regains focus**: volume levels and mute states should remain as set.
- **Co-op join/leave while settings panel is open**: panel should not break or reset values.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed **before** the audio-settings UI is built, so requirements can be incorporated rather than retrofitted.
2. Accessibility items (M-2, M-3, M-4, V-3) are **blockers**, not nice-to-haves — colour-only indication fails WCAG 1.4.1.
3. Channel list (C-3) depends on a finalised audio-source inventory; coordinate with the audio/sound-design task.
4. Preview-on-cancel semantics (P-2) require a decision: does the panel use apply/cancel, or auto-save? Document the chosen model before implementation.
5. All pass criteria assume a single authoritative settings store; if settings are per-profile or per-session, note which scope each check targets.

---

*End of checklist. Revisit after the audio-settings UI is prototyped.*
