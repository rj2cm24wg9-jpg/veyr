# Terrain Contour Map — Support Document

**Status:** PROPOSAL — nothing described here is implemented.
**Lane:** AWS / Primary Terrain (destructible terrain, excavation, caves)
**Audience:** Engineering, Design, QA

---

## 1. Purpose

This document proposes a contour/depth map overlay that would visualise
player-excavated terrain in the dark-medieval browser RPG. The map would give
players a readable cross-section of the underground world: how deep they have
dug, where cave voids exist, and which regions are structurally protected.

---

## 2. Proposed Map Layers

Each layer would render independently and could be toggled by the player.

| Layer | Description | Suggested Visual |
|---|---|---|
| **Surface Height** | Topographic contour of the original ground level | Thin contour lines, 1-unit intervals |
| **Excavated Depth** | Heat-style fill showing how far below surface the player has dug | Sequential colour ramp (light → dark) |
| **Protected Anchors** | Structural anchor points that would resist excavation | Hatched overlay pattern |
| **Cave Voids** | Naturally generated or player-created open cavities | Distinct bounded regions with dashed border |

**PROPOSAL:** Surface Height and Excavated Depth would be mandatory defaults;
Protected Anchors and Cave Voids would be opt-in toggles.

---

## 3. Colour Palette — Colour-Blind Safety

**PROPOSAL:** All fills would use a palette safe for deuteranopia,
protanopia, and tritanopia. Recommended approach:

- Use a single-hue sequential ramp (cream → deep brown) for Excavated Depth
  so the layer never relies on red-green contrast.
- Protected Anchors would use a diagonal-line hatch rather than colour alone.
- Cave Voids would combine a desaturated blue fill with a dashed border.
- Contour lines would be rendered in off-white with a thin dark outline for
  contrast against any background.

**PROPOSAL:** Provide a high-contrast alternative theme that replaces all
fills with patterned textures for full monochrome readability.

---

## 4. Update Cadence and Chunk Invalidation

**PROPOSAL:** The contour map would operate on a chunk-based tile grid
(suggested 32 × 32 world-units per chunk).

- **Dirty flag model** — when any voxel in a chunk changes, that chunk is
  marked dirty. Only dirty chunks would be re-rasterised.
- **Throttled refresh** — dirty chunks would be re-rendered at most once per
  500 ms to avoid frame-budget spikes during rapid excavation.
- **Off-screen deprioritisation** — chunks outside the current viewport would
  be queued at low priority and processed during idle frames.

**PROPOSAL:** A chunk version counter would be stored alongside terrain data
so the client can skip re-draws when the server confirms no change.

---

## 5. Performance Budget — Mobile

**PROPOSAL:** The contour overlay would target the following budget on a
mid-range mobile device (circa 2024 mid-tier SoC):

| Metric | Target |
|---|---|
| Overlay draw time per frame | ≤ 2 ms |
| Peak texture memory for visible chunks | ≤ 8 MB |
| Chunk re-raster cost (single chunk) | ≤ 4 ms |
| Maximum simultaneous dirty chunk renders per frame | 2 |

**PROPOSAL:** If the frame budget is exceeded for three consecutive frames,
the overlay would automatically reduce to contour-lines-only mode until the
budget recovers.

---

## 6. Multiplayer Visibility Rules

**PROPOSAL:** Contour data would respect fog-of-war and party permissions:

- A player would only see Excavated Depth data for regions they or their
  party members have personally revealed.
- Cave Voids discovered by other players would remain hidden until the
  current player's excavation intersects or a party member shares vision.
- Protected Anchors would always be visible within revealed regions so
  players can plan excavation routes.

**PROPOSAL:** A server-authoritative visibility mask per player would be
maintained. The client would never receive contour data for unrevealed chunks.

---

## 7. Persistence

**PROPOSAL:** Contour map state would be derived entirely from persisted
terrain data — no separate contour-specific storage.

- Terrain chunks would be stored in the existing world-save format.
- The per-player visibility mask would be persisted as a compact bitfield
  (one bit per chunk) in the player profile record.
- On reconnect, the client would rebuild the contour overlay from the
  terrain snapshot plus the visibility mask provided by the server.

**PROPOSAL:** Visibility masks would be compressed with run-length encoding
before storage to minimise profile record size.

---

## 8. Acceptance Tests

All tests below assume the features described in this document are
implemented. None of these tests are currently runnable.

| # | Test | Expected Outcome |
|---|---|---|
| T1 | Player excavates a single block; contour map is open | Excavated Depth layer updates within 500 ms showing new depth value |
| T2 | Player toggles Cave Voids layer off and on | Void regions disappear and reappear without affecting other layers |
| T3 | Render overlay on reference mobile device under load | Overlay draw time stays ≤ 2 ms for 60 consecutive seconds |
| T4 | Colour-blind simulation (deuteranopia filter) applied to screenshot | All four layers remain distinguishable |
| T5 | Player A excavates; Player B (non-party) opens contour map | Player B does not see Player A's excavated region |
| T6 | Player disconnects and reconnects | Contour map restores to pre-disconnect state within one chunk refresh cycle |
| T7 | 50 chunks dirtied simultaneously on mobile | No more than 2 chunks re-raster per frame; overlay degrades gracefully |
| T8 | High-contrast theme enabled | All layers readable in greyscale screenshot |
| T9 | Protected Anchor region excavated by player | Excavation is blocked; anchor hatch remains; depth layer unchanged |
| T10 | Party member reveals cave void; player opens map | Void appears on player's contour map within next server tick |

---

*This document is a PROPOSAL. All recommendations require review and
approval before implementation begins.*
