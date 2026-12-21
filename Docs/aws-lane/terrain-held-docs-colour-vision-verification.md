# Colour-Vision Accessibility for Terrain / Mining Cues — Verification Document

**Status:** PROPOSAL — not yet verified or approved.

**Lane:** aws-lane / terrain-held-docs
**Author:** (aws-lane contributor)
**Date:** 2026-12-21

---

## 1. Scope

This document covers the verification of colour-vision accessibility within
Veyrmarch terrain and storyline support, specifically:

- Ore, vein, and material distinction in mining/terrain cues.
- Whether every colour-coded cue has a redundant non-colour indicator
  (icon, pattern, label, or shape).
- Compliance with WCAG 1.4.1 (Use of Colour) as a design target.

### Out of scope

- Game code changes (none proposed here; this is documentation only).
- Changes to existing entity IDs, save formats, or the strict 15-boss
  progression order (Stevie remains the final and hardest boss).
- Any network or deployment infrastructure.

---

## 2. Current-State Checks

The items below must be verified against the live asset set. Where
verification has not yet occurred, the item is marked **[UNVERIFIED]**.

| # | Area | Check | Status |
|---|------|-------|--------|
| 2.1 | Ore nodes (overworld) | Each ore type uses a unique silhouette or icon in addition to colour. | **[UNVERIFIED]** |
| 2.2 | Vein highlights (mining UI) | Vein outlines employ distinct dash/dot patterns, not colour alone. | **[UNVERIFIED]** |
| 2.3 | Material rarity tier badges | Tier is communicated by badge shape (circle, diamond, star, etc.) as well as colour. | **[UNVERIFIED]** |
| 2.4 | Terrain biome tinting | Biome boundaries are indicated by texture change or border pattern, not solely by hue shift. | **[UNVERIFIED]** |
| 2.5 | Minimap ore markers | Markers use distinguishable glyphs per material type. | **[UNVERIFIED]** |
| 2.6 | Tooltip / label fallback | Hovering or interacting with any colour-coded element surfaces a text label naming the material. | **[UNVERIFIED]** |
| 2.7 | Colour-blind simulation pass | Assets have been reviewed under simulated protanopia, deuteranopia, and tritanopia conditions. | **[UNVERIFIED]** |
| 2.8 | High-contrast mode | An optional high-contrast palette exists that maximises luminance differences between material types. | **[UNVERIFIED]** |
| 2.9 | Boss-area terrain cues | Terrain cues in all 15 boss arenas (including Stevie's final arena) follow the same redundancy rules. | **[UNVERIFIED]** |
| 2.10 | Save/ID integrity | No existing IDs or save structures are altered by any proposed accessibility overlay. | **[UNVERIFIED]** |

---

## 3. Risks

1. **Silent colour-only cues** — If any ore or vein type relies on colour
   as its sole distinguishing feature, colour-blind players may mine the
   wrong material or miss rare veins entirely.
2. **Icon clutter** — Adding redundant icons/patterns could reduce
   readability for sighted players if not carefully sized and placed.
3. **Consistency drift** — New terrain assets added in future lanes may
   not follow the accessibility pattern unless the checklist is enforced
   at asset-review time.
4. **Performance** — Additional pattern overlays on terrain tiles could
   affect rendering budgets on lower-spec targets. Must be profiled.
5. **Save compatibility** — Any overlay or accessibility metadata must be
   stored separately from core save data to avoid breaking existing saves.

---

## 4. Verification Checklist

Each item must be marked **PASS** or **FAIL** with the verifier's initials
and date. A single FAIL blocks approval of this proposal.

| # | Criterion | Pass/Fail | Verified by | Date |
|---|-----------|-----------|-------------|------|
| 4.1 | Every ore node sprite contains a unique interior glyph or silhouette that is legible at 1× and 2× zoom. | | | |
| 4.2 | Vein highlight patterns are distinguishable when rendered in greyscale (convert screenshot to luminance-only and confirm). | | | |
| 4.3 | Material rarity badges differ in shape; shape alone is sufficient to identify tier without colour. | | | |
| 4.4 | Biome boundaries remain visible after applying a simulated deuteranopia filter to a full-screen capture. | | | |
| 4.5 | Minimap glyphs for each material type are identifiable at the minimap's minimum display size. | | | |
| 4.6 | Text labels appear on hover/interact for every colour-coded terrain and mining element. Labels use the canonical material name from the data files. | | | |
| 4.7 | Simulated protanopia, deuteranopia, and tritanopia screenshots of each boss arena (all 15, Stevie last) show no information loss. | | | |
| 4.8 | High-contrast mode, when toggled, replaces the default palette and maintains a minimum luminance ratio of 3:1 between adjacent material types. | | | |
| 4.9 | Enabling accessibility overlays does not alter any entity ID, save payload, or boss-order data. Confirmed by loading a pre-existing save with overlays on and off. | | | |
| 4.10 | Frame-time profiling with all overlays active shows no regression greater than 5 % on the target minimum-spec hardware. | | | |
| 4.11 | Asset naming conventions include an accessibility-review tag so future terrain assets are flagged for this checklist automatically. | | | |
| 4.12 | The strict 15-boss order is preserved in all test saves; Stevie is confirmed as boss 15 (final, hardest). | | | |

---

## 5. Handover Notes for Devin / Main Lane

- **No code merges** arise from this document. It is a verification
  framework only.
- Once every row in Section 4 is marked PASS, the document should be
  moved from `aws-lane` into the main lane's `Docs/verified/` directory
  with the status changed from PROPOSAL to VERIFIED.
- Any FAIL items must have a linked remediation ticket before handover.
- Devin should confirm that the checklist template is added to the
  standard asset-review process so new terrain content is checked
  against these criteria before merge.
- Existing IDs, save structures, and the 15-boss progression
  (Stevie final/hardest) must remain untouched — re-confirm on
  handover.

---

*End of document.*
