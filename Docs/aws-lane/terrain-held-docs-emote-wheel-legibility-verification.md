# Emote Wheel Legibility — Verification Checklist

> **PROPOSAL — nothing in this document describes implemented behaviour.**
> All items are things to verify once the emote wheel reaches a testable state.
> Veyrmarch: browser-based action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

The emote wheel lets players communicate non-verbally during co-op sessions.
Because the game runs in a browser at widely varying viewport sizes and supports
both keyboard and controller input, the wheel must remain legible and operable
under every realistic condition. This checklist covers:

- Emote identification (icons, labels, colour)
- Selection indication (highlight, focus ring, confirmation feedback)
- Controller versus keyboard navigation
- Co-op visibility readout (what other players see)
- Small-viewport behaviour

---

## 2 · Verification Checks

### 2.1 Emote Identification

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Each emote slot shows a distinct icon | Open the wheel; visually compare every slot | No two slots share the same icon silhouette |
| 2 | Icon contrast against wheel background | Inspect icon foreground vs. background luminance | Contrast ratio meets or exceeds 4.5 : 1 |
| 3 | Text label accompanies each icon | Hover or focus each slot | A readable label appears (name or short description) |
| 4 | Label font size is legible | Measure rendered font size at default zoom | Label text is no smaller than 12 px equivalent |
| 5 | Colour is not the sole differentiator | View the wheel through a simulated deuteranopia filter | Every emote remains distinguishable by shape or label alone |

### 2.2 Selection Indication

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 6 | Active slice highlights on focus | Navigate to a slice with keyboard or stick | Slice visually changes (border, fill, or scale) within one frame of input |
| 7 | Only one slice highlights at a time | Rotate through all slices | Previous highlight clears before the next appears |
| 8 | Confirmation feedback on send | Select an emote and release | A brief animation, sound cue, or both acknowledge the send |
| 9 | Cancel action leaves no residual highlight | Open the wheel then cancel without selecting | Wheel closes with no lingering highlight artefact |

### 2.3 Controller vs. Keyboard Navigation

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 10 | Wheel opens with a designated controller button | Press the mapped button on a standard gamepad | Wheel appears centred on screen within 200 ms |
| 11 | Wheel opens with a designated keyboard key | Press the mapped key | Same as above |
| 12 | Stick direction maps to correct slice | Tilt left stick to each cardinal and intercardinal direction | Highlighted slice matches tilt direction |
| 13 | Keyboard arrows or keys map to slices | Press each mapped key | Highlighted slice matches the expected mapping |
| 14 | Mixed input does not corrupt state | Alternate between stick and keyboard mid-wheel | Highlight follows the most recent input without flicker |
| 15 | Deadzone prevents accidental selection | Hold stick near centre with slight drift | No slice highlights until deflection exceeds the deadzone threshold |

### 2.4 Co-op Visibility Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 16 | Sent emote appears above sender's character for all peers | Player A sends an emote; players B, C, D observe | All peers see the correct emote icon above Player A |
| 17 | Emote display duration is consistent across clients | Time the emote bubble on each peer | Duration differs by no more than 0.5 s across clients |
| 18 | Multiple simultaneous emotes are distinguishable | All four players send different emotes at once | Each emote renders without overlapping another player's emote |
| 19 | Late-joining player does not see stale emotes | Join a session after an emote was sent | No phantom emote bubble appears for the new player |

### 2.5 Small Viewports

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 20 | Wheel fits within a 360 × 640 viewport | Resize browser to 360 × 640 and open the wheel | Entire wheel is visible without scrolling or clipping |
| 21 | Touch targets meet minimum size | Measure each slice's tappable area at 360 px width | Each target is at least 44 × 44 CSS px |
| 22 | Labels remain legible at small size | Read every label at 360 × 640 | No label is truncated or smaller than 10 px equivalent |
| 23 | Wheel does not obscure critical HUD elements | Open the wheel during active gameplay at minimum viewport | Health, boss timer, and minimap remain partially visible or the wheel auto-dismisses on damage |
| 24 | Orientation change does not break layout | Rotate from portrait to landscape while the wheel is open | Wheel repositions or re-renders correctly without artefacts |

---

## 3 · Edge Cases to Explore

- **Rapid open / close**: Mash the wheel toggle quickly; verify no ghost wheels or input locks.
- **Emote during boss transition**: Send an emote as a boss phase-change cinematic triggers; verify the emote either queues or cancels gracefully.
- **Terrain interaction overlap**: Open the wheel while standing on a mining node; verify the mining prompt and wheel do not conflict.
- **High-latency co-op**: Simulate 300 ms+ round-trip; verify emote readouts still appear and do not duplicate.
- **Unbound input**: Remove the wheel keybind (if rebinding is supported); verify the game does not throw an error and the wheel is simply inaccessible until rebound.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check thresholds once actual assets and layout are available.
2. Contrast and size criteria reference WCAG-adjacent reasoning but are not a formal accessibility audit.
3. Co-op readout checks (16–19) depend on a networked test environment with at least two clients.
4. Small-viewport checks (20–24) should be repeated after any HUD layout pass, as breakpoints may shift.
5. If the emote set grows beyond eight emotes, re-evaluate slice size and navigation mapping for all input methods.
6. File any failures as verification issues in the terrain-held lane and link back to this document.

---

*End of checklist.*
