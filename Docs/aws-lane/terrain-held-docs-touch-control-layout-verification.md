# Touch Control Layout — Verification Checklist

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> behaviour. Nothing here should be read as confirming that a feature exists or
> works. All items are things to verify once touch controls are built.**

## 1 Purpose

Veyrmarch is a browser-based action RPG with terrain traversal, mining,
boss combat, and up to 4-player co-op. On mobile and tablet browsers the game
must provide on-screen touch controls that are usable, customisable, and
respectful of device safe areas.

This checklist covers **button placement, mining/combat touch interactions,
layout customisation, and safe-area compliance**.

---

## 2 Verification Checks

### 2.1 Button Placement

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| P-1 | Default virtual-stick position is reachable by left thumb | Load on a phone in portrait and landscape; attempt movement without repositioning | Stick centre sits within the lower-left quadrant, thumb reaches full tilt comfortably |
| P-2 | Action buttons (attack, interact, mine) are reachable by right thumb | Same device test; tap each button repeatedly | Buttons sit within the lower-right quadrant; no accidental overlap |
| P-3 | Buttons do not overlap each other at default size | Screenshot the HUD; measure bounding boxes | Minimum 8 dp gap between any two interactive elements |
| P-4 | HUD elements avoid the device notch / dynamic island | Test on notched devices (or emulate via safe-area insets) | No button is clipped or hidden behind hardware obstructions |
| P-5 | Buttons scale proportionally on tablets vs phones | Compare screenshots at ≥ 3 viewport widths | Buttons remain tappable (≥ 44 × 44 CSS px) without dominating the screen |

### 2.2 Mining Touch Interactions

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| M-1 | Tap-and-hold on a mineable node begins the mining action | Touch a resource node for > 0.5 s | Mining animation/progress indicator starts; releasing cancels it |
| M-2 | Mining progress is not interrupted by slight finger drift | Begin mining, then drift finger ≤ 12 dp | Action continues without cancellation |
| M-3 | Mining button (if present) activates only when near a valid node | Tap the mine button while standing away from any node | No action fires; optional feedback indicates "nothing to mine" |
| M-4 | Multi-touch does not duplicate mining rewards | Hold mine with one finger, tap with a second | Only one mining action is processed per node per cycle |

### 2.3 Combat Touch Interactions

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C-1 | Attack button responds within one frame of touch-start | Log timestamps in a debug build; tap attack | Delay between `touchstart` and action ≤ 16 ms |
| C-2 | Dodge/roll can be triggered while moving | Hold virtual stick in a direction, tap dodge | Character dodges in the held direction without dropping movement |
| C-3 | Boss target-lock (if any) does not block other buttons | Engage target lock, then attempt heal/item use | All other buttons remain functional |
| C-4 | Co-op player indicators do not intercept combat taps | During 4-player session, tap attack near an ally nameplate | Attack fires; nameplate is non-interactive during combat |

### 2.4 Customisation

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| U-1 | Players can enter a layout-edit mode | Look for an option in settings or a long-press gesture | Edit mode activates; buttons become draggable |
| U-2 | Each button can be repositioned independently | Drag every button to a new location | Position persists after exiting edit mode |
| U-3 | Button size/opacity can be adjusted | Use any provided slider or pinch gesture in edit mode | Visual change is reflected in gameplay immediately |
| U-4 | Custom layout persists across sessions | Save layout, close browser, reopen | Layout matches saved state |
| U-5 | A "reset to default" option exists | Trigger reset in edit mode | All buttons return to their original positions and sizes |
| U-6 | Custom layouts are per-device-orientation | Save a layout in landscape, rotate to portrait | Each orientation retains its own layout independently |

### 2.5 Safe Areas

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S-1 | CSS `env(safe-area-inset-*)` values are respected | Inspect computed styles on a notched device | HUD container insets match or exceed reported safe-area values |
| S-2 | Landscape left/right insets keep buttons away from curved edges | Rotate a device with rounded corners; check button edges | No button extends into the non-rectangular region |
| S-3 | Navigation bar / gesture-bar area is avoided | On Android with gesture nav, verify bottom buttons | Buttons sit above the gesture-bar exclusion zone |
| S-4 | Full-screen / PWA mode does not break insets | Add to home screen and launch; repeat safe-area checks | Same pass criteria as S-1 through S-3 |

---

## 3 Edge Cases

- **Extremely small viewports (≤ 320 px width):** Verify buttons do not stack
  or become untappable. Consider whether a minimum-supported width should be
  enforced.
- **External controller connected while touch HUD is visible:** Verify the HUD
  can auto-hide or be manually dismissed to avoid clutter.
- **Split-screen / freeform window on Android:** Verify layout adapts when the
  viewport resizes at runtime.
- **Screen reader active:** Verify touch controls either provide accessible
  labels or gracefully defer to an alternative input method.
- **High-latency co-op (4 players on mobile data):** Verify touch input
  buffering does not swallow taps during network stalls.

---

## 4 Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adopt, modify, or reject items as
   implementation details solidify.
2. Checks reference no specific settings keys, asset names, or API surfaces —
   update with real identifiers once they exist.
3. Recommended test devices should be agreed upon before verification begins
   (at minimum one iOS Safari device, one Android Chrome device, one tablet).
4. Results should be recorded in a companion test-results file or issue tracker
   linked back to this document.
5. Any check that cannot be performed (feature not yet built) should be marked
   **DEFERRED**, not failed.
