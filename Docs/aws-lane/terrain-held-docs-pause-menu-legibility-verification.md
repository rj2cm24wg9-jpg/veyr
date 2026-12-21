# Pause Menu Legibility — Verification Checklist

> **PROPOSAL — nothing in this document describes implemented behaviour.**
> All items are things to verify once a pause-menu implementation exists.
> Veyrmarch: browser-based action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

When a player opens the pause menu mid-session — during terrain traversal,
mining, or a boss encounter — every option must be immediately readable and
unambiguous. This checklist covers:

- Resume versus Quit visual distinction
- Save-state indication
- Co-op pause behaviour readout
- Controller / gamepad navigation
- Small-viewport legibility

The goal is to catch confusion or misclicks before they cost a player
progress.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Resume / Quit colour contrast** | Open pause menu; compare the Resume and Quit buttons side-by-side. | The two buttons should use visually distinct colour treatments (not just label text) with a contrast ratio ≥ 4.5 : 1 against the menu background. |
| 2.2 | **Resume / Quit spatial separation** | Measure or inspect the gap between Resume and Quit interactive areas. | There should be enough spacing (or an intervening element) that an accidental tap or click on one cannot plausibly hit the other. |
| 2.3 | **Quit requires confirmation** | Select Quit and observe what happens next. | A confirmation prompt ("Are you sure?") or equivalent should appear before the session ends. |
| 2.4 | **Save-state indicator present** | Open pause menu during gameplay. | The menu should display whether the current session state has been saved, is saving, or is unsaved. |
| 2.5 | **Save-state indicator updates** | Trigger a save (if manual save exists) while the menu is open. | The indicator should transition from unsaved → saving → saved without requiring the menu to be closed and reopened. |
| 2.6 | **Co-op pause readout — who paused** | In a 2–4 player co-op session, have one player pause. | All connected players should see a readout identifying which player triggered the pause. |
| 2.7 | **Co-op pause readout — other-player status** | While paused in co-op, inspect the menu. | The menu should show the connection status of every other player (e.g., connected, disconnected, rejoining). |
| 2.8 | **Co-op pause — game-world behaviour** | Pause during an active boss encounter in co-op. | Verify whether the game world freezes, slows, or continues, and that the menu clearly communicates which mode is active. |
| 2.9 | **Controller focus ring** | Open pause menu with a gamepad. | A visible focus indicator should highlight the currently selected menu item. |
| 2.10 | **Controller navigation order** | Navigate the full menu using D-pad / left stick. | Focus should move in a logical top-to-bottom (or listed) order with no dead ends or focus traps. |
| 2.11 | **Controller confirm / cancel mapping** | Press the expected confirm and cancel buttons. | Confirm should activate the highlighted item; cancel should close the menu (or go back one level). The mapping should match platform conventions. |
| 2.12 | **Small viewport — 360 × 640** | Resize the browser to 360 × 640 and open the pause menu. | All menu items, labels, and the save-state indicator should be fully visible without horizontal scrolling. |
| 2.13 | **Small viewport — text truncation** | Same viewport as above; read every label. | No label should be clipped or replaced with ellipsis in a way that hides the Resume / Quit distinction. |
| 2.14 | **Small viewport — touch targets** | Tap each menu item on a touch device at 360 × 640. | Each interactive element should meet a minimum touch-target size (suggest ≥ 44 × 44 CSS px). |
| 2.15 | **Overlay readability over terrain** | Open the pause menu while standing on varied terrain (snow, lava, dense foliage). | The menu backdrop or scrim should ensure text is legible regardless of the scene behind it. |
| 2.16 | **Overlay readability during boss FX** | Open the pause menu during a boss attack with heavy particle effects. | Same criterion as 2.15 — effects should not bleed through and reduce readability. |
| 2.17 | **Keyboard navigation** | Open and navigate the pause menu using only Tab / Arrow keys and Enter / Escape. | Behaviour should mirror controller navigation with no focus traps. |
| 2.18 | **Screen-reader announcement** | Open the pause menu with a screen reader active. | The menu title, each option label, and the save-state indicator should be announced in a logical order. |

---

## 3 · Edge Cases to Explore

- **Simultaneous pause requests in co-op** — Two players press pause on the
  same frame. Verify the menu state is consistent for both.
- **Pause during a save-in-progress** — The save-state indicator should not
  show "saved" prematurely.
- **Rapid open / close** — Mash the pause key; confirm no duplicate overlays
  or stuck states.
- **Loss of connection while paused in co-op** — The readout should update to
  reflect the disconnection without closing the menu.
- **Browser resize while menu is open** — Shrink the window from a large
  viewport to 360 × 640 with the pause menu already visible; layout should
  adapt without requiring a re-open.
- **Mining or terrain interaction interrupted by pause** — Verify that
  resuming returns the player to the exact pre-pause interaction state.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check thresholds once visual
   design tokens (colours, spacing, font sizes) are established.
2. Checks 2.6 – 2.8 depend on the co-op pause model chosen (full freeze vs.
   local-only pause). Update pass criteria to match the selected model.
3. Accessibility checks (2.17, 2.18) may expand once ARIA roles for the menu
   are defined.
4. If a settings or options sub-menu is added inside the pause menu, extend
   controller and keyboard navigation checks to cover the additional depth.
5. All checks assume the pause menu is reachable during every gameplay phase
   (terrain, mining, boss). If any phase intentionally blocks pausing, document
   that exception here.

---

*Checklist version: proposal-draft · Not yet validated against an implementation.*
