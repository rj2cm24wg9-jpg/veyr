# Waypoint & Marker Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists checks to *verify*, not facts about the current build.

---

## Purpose

Veyrmarch places waypoints and markers across varied terrain (overworld, mines,
boss arenas) in sessions of up to 4 co-op players. This checklist covers the
legibility concerns that matter most:

1. **Distance readouts** — can every player read how far a marker is?
2. **Terrain occlusion** — do hills, walls, or geometry hide markers that should
   remain visible?
3. **Underground / mine-layer markers** — are sub-surface waypoints
   distinguishable from surface ones?
4. **Colour-vision safe cues** — can players with common colour-vision
   deficiencies still parse every marker?

Use this checklist during QA passes and before milestone sign-off.

---

## Checks

| # | Check | How to verify | Pass criterion |
|---|-------|---------------|----------------|
| 1 | **Distance text renders at all zoom levels** | Place a waypoint, then scroll through every supported camera zoom step. | Distance readout remains readable (not clipped, not overlapping other HUD) at each step. |
| 2 | **Distance value updates in real time** | Walk toward and away from a waypoint while watching the readout. | Value changes smoothly with no stale or flickering numbers. |
| 3 | **Unit formatting** | Move to distances < 1 m, ~50 m, > 1 km from a waypoint. | Verify that the displayed unit switches appropriately (m / km or game-unit equivalent) and rounds sensibly. |
| 4 | **Marker visible through terrain** | Stand behind a hill or large rock relative to a waypoint. | An occluded-state indicator (e.g. silhouette, edge-pinned icon, or see-through outline) should appear so the marker is never fully invisible. |
| 5 | **Marker does not bleed through terrain it should not** | Place a surface waypoint and view from inside a mine directly below it. | Surface marker should not render inside the mine viewport. |
| 6 | **Underground marker icon differs from surface** | Place one waypoint on the surface and one in a mine at roughly the same map coordinates. | The two markers should be visually distinct (icon shape, badge, or depth indicator). |
| 7 | **Underground depth hint** | View a mine-layer waypoint from a different vertical level. | A depth/direction hint (e.g. arrow up/down) should indicate whether the target is above or below the player. |
| 8 | **Co-op: each player's marker set is distinguishable** | In a 4-player session, have every player place a personal waypoint in the same area. | Each player's marker should carry a unique, identifiable cue (shape, pattern, or label — not colour alone). |
| 9 | **Deuteranopia safe** | Apply a deuteranopia simulation filter (or use built-in accessibility preview if available) and view all marker types. | Every marker remains distinguishable from every other marker and from the background. |
| 10 | **Protanopia safe** | Repeat check 9 with a protanopia simulation. | Same criterion as check 9. |
| 11 | **Tritanopia safe** | Repeat check 9 with a tritanopia simulation. | Same criterion as check 9. |
| 12 | **Monochromacy safe** | Repeat check 9 with a full greyscale simulation. | Markers are still distinguishable by shape, pattern, or label. |
| 13 | **High-contrast / low-contrast backgrounds** | Place markers on snow, lava, dark cave walls, and bright sand. | Marker outlines or backdrops should keep text and icons legible against every background type. |
| 14 | **Marker stacking / clustering** | Place 4+ waypoints within a small radius. | Markers should de-cluster, fan out, or show a count badge — not pile into an unreadable mass. |
| 15 | **Screen-edge pinning** | Rotate the camera until a waypoint is off-screen. | An edge-pinned indicator should appear on the nearest screen border pointing toward the waypoint. |
| 16 | **Boss arena markers** | Enter a boss encounter with active waypoints outside the arena. | Non-relevant waypoints should dim or hide; any arena-specific markers should be clearly legible during visual effects (particles, screen shake). |
| 17 | **Minimap / full-map agreement** | Compare marker positions on the minimap, the full map, and the 3-D world. | Positions should be consistent across all three views. |
| 18 | **Text scaling with UI scale setting** | If a UI-scale option exists, test at minimum and maximum values. | Distance readout and marker labels should scale proportionally without truncation. |

---

## Edge Cases

- **Waypoint placed exactly on a terrain seam or chunk boundary** — verify the
  marker does not jitter between two positions.
- **Waypoint placed at the world height ceiling or floor** — verify the depth
  hint and distance readout still behave correctly.
- **Rapid waypoint creation / deletion by multiple co-op players** — verify no
  ghost markers persist after deletion.
- **Player disconnects while owning waypoints** — verify orphaned markers are
  handled (hidden, greyed out, or removed) gracefully.
- **Extremely long distance** (opposite corners of the map) — verify the
  distance readout does not overflow its text container.
- **Marker placed inside destructible terrain that is later mined away** —
  verify the marker transitions from underground to surface state if the
  terrain above it is removed.

---

## Transfer Notes for Primary Lane

1. This checklist should be reviewed alongside the terrain-rendering and
   mining-system lanes, since marker occlusion depends on how terrain depth
   layers are managed.
2. Colour-vision checks (9–12) may require a shared set of simulation
   screenshots attached to the QA ticket so reviewers without filters can
   still audit.
3. Any new marker type added in future lanes (e.g. loot beacons, ping
   markers) should be re-verified against this same table.
4. If an accessibility-settings menu is introduced, add a check that any
   "high-visibility markers" toggle applies to every marker category listed
   here.

---

*End of checklist.*
