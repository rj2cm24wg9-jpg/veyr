# Party Health & Status Display — Co-op Verification Checklist

> **PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things to verify, not existing behaviour.
> All items should be treated as open questions until tested in-engine.

---

## Purpose

Veyrmarch supports up to 4-player browser-based co-op across terrain traversal,
mining, and boss encounters. Party health bars and status indicators must remain
legible during hectic gameplay, at varying camera distances, and for players with
colour-vision deficiencies — without adding excessive screen clutter.

This checklist captures the verification points for that goal.

---

## Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Health bar visible at max zoom-out** | In a 4-player session, zoom the camera to the maximum distance and observe each ally's health bar. | Every party member's bar is distinguishable from the background and from each other at the widest supported zoom level. |
| 2 | **Health bar scales with zoom** | Zoom in and out smoothly during play. | Bar size adjusts (or a minimum size floor is enforced) so it never becomes unreadably small or disproportionately large. |
| 3 | **Downed-state indicator distinct from low-HP** | Reduce one player to the downed state while another is at very low HP. | A unique visual treatment (icon, animation, or shape change) differentiates "downed" from "nearly dead but active." |
| 4 | **Downed-state visible through terrain/effects** | Down a player behind a terrain feature or inside a particle-heavy boss attack. | The downed indicator remains visible or a fallback (e.g., screen-edge marker) appears. |
| 5 | **Colour-vision-safe palette (protanopia)** | Apply a protanopia simulation filter to the browser and inspect all health/status colours. | Critical states (full → low → downed) are distinguishable without relying solely on red-green contrast. |
| 6 | **Colour-vision-safe palette (deuteranopia)** | Repeat check 5 with a deuteranopia simulation. | Same criterion as check 5. |
| 7 | **Colour-vision-safe palette (tritanopia)** | Repeat check 5 with a tritanopia simulation. | Same criterion as check 5. |
| 8 | **Secondary cue beyond colour** | Inspect health bar at each severity tier. | At least one non-colour cue (pattern, icon, shape, or animation) accompanies each state change. |
| 9 | **Screen clutter with 4 players + summons** | Spawn a full party plus any summon/pet entities during a boss fight. | HUD elements do not obscure more than an agreed percentage of the play area (threshold TBD by design). |
| 10 | **Overlap / stacking of nameplates** | Group all 4 players tightly together. | Bars either offset, fan out, or use an aggregated view — no completely hidden bars. |
| 11 | **Status effect icons readable** | Apply multiple status effects (poison, bleed, shield, etc.) to one player and view from an ally's perspective. | Each icon is identifiable at default UI scale; tooltip or label is accessible on hover/focus. |
| 12 | **Performance under stress** | Profile frame time while health bars update every frame during a 4-player boss encounter. | No measurable frame-time regression attributable to party HUD rendering (threshold TBD). |
| 13 | **HUD toggle or opacity control** | Look for a setting or keybind to hide or fade party frames. | Players can reduce or dismiss ally HUD elements when desired. |
| 14 | **Minimap / off-screen ally indicator** | Move one ally completely off-screen. | An edge indicator or minimap marker shows the off-screen ally's approximate health state. |
| 15 | **Text contrast on varied terrain** | Walk the party across light sand, dark cave, and mixed forest terrain. | Health text/numbers (if shown) meet WCAG AA contrast ratio (4.5:1) against every backdrop, or a backdrop/shadow is applied. |
| 16 | **Resize / UI-scale support** | Change the browser window from 1280×720 to 2560×1440 and to a narrow mobile-like viewport. | Party frames reflow or scale without truncation or overlap with other HUD elements. |

---

## Edge Cases to Explore

- **Player disconnects mid-fight:** Verify the disconnected player's frame shows a
  clear "offline / disconnected" state rather than freezing at last-known HP.
- **Rapid HP changes (one-shot mechanics):** Confirm the bar animation does not lag
  so far behind that allies misread a dead player as healthy.
- **Self-view vs. ally-view:** Ensure the local player's own bar (if displayed in the
  party frame) is visually distinct or omitted to avoid redundancy with a personal
  health element.
- **Colour-blind mode interaction with boss telegraphs:** Changing health-bar colours
  should not conflict with any boss-telegraph recolouring that a colour-blind mode
  might also apply.
- **Mining / terrain destruction particles:** Heavy particle output during mining
  should not fully obscure nearby ally health bars.

---

## Transfer Notes for Primary Lane

1. **Design dependencies:** Final colour palette, bar dimensions, and clutter-budget
   percentage need sign-off from the UX/design lane before checks 5-9 can have
   concrete pass thresholds.
2. **Accessibility standards:** Decide whether WCAG AA or AAA is the target; this
   affects checks 5-8 and 15.
3. **Asset requirements:** Downed-state icon, secondary-cue patterns, and off-screen
   indicators may require new art assets — flag to the asset pipeline early.
4. **Test tooling:** A browser-side colour-blindness simulation (CSS filter or
   extension) should be standardised across QA stations for reproducible results.
5. **Performance baseline:** Capture a frame-time baseline *before* party HUD work
   begins so check 12 has a meaningful comparison point.

---

*Document status: PROPOSAL — pending review and playtest validation.*
