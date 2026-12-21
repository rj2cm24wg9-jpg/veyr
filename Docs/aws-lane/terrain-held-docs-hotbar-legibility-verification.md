# Hotbar Legibility Verification — Veyrmarch

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists checks to perform, not existing behaviour.

---

## 1 · Purpose

The player hotbar in Veyrmarch (browser action RPG, co-op up to 4 players,
terrain/mining/boss gameplay) must remain readable across a wide range of
conditions: small mobile viewports, large desktop monitors, and gamepad /
controller input where no mouse cursor is present.

This checklist covers five legibility concerns:

1. Slot numbering visibility
2. Selected-slot indication
3. Item-count labels
4. Tool durability readout
5. Behaviour on small viewports and under controller use

All items are phrased as things **to verify**, not claims of current state.

---

## 2 · Verification Checks

### 2.1 Slot Numbering

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Slot numbers are rendered for every hotbar slot | Open inventory, inspect each slot visually | Each slot displays a unique sequential number (e.g. 1–8) |
| 2 | Numbers remain legible over light item icons | Place a bright / white-toned item in a slot | Number text has sufficient contrast (WCAG AA against icon bg) |
| 3 | Numbers remain legible over dark item icons | Place a dark-toned item in a slot | Same contrast criterion as above |
| 4 | Numbers do not overlap item art at default UI scale | Screenshot comparison | Number label sits outside or in a corner inset that does not obscure the icon centre |

### 2.2 Selected-Slot Indication

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | Active slot is visually distinct from inactive slots | Cycle through slots with keyboard / d-pad | A border, highlight, or animation clearly marks exactly one slot |
| 6 | Selection indicator is visible during boss encounters | Engage a boss while hotbar is on-screen | Indicator is not drowned out by spell effects or screen shake |
| 7 | Selection change is perceivable within one frame of input | Tap next-slot key and observe | Highlight moves immediately with no perceptible delay |

### 2.3 Item Counts

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 8 | Stackable items show a numeric count | Place a stackable resource (e.g. ore) in a slot | Count label is visible and matches actual quantity |
| 9 | Count updates in real time when items are used or gained | Use an item, then gain one via mining | Displayed count changes without requiring menu reopen |
| 10 | Counts of 1 are either hidden or shown consistently | Check single-stack items across multiple slots | Behaviour is uniform across all slots |
| 11 | Large counts (999+) do not overflow the slot | Accumulate a high stack count if possible | Label truncates or abbreviates without clipping |

### 2.4 Tool Durability Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 12 | Tools display a durability indicator (bar, fraction, or percentage) | Equip a tool to the hotbar | Some durability representation is visible on or near the slot |
| 13 | Durability changes are reflected after each use | Mine terrain repeatedly and watch the readout | Value decreases per use |
| 14 | Low-durability state is visually alarming | Reduce a tool to near-zero durability | Colour change, flash, or icon warns the player |
| 15 | Broken / zero-durability state is unambiguous | Allow a tool to break if possible | Slot clearly communicates the tool is unusable |

### 2.5 Small Viewports & Controller Use

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 16 | Hotbar is fully visible at 360 × 640 portrait viewport | Resize browser or use device emulation | No slots are clipped; all labels readable |
| 17 | Hotbar is fully visible at 640 × 360 landscape viewport | Same method, landscape orientation | Same criterion |
| 18 | Touch targets meet minimum 44 × 44 CSS-px size | Measure slot hit areas in dev tools | Each slot tap area ≥ 44 × 44 px |
| 19 | Controller d-pad can navigate every slot | Connect a gamepad, navigate with d-pad | Every slot is reachable without mouse or touch |
| 20 | Slot numbering is still legible at smallest supported viewport | Combine checks 1–4 at 360 × 640 | Numbers pass the same contrast and overlap criteria |
| 21 | Co-op (4-player) HUD does not obscure hotbar | Join a 4-player session and observe | Hotbar is not overlapped by party frames or chat |

---

## 3 · Edge Cases to Explore

- **Empty hotbar**: verify that empty slots are visually distinct from occupied ones and that numbering still displays.
- **Hotbar full of identical items**: confirm counts are per-slot, not merged unexpectedly.
- **Rapid slot switching during network lag**: selected-slot indicator should follow local input, not wait for server round-trip.
- **Browser zoom 150 %+**: check that hotbar scales without label overlap or clipping.
- **Screen reader / assistive tech**: determine whether slot contents are exposed to accessibility APIs (stretch goal).

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be executed against the first build that includes a rendered hotbar.
2. Any check that cannot be performed (feature not yet present) should be marked **BLOCKED** with a note, not skipped.
3. Results feed back into the primary terrain-held lane; file issues per failed check.
4. Re-run the full table after any hotbar layout or scaling refactor.
5. Screenshots or short recordings for checks 5, 6, 14, 16, and 21 are strongly recommended as evidence.

---

*Document is a proposal for verification planning. Treat all items as unverified until tested.*
