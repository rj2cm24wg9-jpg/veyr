# Underground Depth Indicator — Legibility Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the depth indicator is in place.
> Game: *Veyrmarch* (browser action RPG, terrain/mining/boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

When a player mines underground, a depth indicator should communicate:

- Which of the five underground layers the player currently occupies.
- The numeric depth in whatever unit the design settles on.
- Transitions between layers (visual and textual feedback).

This checklist covers **legibility only** — can the player read and understand the indicator under normal and adverse conditions?

---

## 2 · Definitions (proposed, verify against design)

| Term | Assumed meaning |
|------|-----------------|
| **Layer 1 – 5** | The five discrete underground layers, shallowest to deepest. |
| **Depth readout** | Numeric value shown to the player (e.g. "−42 m"). |
| **Layer label** | Text or icon identifying the current layer by name or number. |
| **Transition** | The moment the player crosses a layer boundary. |
| **Small viewport** | Any resolution ≤ 1024 × 768 or equivalent mobile portrait width. |

---

## 3 · Verification Checks

| # | Check | How to verify | Pass criterion |
|---|-------|---------------|----------------|
| 1 | **Readout visible on default HUD** | Enter each of the five layers; screenshot the HUD. | Depth number and layer label are fully visible without overlapping other HUD elements. |
| 2 | **Font size at small viewport** | Resize browser to 1024 × 768 and to 360 × 800. Descend to Layer 3. | Readout text remains ≥ 12 px effective size or scales proportionally; no truncation. |
| 3 | **Contrast against every layer background** | Capture the indicator over each layer's dominant background palette. | WCAG AA contrast ratio (≥ 4.5 : 1) between text and background or backing panel. |
| 4 | **Unit label present** | Read the depth readout at any depth. | A unit abbreviation (m, ft, or game-specific unit) is displayed next to the number. |
| 5 | **Layer transition feedback** | Cross each of the four layer boundaries (1→2, 2→3, 3→4, 4→5) in both directions. | Indicator updates within one frame of crossing; optional flash/animation does not obscure the readout. |
| 6 | **Correct layer identity** | Compare displayed layer label to expected layer at known depth values. | Label matches the design-specified layer for that depth range in all five layers. |
| 7 | **Depth value updates smoothly** | Mine downward continuously; watch the number. | Value increments without jumps, flicker, or displaying stale data. |
| 8 | **Readout during boss encounters** | Trigger an underground boss in Layer 4 or 5; check indicator. | Indicator remains legible and is not hidden by boss health bar or effects. |
| 9 | **Co-op: per-player accuracy** | In a 4-player session, place players in different layers. | Each client shows the correct depth and layer for its own player. |
| 10 | **Co-op: spectate / follow cam** | If spectating a teammate underground, check the indicator. | Indicator reflects the observed player's depth, not the spectator's last position. |
| 11 | **Rapid ascent / descent** | Use any fast-travel or fall mechanic to skip multiple layers quickly. | Readout and layer label keep pace; no lingering intermediate values. |
| 12 | **Surface boundary** | Ascend from Layer 1 to the surface. | Indicator either hides gracefully or shows a surface/zero-depth state; no negative-layer display. |
| 13 | **Localisation length** | Switch client language to a long-string locale (e.g. German). | Layer name and unit do not overflow or clip their container. |
| 14 | **Colour-blind friendliness** | If layer transitions use colour coding, view with deuteranopia and protanopia simulation. | Layers remain distinguishable by label, icon, or pattern — not colour alone. |

---

## 4 · Edge Cases to Explore

- **Exact boundary depth**: Player stands precisely on a layer boundary. Verify the indicator does not oscillate between two layer labels.
- **Alt-tab / focus loss during transition**: Regain focus mid-layer-change; confirm the indicator shows the correct current state.
- **Extreme depth (Layer 5 floor)**: If a maximum depth exists, verify the readout does not overflow its container with large numbers.
- **Zero-player-input idle underground**: Indicator should remain static and legible when the player is AFK at depth.
- **HUD scale setting (if any)**: If a UI-scale option is provided, test the indicator at minimum and maximum scale values.

---

## 5 · Transfer Notes for Primary Lane

1. This checklist should be validated against the final underground-layer design document once available.
2. Specific depth ranges per layer are intentionally omitted — fill in from the authoritative source.
3. Any automated screenshot or contrast-ratio tooling the lane already uses should be applied to checks 2, 3, and 13.
4. If the depth indicator design changes (e.g. from numeric to progress-bar), revisit checks 1, 4, 7, and 11.
5. Co-op checks (9, 10) require a multiplayer test environment with at least two clients.

---

*Checklist version: draft-1 · Last touched: 2026-12-21 · Author: (proposal, not yet reviewed)*
