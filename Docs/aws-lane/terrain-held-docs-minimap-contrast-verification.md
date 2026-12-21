# Minimap Contrast & Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.
> Game: **Veyrmarch** (browser action RPG — terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1  Purpose

The minimap must remain readable across every combination of terrain type,
underground depth layer, party size, and browser viewport size that Veyrmarch
supports. This checklist exists so QA (or an automated visual-regression pass)
can confirm that contrast and legibility meet a minimum bar before a build
ships.

**Guiding rule:** every distinct element on the minimap should be
distinguishable from its background and from every *other* element at a glance,
without requiring hover or zoom interaction.

---

## 2  Checks

### 2.1  Terrain Feature Contrast

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| T-1 | Each biome/terrain type renders with a visually distinct fill on the minimap | Open or generate a map containing every terrain type; screenshot the minimap and compare swatches | No two adjacent terrain types share a contrast ratio below 3 : 1 against each other |
| T-2 | Terrain borders/edges are visible | Pan the camera so a terrain boundary sits in the minimap centre | Border line (if any) is distinguishable from both adjacent fills |
| T-3 | Terrain remains legible under fog-of-war or unexplored shading | Reveal only part of the map; compare revealed vs unrevealed areas | Unrevealed area is clearly dimmed but terrain shapes are still hinted at (or fully hidden by design — either is acceptable if intentional) |
| T-4 | Resource nodes or points of interest are visible on terrain | Place or locate a resource node on each terrain type | Icon or marker contrasts with underlying terrain fill at ≥ 4.5 : 1 |

### 2.2  Party Markers (1–4 Players)

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| P-1 | Each player marker uses a unique colour or shape | Start a 4-player co-op session; inspect minimap | All four markers are immediately distinguishable |
| P-2 | Player markers contrast with every terrain type | Move each player onto each terrain type; screenshot | Marker-to-background contrast ≥ 4.5 : 1 on every terrain |
| P-3 | Markers do not overlap illegibly when players cluster | Stack all 4 players on the same tile | Individual markers remain identifiable (offset, outline, or stacking indicator) |
| P-4 | Local-player marker is emphasised over remote players | Compare own marker to allies' markers | Own marker is larger, brighter, or otherwise visually prioritised |

### 2.3  Underground / Depth Layers

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| U-1 | Active layer is visually dominant | Descend to an underground layer; inspect minimap | Current layer is fully opaque; other layers (if shown) are clearly receded |
| U-2 | Layer indicator or label is present | Switch between surface and underground layers | Minimap shows which depth the player is on (number, icon, or tint) |
| U-3 | Underground terrain palette differs from surface | Compare minimap colours at surface vs depth | Palettes are distinguishable; underground reads as underground |
| U-4 | Party markers on a different layer are de-emphasised or hidden | Place one player underground and one on surface | Marker for off-layer player is dimmed, ghosted, or removed — not full intensity |

### 2.4  Small / Narrow Viewports

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| V-1 | Minimap is legible at minimum supported resolution | Resize browser to the smallest supported width; inspect minimap | All terrain fills, markers, and icons remain distinguishable |
| V-2 | Minimap scales or repositions without clipping | Gradually reduce viewport from max to min | No minimap content is cut off or overlaps UI chrome |
| V-3 | Touch-target size (if applicable) is adequate | On a small viewport, attempt to interact with minimap (tap/click to ping, etc.) | Interactive areas are ≥ 24 × 24 CSS px or equivalent |
| V-4 | Text labels (if any) remain readable | Shrink viewport; check any minimap text | Font size does not drop below a readable threshold; text does not overlap other text |

---

## 3  Edge Cases

- **Colour-vision deficiency:** Verify checks P-1 and T-1 under simulated
  protanopia, deuteranopia, and tritanopia filters. Markers and terrain should
  still be distinguishable (or a palette-swap / symbol mode should be
  available to verify).
- **Maximum zoom-out:** If the minimap supports zoom, test at the most
  zoomed-out level — markers and terrain must not shrink below legibility.
- **Boss arenas:** Boss encounters may use unique terrain tiling. Repeat T-1
  through T-4 inside every boss arena.
- **Transition moments:** Entering or exiting a mine/underground area may
  trigger an animation. Confirm the minimap updates promptly and does not
  display stale layer data.
- **Single-player session:** Confirm that the minimap does not show ghost
  markers or empty party slots when playing solo.
- **Dynamic weather or lighting:** If the game applies weather overlays to the
  minimap, re-run T-1 and P-2 under each weather state.

---

## 4  Transfer Notes for Primary Lane

1. **This document is a proposal.** Adopt, modify, or reject any check as the
   minimap design solidifies.
2. Contrast ratios cited (3 : 1, 4.5 : 1) are borrowed from WCAG guidance as
   reasonable starting points — adjust to project-specific art direction.
3. Automated screenshot diffing can cover checks T-1, P-2, and V-1 if a
   reference image set is established.
4. Edge-case results should be logged alongside the main checklist so
   regressions are caught in future passes.
5. Any check that *intentionally* fails (e.g., "we hide terrain under fog
   completely") should be annotated with the design rationale so it is not
   re-filed as a bug.

---

*Checklist version: proposal-draft — not yet validated against a live build.*
