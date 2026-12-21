# Boss Health Bar Legibility — Verification Checklist

> **PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify, not statements of current behaviour.
> Veyrmarch: browser-based action RPG · terrain / mining / boss gameplay · co-op up to 4 players.

---

## 1 · Purpose

Ensure that the boss health bar UI remains legible, informative, and accessible
under all expected play conditions, including:

- Solo and co-op sessions (1–4 players).
- Every boss phase transition the game may support.
- Colour-vision deficiencies (protanopia, deuteranopia, tritanopia, achromatopsia).
- Variable browser window sizes and device pixel ratios.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| **A1** | Bar is visible on every terrain backdrop | Engage a boss on each terrain type; screenshot the bar against light, dark, and high-saturation ground tiles. | Bar outline or background provides ≥ 3 : 1 contrast ratio against every backdrop sampled. |
| **A2** | Boss name readout is legible | Read the name string at the smallest supported viewport width. | Full boss name (or a clear truncation with ellipsis) is readable at ≥ 12 px effective font size; no overlap with HP numbers. |
| **A3** | HP numeric or percentage readout (if present) | Observe the bar at 100 %, ~50 %, and < 5 % HP. | Digits do not clip, overlap the bar edge, or disappear at any HP value. |
| **B1** | Phase cue — visual change on transition | Trigger each phase threshold (e.g. 75 %, 50 %, 25 % HP or boss-specific gates). | A distinct, immediate visual change occurs on the bar (colour shift, segment marker, icon, or animation). |
| **B2** | Phase cue — non-colour redundancy | Repeat B1 while viewing through a simulated achromatopsia filter. | Phase change is still perceivable via shape, pattern, icon, or motion — not colour alone. |
| **B3** | Phase cue — screen-reader or text fallback | Inspect DOM / ARIA output during a phase change. | An aria-live region or equivalent announces the new phase to assistive technology. |
| **C1** | Co-op scaling indication present | Start the same boss solo, then with 2, 3, and 4 players. | The bar or an adjacent indicator communicates that boss HP has scaled (e.g. multiplier badge, extended bar segments, tooltip). |
| **C2** | Co-op scaling indication accurate | Compare displayed max-HP value (or segment count) with the expected scaling formula. | Displayed value matches expected scaled HP within rounding tolerance. |
| **C3** | Co-op mid-join scaling update | Have a player join mid-fight if the game permits. | Bar updates to reflect new max HP without visual glitch; current-HP proportion stays correct. |
| **D1** | Colour-vision safe — protanopia | View bar (all phases) through a protanopia simulation filter. | All phase colours remain distinguishable; no two adjacent phases map to the same perceived hue. |
| **D2** | Colour-vision safe — deuteranopia | Same as D1 with deuteranopia filter. | Same criterion as D1. |
| **D3** | Colour-vision safe — tritanopia | Same as D1 with tritanopia filter. | Same criterion as D1. |
| **D4** | High-contrast / forced-colours mode | Enable OS high-contrast mode and reload the fight. | Bar, phase markers, and text remain visible and distinguishable. |
| **E1** | Responsive layout — narrow viewport | Resize browser to 360 px width. | Bar, name, and phase cues remain fully visible; no horizontal overflow or z-index occlusion. |
| **E2** | Responsive layout — ultra-wide viewport | Resize browser to ≥ 2560 px width. | Bar does not stretch to an absurd length; layout stays centred or proportionally capped. |
| **E3** | Device pixel ratio | Test on 1× and 2× (or 3×) DPR screens. | Bar art and text render crisply; no blurring of phase boundary lines. |

---

## 3 · Edge Cases to Verify

- **Rapid phase skip:** Boss takes a single massive hit that skips one or more
  phase thresholds. Verify all skipped phase cues either fire in sequence or
  the bar jumps cleanly to the correct phase state.
- **Boss heal / shield:** If any boss can regain HP or gain a shield overlay,
  verify the bar visually distinguishes shield from health and does not
  re-trigger a phase cue when HP climbs back above a threshold.
- **Simultaneous bosses:** If the game ever spawns more than one boss at once,
  verify each bar is independently legible and they do not overlap.
- **Network latency (co-op):** Simulate 200 ms+ round-trip; confirm the bar
  does not flicker or show negative HP during reconciliation.
- **Zero-HP moment:** Confirm the bar reaches exactly zero (or empty) on boss
  defeat with no visual overshoot into negative values.
- **Browser tab backgrounding:** If the fight continues while the tab is
  hidden, verify the bar state is correct when the tab regains focus.

---

## 4 · Transfer Notes for Primary Lane

1. **This checklist is a proposal.** Adapt check IDs and thresholds once the
   actual boss health bar implementation details are known.
2. Phase thresholds listed (75 / 50 / 25 %) are placeholders — replace with
   real values per boss design doc.
3. Co-op scaling formula should be referenced from the authoritative game-data
   source; do not hard-code expected values in the test.
4. Colour-vision simulations can be performed with browser DevTools (e.g.
   Chromium's "Emulate vision deficiencies" in Rendering tab) or equivalent
   tooling.
5. ARIA / screen-reader checks (B3) may be deferred if the project has a
   separate accessibility audit track, but should not be forgotten.
6. Any automated screenshot-diff tests derived from this checklist should
   tolerate anti-aliasing differences across GPU drivers.

---

*Document generated as a verification proposal. Review and revise once
implementation specifics are available.*
