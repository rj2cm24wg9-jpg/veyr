# Menu Navigation Accessibility — Verification Checklist

> **⚠️ PROPOSAL — This document describes checks to be performed. It does not
> describe implemented behaviour or existing settings. Every item below should
> be read as "verify that…" rather than "the game does…".**

## Purpose

Veyrmarch menus (title screen, pause, inventory, co-op lobby, boss-result
summary, mining/terrain tool selectors) must be fully operable by keyboard and
gamepad without requiring a mouse. This checklist covers focus order, visible
focus indicators, and back/cancel behaviour so that all menus meet baseline
accessibility expectations for up to four concurrent local or networked
players.

---

## Scope

| Area | Examples to test |
|------|-----------------|
| Pre-game menus | Title screen, save-slot select, co-op lobby, settings |
| In-game menus | Pause, inventory, terrain-tool picker, mining-resource panel |
| Overlay prompts | Boss intro card, loot summary, confirmation dialogs |
| HUD elements | Quick-slot bar, mini-map zoom (if focusable) |

---

## Verification Checks

| # | Check | How to verify | Pass criterion |
|---|-------|---------------|----------------|
| 1 | **Linear focus order matches visual layout** | Tab / D-pad through every item in each menu; note the sequence | Focus moves left-to-right, top-to-bottom (or in the order implied by the visual design) with no unexpected jumps |
| 2 | **Every interactive element is reachable** | Tab / D-pad through the full cycle; compare against a count of visible buttons, sliders, toggles | Every interactive element receives focus exactly once per cycle |
| 3 | **Focus wraps predictably** | Continue pressing Down / Tab past the last item | Focus wraps to the first item (or stops at the boundary — whichever is the intended design) consistently across all menus |
| 4 | **Visible focus indicator on every element** | Navigate with keyboard only; observe each focused element | A clearly visible outline, highlight, or animation distinguishes the focused element from its neighbours at all times |
| 5 | **Focus indicator meets contrast guidance** | Compare focus-ring colour against its background | Focus indicator has at least 3 : 1 contrast ratio against adjacent colours |
| 6 | **No focus trap** | Tab / D-pad into sub-panels, pop-ups, sliders | The player can always move focus away from any element without using a mouse |
| 7 | **Back / Cancel returns to parent context** | Press Escape (keyboard) or B / Circle (gamepad) on every sub-menu | Each press moves exactly one level up; no level is skipped and no press is swallowed silently |
| 8 | **Back from root menu behaves safely** | Press Back on the top-level title menu | A confirmation prompt appears (or the action is ignored); the game never closes without warning |
| 9 | **Pause menu Back resumes gameplay** | Open pause menu, press Back | Menu closes, gameplay resumes, player input is restored to the game world |
| 10 | **Controller hot-plug keeps focus** | Disconnect and reconnect a gamepad while a menu is open | Focus remains on the same element (or resets to the first element); no soft-lock occurs |
| 11 | **Multi-player menu independence** | In 2–4 player co-op, have each player open their own inventory simultaneously | Each player's focus is independent; one player's navigation does not move another's cursor |
| 12 | **Terrain-tool picker D-pad navigation** | Open the terrain/mining tool selector with a gamepad | Tools are navigable in a logical grid; selection confirms with A / Cross |
| 13 | **Boss-result overlay navigation** | Trigger a boss defeat summary screen | Focus lands on the primary action (e.g., "Continue"); all options are reachable by D-pad |
| 14 | **Keyboard and gamepad produce identical paths** | Complete the same menu flow with keyboard, then with gamepad | Focus order and available actions are equivalent on both input methods |
| 15 | **No phantom focus after menu close** | Close any menu and return to gameplay | No invisible focused UI element intercepts gameplay input |

---

## Edge Cases

- **Rapid input during menu transitions** — Mash D-pad or Tab while a menu is
  animating open or closed. Verify no duplicate actions fire and focus lands
  correctly once the transition completes.
- **Simultaneous keyboard + gamepad input** — Press a keyboard key and a
  gamepad button on the same frame. Verify no conflict, crash, or double
  selection.
- **Empty states** — Open the inventory when no items have been collected.
  Verify focus either rests on a disabled placeholder or on the Back / Close
  button; no invisible element captures input.
- **Very long lists** — If a menu can contain a scrollable list (e.g., a
  resource log), verify that focus scrolls the view so the focused item is
  always visible.
- **Resolution and aspect-ratio extremes** — Check focus indicator visibility
  at the smallest supported resolution and at ultra-wide ratios.
- **Remapped controls** — If control remapping is added, repeat checks 1–15
  with non-default bindings to verify navigation still works.

---

## Transfer Notes for Primary Lane

1. This checklist should be executed against each menu screen as it reaches a
   testable state — it does not need to wait for all menus to be complete.
2. Any check that fails should be filed as a bug referencing the check number
   (e.g., "Nav-A11y #6 — focus trap in mining panel").
3. Checks 4 and 5 (visible focus, contrast) may require a design pass; flag
   early so art can schedule the work.
4. Check 11 (multi-player independence) depends on the co-op input routing
   architecture; coordinate with the networking/input lane before testing.
5. Re-run the full checklist after any input-system refactor or menu-framework
   change.

---

*Document status: PROPOSAL — pending review and first execution pass.*
