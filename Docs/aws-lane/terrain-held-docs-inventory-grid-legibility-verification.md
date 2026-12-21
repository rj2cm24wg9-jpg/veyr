# Inventory & Hotbar Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing below is implemented or guaranteed.**
> This document lists checks to perform, not existing behaviour.
> Veyrmarch context: browser action RPG, terrain/mining/boss gameplay, co-op up to 4 players.

---

## 1 · Purpose

Inventory and hotbar UI must remain readable across a wide range of browser
viewports, device pixel ratios, and gameplay states (solo through 4-player
co-op). This checklist covers item icons, stack-count labels, tier-colour
coding, small-viewport scaling, and overflow behaviour that should be verified
before the feature is considered shippable.

---

## 2 · Legibility Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Icon clarity at 1× DPR** | Open inventory on a 1920×1080 display at 100 % browser zoom. | Every item icon should be distinguishable from its neighbours without hovering. |
| 2.2 | **Icon clarity at ≥ 2× DPR** | Repeat 2.1 on a HiDPI / Retina display or emulated 2× device. | Icons should not appear blurry or show sub-pixel artefacts. |
| 2.3 | **Stack-count digit legibility** | Place stacks of 1, 9, 99, 999, and 9 999 (if allowed) in inventory. | Count text should be fully visible, not clipped, and contrast ratio ≥ 4.5:1 against its background. |
| 2.4 | **Stack-count position** | Resize window from 1920 px wide down to 360 px wide. | Count label should stay anchored to its slot corner and never overlap the icon centre. |
| 2.5 | **Tier-colour distinctness** | Display one item of every proposed tier side-by-side. | Each tier border/glow should be visually distinct under both light and dark OS themes. |
| 2.6 | **Tier-colour accessibility** | Apply a deuteranopia simulation filter to the tier display. | Tiers should still be distinguishable by brightness or iconography, not colour alone. |
| 2.7 | **Hotbar slot count at 360 px viewport** | Set viewport to 360×640. | All hotbar slots should be visible or reachable via a single scroll/swipe; no slot should be hidden without indication. |
| 2.8 | **Hotbar slot count at 1920 px viewport** | Set viewport to 1920×1080. | Hotbar should not stretch to fill the full width; slots should remain a comfortable tap/click target. |
| 2.9 | **Inventory grid at minimum viewport** | Set viewport to 360×640 and open full inventory. | Grid should scroll vertically; no horizontal overflow or clipping of slot borders. |
| 2.10 | **Inventory grid at ultra-wide viewport** | Set viewport to 3440×1440. | Grid should remain centred or left-aligned per design; slots should not scale to an excessively large size. |
| 2.11 | **Overflow indicator** | Fill inventory to capacity, then attempt to pick up another item. | A clear visual cue (e.g., flash, shake, message) should indicate the inventory is full. |
| 2.12 | **Tooltip readability** | Hover/long-press an item at 360 px and at 1920 px viewports. | Tooltip should not overflow the viewport and text should be ≥ 12 px effective size. |
| 2.13 | **Co-op trade/loot overlay** | In a 4-player session, open inventory while loot popups appear. | Inventory content should not be obscured by loot notifications. |
| 2.14 | **Font scaling (browser)** | Set browser default font size to "Very Large" / 24 px. | Stack counts and labels should reflow or cap gracefully; no overlapping text. |
| 2.15 | **Animation performance** | Open and close inventory 20 times rapidly on a low-end device profile. | No dropped frames below 30 fps; no layout thrashing visible in a performance trace. |

---

## 3 · Edge Cases to Verify

- **Empty inventory**: Grid should render correctly with zero items; no ghost icons or broken borders.
- **Single item**: Stack count should read "1" or be hidden, per design decision (to be confirmed).
- **Max stack split**: If stack splitting is supported, verify both halves display correct counts immediately.
- **Drag-and-drop at small viewport**: Dragged icon should not escape the visible area or cause page scroll.
- **Rapid pickup during boss fight**: Items acquired in quick succession should queue into slots without visual glitches.
- **Mixed-tier full row**: A row containing items of every tier should not have adjacent tier glows blending into each other.
- **Locale / text length**: If item names are shown in slots, verify with longest expected localised string.
- **Offline / reconnect**: Inventory state should re-render correctly after a network reconnect in co-op.

---

## 4 · Transfer Notes for Primary Lane

1. **No implementation assumptions** — this checklist does not prescribe specific CSS, canvas, or framework solutions.
2. **Tier colour palette** — should be defined in the design system before checks 2.5 and 2.6 can run.
3. **Stack limit** — the maximum stack size must be decided before check 2.3 upper-bound values are final.
4. **Viewport breakpoints** — 360 px and 1920 px are suggested test bounds; adjust if the project defines different breakpoints.
5. **Accessibility standard** — checks reference WCAG 2.1 AA contrast ratios; confirm this is the target level.
6. **Co-op HUD layout** — check 2.13 depends on the loot-notification design, which may be in a separate lane.
7. **Performance budget** — check 2.15 threshold of 30 fps is a placeholder; replace with the project's agreed budget.

---

*End of checklist.*
