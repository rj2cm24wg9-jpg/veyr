# Crafting Station Prompt Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once a crafting-station UI exists in Veyrmarch.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG (terrain traversal, mining, boss encounters, co-op up to 4 players). Crafting stations are expected to appear in hub and field areas. This checklist covers **prompt legibility** — whether a player can clearly identify a station, read recipe state, understand missing materials without relying on colour alone, and navigate the entire flow with a controller.

The checklist is scoped to four areas:

| Area | Shorthand used below |
|---|---|
| Station identification prompt | **SID** |
| Recipe availability readout | **RAR** |
| Missing-material indication without colour alone | **MMA** |
| Controller navigation of crafting UI | **CNV** |

---

## 2 · Verification Checks

| # | Area | Check | How to Verify | Pass Criterion |
|---|---|---|---|---|
| 1 | SID | Station type label is visible before interaction | Approach each distinct station type; read the prompt that appears | Prompt text names the station type (e.g. "Forge", "Alchemy Bench") and is legible at default browser zoom |
| 2 | SID | Prompt remains readable at 150 % browser zoom | Zoom the page to 150 % and approach a station | Label does not overflow, truncate, or overlap other UI |
| 3 | SID | Prompt is exposed to assistive technology | Inspect the prompt element for an accessible name or aria-label | Screen reader announces station type when prompt appears |
| 4 | SID | Prompt distinguishes stations that share a model | Place two different-type stations near each other | Each prompt uniquely identifies its station type |
| 5 | RAR | Craftable recipes are visually distinct from locked ones | Open station UI with a mix of available and unavailable recipes | Available vs unavailable state is communicated by more than colour alone (icon, text tag, or pattern) |
| 6 | RAR | Recipe list shows material counts vs required | Select any recipe row | Each material line should read like "Iron Ore 2 / 5" or equivalent fraction |
| 7 | RAR | Fully craftable recipe can be identified without scrolling the material list | Open a recipe whose materials all fit on screen | A summary indicator (e.g. "Ready" badge or enabled Craft button) is visible without scrolling |
| 8 | RAR | Recipe list is sorted or filterable by availability | Toggle any provided sort/filter control | Craftable-now recipes can be surfaced to the top |
| 9 | MMA | Missing materials use a non-colour cue | View a recipe with at least one missing material | Shortage is indicated by icon, text label, pattern, or shape — not colour alone |
| 10 | MMA | Colour-blind simulation passes | Apply deuteranopia and protanopia simulations (browser DevTools) | Missing vs sufficient materials remain distinguishable |
| 11 | MMA | Specific shortage amount is stated in text | View a recipe missing some materials | Exact deficit is shown (e.g. "Need 3 more") or derivable from displayed counts |
| 12 | MMA | Assistive tech reads shortage state | Focus a missing-material row with a screen reader | Reader announces that the material is insufficient and by how much |
| 13 | CNV | Station prompt can be activated with a gamepad | Approach a station using controller movement, press the mapped interact button | Station UI opens without requiring mouse or keyboard |
| 14 | CNV | Recipe list is navigable with D-pad / left stick | With station UI open, press up/down on D-pad | Focus moves one recipe per press; selected recipe is visually highlighted |
| 15 | CNV | Craft action is reachable without switching input | Highlight a craftable recipe with controller | A confirm button (e.g. A / Cross) triggers crafting without needing mouse |
| 16 | CNV | Back / cancel closes station UI | Press B / Circle or equivalent | UI closes and player regains movement control |
| 17 | CNV | Focus order is logical | Tab or D-pad through every interactive element in the station UI | Focus moves in a predictable order: recipe list → material detail → action buttons → close |
| 18 | CNV | No focus trap exists | Navigate to every panel and attempt to leave | Player can always exit or move focus away without being stuck |

---

## 3 · Edge Cases to Verify

| # | Scenario | What to look for |
|---|---|---|
| E1 | Player opens station while another co-op player is already using it | Verify whether a "station busy" prompt appears or simultaneous use is supported; either way the prompt should be legible |
| E2 | Inventory is completely empty | Recipe list should still render; all materials should show 0 / N with the non-colour shortage cue |
| E3 | Recipe requires a material the player has never seen | Material name (not just an icon) should be displayed so the player can identify what to seek |
| E4 | Station is approached during a boss encounter or hazard event | Prompt should either suppress cleanly or remain readable over combat UI without z-order conflicts |
| E5 | Very long recipe or material name | Text should wrap or truncate with a tooltip; no horizontal overflow that breaks layout |
| E6 | Four-player co-op with overlapping station prompts | Each player's prompt should be independently legible on their own viewport |
| E7 | Low-end device / throttled CPU | Prompt and recipe list should appear within a reasonable frame budget; no indefinite blank panel |

---

## 4 · Transfer Notes for Primary Lane

1. **This document is a proposal.** Convert each row into a test case only after the crafting-station feature is in a testable state.
2. Checks 9–12 (MMA) align with WCAG 1.4.1 (Use of Colour). If an accessibility-standards lane exists, coordinate there.
3. Controller checks (13–18) assume a gamepad-mapping layer is present in the input system. If that layer is not yet built, flag CNV checks as blocked.
4. Co-op edge cases (E1, E6) require a multiplayer test environment; they may need to be deferred to an integration milestone.
5. Any crafting-station visual design tokens (icons for shortage, badge styles for "Ready") should be documented in the UI style guide once they exist, then linked back here.

---

*Checklist drafted as a verification proposal. No implementation claims are made.*
