# Compass Heading Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things *to verify*, not existing behaviour.
> Veyrmarch: browser action RPG · terrain / mining / boss gameplay · co-op up to 4 players.

---

## 1 · Purpose

The compass HUD element is the primary orientation aid across overworld, cave,
and underground biomes. This checklist covers legibility of cardinal markers,
objective pips, underground-specific behaviour, and colour-vision accessibility.
Every item should be verified against the actual build before being marked as
passing.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| **Cardinal markers** | | | |
| 2.1 | N / S / E / W glyphs render at correct headings | Rotate the camera 360° on flat terrain; compare glyph positions to world axes. | Each glyph appears within ±2° of its true heading. |
| 2.2 | Inter-cardinal ticks (NE, SE, SW, NW) are visually distinct from cardinals | Inspect at default and minimum HUD scale. | Inter-cardinal ticks are noticeably smaller or thinner than cardinal glyphs. |
| 2.3 | Cardinal text remains legible at all supported resolutions | Test at the lowest and highest supported viewport sizes. | Glyphs are not clipped, overlapping, or sub-pixel aliased. |
| 2.4 | North indicator has a unique accent (colour or shape) | Compare N glyph to S / E / W at a glance. | N is identifiable within ~0.5 s without reading the letter. |
| **Objective pips** | | | |
| 2.5 | Active-quest pip appears on the compass strip | Set a quest with a known world position; observe compass. | Pip is visible and points toward the objective. |
| 2.6 | Pip tracks objective bearing in real time during movement | Walk laterally while watching the pip. | Pip slides smoothly; no jitter or snap. |
| 2.7 | Multiple simultaneous pips are distinguishable | Activate two or more trackable objectives. | Each pip has a distinct icon or colour; no overlap at ≥15° separation. |
| 2.8 | Off-screen pips clamp to compass edges | Face away from all objectives. | Pips stack or compress at the strip edge rather than disappearing. |
| 2.9 | Distance indicator (if present) updates correctly | Walk toward and away from an objective. | Displayed distance changes monotonically in the correct direction. |
| **Cave / underground behaviour** | | | |
| 2.10 | Compass remains visible in cave biomes | Enter any cave; check HUD. | Compass strip renders with no missing elements. |
| 2.11 | Vertical-layer objective pips show depth hint | Track an objective on a different vertical level inside a mine. | Pip displays an up/down arrow or equivalent depth cue. |
| 2.12 | Compass does not display surface objectives when underground (or marks them clearly) | Enter a cave while a surface quest is active. | Surface pip is either hidden or visually muted / tagged as "surface". |
| 2.13 | Transition between surface and underground does not cause compass pop or flicker | Walk through a cave entrance repeatedly. | No single-frame artefacts, pip jumps, or heading resets. |
| **Colour-vision safe cues** | | | |
| 2.14 | Cardinal vs. inter-cardinal distinction does not rely solely on hue | View compass through a simulated deuteranopia filter. | Markers remain distinguishable by shape, size, or value contrast. |
| 2.15 | Objective pip colours pass WCAG AA contrast against the compass background | Sample pip and background colours; compute contrast ratio. | Ratio ≥ 3.0 : 1 for each pip colour. |
| 2.16 | Pips use secondary differentiators (icon shape, pattern, or label) | Inspect pips with a greyscale screenshot. | Every pip type is identifiable without colour information. |
| 2.17 | North accent is legible under protanopia, deuteranopia, and tritanopia simulations | Apply each CVD simulation filter and inspect. | North remains identifiable within ~0.5 s in all three modes. |
| 2.18 | If a colour-blind mode or palette option exists, compass elements update accordingly | Toggle any accessibility palette settings. | All compass colours change to the alternate palette without artefacts. |

---

## 3 · Edge Cases

- **Co-op pip density**: With 4 players each tracking different objectives, verify
  that the compass strip handles ≥8 simultaneous pips without becoming unreadable.
- **Rapid heading spin**: Spin the camera quickly (mouse flick / gamepad); confirm
  cardinal labels do not smear, duplicate, or lag behind the actual heading.
- **Minimap interaction**: If a minimap coexists with the compass, verify that
  heading data is consistent between both elements at all times.
- **Boss arena lock**: Some boss encounters may lock the camera or restrict
  movement; verify the compass still reflects the true player facing.
- **Zero-objective state**: With no active objectives, confirm the compass renders
  cleanly with no ghost pips or placeholder icons.
- **Extreme world-edge positions**: At map boundaries, verify cardinal markers
  still align to world axes and pips for distant objectives behave gracefully.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is **not** a test plan — it is a verification outline to be
   expanded with concrete reproduction steps once the compass implementation is
   available for testing.
2. Checks 2.14 – 2.18 (colour-vision) should be reviewed with the accessibility
   lane owner before sign-off.
3. Any cave/underground depth-pip behaviour (2.11 – 2.12) depends on the
   vertical-layer system; confirm that system's status before scheduling these
   checks.
4. Pass criteria assume default HUD scale and default keybindings unless
   otherwise noted.
5. All findings should be filed back to this document or its linked tracker
   before the checklist is considered complete.

---

*Document generated as a proposal — verify against the live build before treating
any item as confirmed.*
