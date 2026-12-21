# Crafting Menu Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing below is implemented or confirmed.**
> This document describes checks to *verify* crafting-menu legibility once
> the relevant UI is built. It is not a specification and does not claim any
> feature currently exists in Veyrmarch.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG (terrain traversal, mining, boss
encounters, co-op up to 4 players). The crafting menu must remain readable
and navigable across screen sizes, input methods, and gameplay states. This
checklist covers five areas:

1. Recipe-requirement display
2. Missing-material cues
3. Tier-gating presentation
4. Text scaling and responsive layout
5. Controller / gamepad navigation

---

## 2 · Verification Checks

### 2.1 Recipe Requirements

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| R1 | Each recipe row shows every required material with name and quantity | Open crafting menu with a known recipe; compare displayed list to design data | All materials present; no truncation of names or counts |
| R2 | Owned-quantity appears next to required-quantity (e.g. "3 / 10") | Collect a partial set of materials, open menu | Both numbers visible and distinguishable at a glance |
| R3 | Recipes with many ingredients (6+) remain fully scrollable | Load or mock a recipe with 8+ material lines | All lines reachable without content clipping |
| R4 | Recipe tooltip or detail pane does not obscure other menu elements | Hover / select the longest recipe available | No overlapping panels; dismiss action is obvious |

### 2.2 Missing-Material Cues

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| M1 | Insufficient materials are visually distinct (colour, icon, or both) | View a recipe while missing at least one material | Missing items identifiable within 1–2 seconds without reading exact numbers |
| M2 | Colour cue alone is not the only differentiator (accessibility) | Enable simulated colour-blind modes (protanopia, deuteranopia) | A secondary cue (icon, pattern, label) still communicates shortage |
| M3 | Fully-unavailable recipes are visually de-emphasised but still listable | Remove all copies of a key material | Recipe row appears dimmed or marked; player can still inspect it |
| M4 | Cue updates live when inventory changes (e.g. co-op trade) | Have a second player send materials during menu view | Counts and cues refresh without closing the menu |

### 2.3 Tier Gating

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| T1 | Recipes above the player's current tier show a lock or gate indicator | Set player tier below a recipe's requirement | Gated state is unambiguous; craft button is disabled or hidden |
| T2 | Gate reason is communicated (e.g. "Requires Tier 3") | Inspect a locked recipe | Player can read *why* crafting is blocked |
| T3 | Unlocking a tier immediately reveals newly available recipes | Advance tier during a session | New recipes appear or unlock indicator clears without restart |
| T4 | Tier-gated and material-gated states are visually distinguishable | View one tier-locked and one material-short recipe side by side | Different iconography or label text for each state |

### 2.4 Text Scaling & Responsive Layout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S1 | Menu is legible at browser zoom 100 %, 150 %, and 200 % | Resize with Ctrl +/− (or equivalent) | No text overlap; scroll remains functional |
| S2 | Minimum touch-target size met on narrow viewports (≤ 480 px width) | Open on a mobile-width browser or emulator | Interactive elements ≥ 44 × 44 CSS px |
| S3 | Long material names wrap gracefully | Mock a material name of 40+ characters | Name wraps or truncates with ellipsis + tooltip; layout intact |
| S4 | Font size respects user's browser default-size override | Set browser default font to 20 px | Menu text scales proportionally; no fixed-px override defeats it |

### 2.5 Controller / Gamepad Navigation

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C1 | Every interactive element is reachable via D-pad or left stick | Unplug mouse/keyboard; navigate full menu with gamepad | No dead-ends; focus loops logically |
| C2 | Current focus is indicated by a visible highlight | Navigate slowly through items | Highlight ring or equivalent always visible on the focused element |
| C3 | Confirm and back buttons are labelled with correct glyphs for the connected pad | Test with at least two pad types (e.g. Xbox-style, PlayStation-style) | Button prompts match the physical controller |
| C4 | Rapid input (D-pad spam) does not skip elements or lock focus | Press direction rapidly for 3+ seconds | Focus moves one step per input; no stuck state |

---

## 3 · Edge Cases to Verify

- **Empty inventory**: crafting menu opens without errors; all recipes show 0 owned.
- **Simultaneous crafting in co-op**: two players craft the same recipe using a shared resource pool; UI reflects correct remaining counts for both.
- **Mid-boss menu open**: if the menu can be opened during a boss encounter, ensure it does not block critical game input or vice-versa.
- **Locale / long translations**: if localisation is planned, test with a language that produces ~40 % longer strings (e.g. German placeholder text).
- **Loss of gamepad connection**: menu remains usable via keyboard or mouse after controller disconnect; no phantom focus.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed alongside the crafting-menu design mockups once they exist.
2. Automated screenshot-comparison tests (if available) can cover checks S1–S4.
3. Controller checks (C1–C4) require manual QA or an input-replay harness.
4. Any check that cannot be performed because the feature is not yet built should be marked **BLOCKED** with a note, not deleted.
5. After verification, archive results in the primary lane's test-evidence folder and link back to this document.
