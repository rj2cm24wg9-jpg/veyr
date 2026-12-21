# Cooking & Campfire Interaction Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the relevant systems exist in Veyrmarch.

---

## 1 · Purpose

Veyrmarch supports co-op play for up to four players across terrain, mining, and boss encounters.
Campfire and cooking-station interactions must remain legible under all of the following conditions:

- Single-player and full-party (4-player) sessions.
- Various display sizes typical of browser play (down to ≈ 360 px logical width).
- Colour-vision deficiency and high-contrast preference scenarios.
- Screen-reader or keyboard-only navigation.

This checklist covers four legibility areas:

1. **Station identity readout** — can the player confirm *which* station they are interacting with?
2. **Fuel / cooking progress indication** — is progress communicated without relying on colour alone?
3. **Ingredient requirement readout** — are recipe needs and inventory gaps clear?
4. **Co-op queue distinction** — when multiple players queue actions, is each player's contribution distinguishable?

---

## 2 · Verification Checks

### 2.1 Station Identity Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S-1 | Station name or type is displayed on interact | Open the interaction prompt at a campfire and at a cooking station; read the header text. | A unique, non-ambiguous label (e.g. "Campfire", "Cooking Station — Iron Pot") should be visible in the prompt. |
| S-2 | Station identity is exposed to assistive tech | Tab-focus or screen-reader-navigate to the prompt; inspect the announced text. | The station type and any distinguishing qualifier should be announced without requiring sight of an icon. |
| S-3 | Multiple adjacent stations are individually identifiable | Place two stations within interaction range; open each in turn. | Each prompt should show a distinct identifier so the player can confirm which station is active. |

### 2.2 Fuel & Cooking Progress Indication

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| F-1 | Progress bar uses a non-colour cue | Start a cook; observe the progress indicator. | At least one additional cue beyond hue change should be present (e.g. fill pattern, numeric percentage, animated tick marks). |
| F-2 | Fuel level is numerically or textually readable | Inspect the fuel display while fuel is partially consumed. | A number, fraction, or descriptive label (e.g. "Fuel: 3 / 5") should accompany any graphical indicator. |
| F-3 | Completion state is distinguishable from in-progress | Let a cook finish; compare the indicator to mid-cook state. | A distinct icon swap, label change, or audio/haptic cue should mark completion beyond a colour shift alone. |
| F-4 | Progress is readable at minimum supported viewport | Resize the browser to ≈ 360 px width; start a cook. | Progress text and bar should remain visible without overflow or overlap. |

### 2.3 Ingredient Requirement Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| I-1 | Recipe lists all required ingredients with quantities | Open a recipe in the cooking prompt. | Each ingredient should show name and required count. |
| I-2 | Inventory shortfall is indicated per ingredient | View a recipe when the player lacks one or more ingredients. | Missing or insufficient ingredients should be flagged with a textual note (e.g. "Need 2 more") not colour alone. |
| I-3 | Ingredient names are screen-reader accessible | Navigate the ingredient list with keyboard / screen reader. | Every ingredient name, required count, and shortfall note should be announced in logical order. |
| I-4 | Tooltip or detail view available for unfamiliar ingredients | Hover or focus an ingredient entry. | A tooltip or expandable detail should describe the ingredient source or category. |

### 2.4 Co-op Queue Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C-1 | Each queued player's action is separately listed | In a 4-player session, have multiple players queue cooks at the same station; inspect the queue UI. | Each entry should show the originating player's name or icon alongside the queued recipe. |
| C-2 | Player identifiers do not rely on colour alone | Compare queue entries with a colour-blindness simulation active. | Player distinction should remain via name text, unique shape badge, or positional ordering — not hue alone. |
| C-3 | Local player's entry is highlighted | Queue an action alongside other players. | The local player's queue entry should carry a clear "You" label or distinct border/marker. |
| C-4 | Queue order is communicated textually | Inspect the queue with a screen reader. | Position in queue (e.g. "2 of 3") should be announced for each entry. |
| C-5 | Queue updates are non-disruptive | While viewing the queue, have another player add or cancel an entry. | The list should update without stealing focus or causing layout shift that hides the player's current selection. |

---

## 3 · Edge Cases to Verify

- **Station destroyed mid-cook:** If a campfire is extinguished or destroyed while a cook is in progress, verify the player receives a clear textual notification — not just a colour flash.
- **Inventory change during queue wait:** If an ingredient is consumed by another action while a cook is queued, verify the queue entry updates with a legible warning before the cook slot arrives.
- **Simultaneous interact attempts:** Two players opening the same station at the same frame-tick should each receive a coherent prompt, not a merged or blank state.
- **Rapid fuel depletion:** Fuel reaching zero mid-cook should surface a distinct "Out of Fuel" message readable by assistive tech.
- **Recipe with zero-quantity optional ingredients:** Verify optional ingredients are visually and textually distinguished from required ones.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed against the actual cooking-UI implementation once it reaches a testable state.
2. Any automated UI tests should assert the presence of non-colour progress cues (checks F-1, F-3) and assistive-tech attributes (checks S-2, I-3, C-4).
3. Co-op queue checks (C-1 through C-5) require a multi-player test environment; flag dependencies on the networking/session lane.
4. If cooking mechanics change (e.g. real-time minigame replaces queue), revisit sections 2.2 and 2.4 entirely.
5. File location: this document lives in the `aws-lane` terrain-held docs and should be referenced from the primary accessibility-verification tracker when one exists.

---

*End of checklist.*
