# W10 Terrain Fill-Material Options — Support & Handover

**Status:** PROPOSAL
**Slice owner:** Devin (W10 placement/terraforming)
**Last updated:** 2026-12-20

---

## 1. Context

W10 introduces player-placed terrain fills during placement and terraforming.
Players spend mined materials to raise or level ground. This document defines
candidate fill materials, tier gating, cost curves, spoil reuse, protected
anchors, co-op synchronisation concerns, and acceptance criteria. It is written
for handover to the Devin W10 owner and does not itself change game code.

---

## 2. Candidate Fill Materials by Tier

Tiers are grounded in the ore tier values already defined in `mining.ts`.

| Tier | Material ID       | Fill Volume (1 unit) | Visual | Notes |
|------|-------------------|----------------------|--------|-------|
| 2    | `mat_stone`       | 1 block              | Grey rubble | Baseline fill; cheapest, most abundant |
| 2    | `mat_copper`      | 1 block              | Green-tinged earth | Same tier as stone |
| 2    | `mat_tin`         | 1 block              | Pale packed earth | Deep ore, same tier |
| 3    | `mat_coal`        | 2 blocks             | Dark loam | Higher yield per unit |
| 4    | `mat_iron`        | 2 blocks             | Rust-brown packed fill | Mid-game staple |
| 4    | `mat_silver`      | 3 blocks             | Bright compacted fill | Premium mid-tier |
| 4    | `mat_gold`        | 3 blocks             | Gilded packed earth | Cosmetic prestige option |
| 6    | `mat_black_iron`  | 4 blocks             | Dark blue-grey fill | Late-game efficiency |
| 7    | `mat_grave_iron`  | 5 blocks             | Violet-tinged stone | End-game; highest ratio |

**PROPOSAL:** Gems (`gem_amethyst`, `gem_sapphire`, `gem_ruby`) are excluded
from fill use. They serve crafting sinks only and should never be consumed as
terrain bulk. No filler-only items are introduced; every material listed above
already exists in the item table.

---

## 3. Cost Curve

**PROPOSAL:** Fill cost per block = `ceil(3 / volume_ratio)` units of the
chosen material, where `volume_ratio` is the "Fill Volume" column above.

| Material        | Units per block placed |
|-----------------|-----------------------|
| `mat_stone`     | 3                     |
| `mat_copper`    | 3                     |
| `mat_tin`       | 3                     |
| `mat_coal`      | 2                     |
| `mat_iron`      | 2                     |
| `mat_silver`    | 1                     |
| `mat_gold`      | 1                     |
| `mat_black_iron`| 1                     |
| `mat_grave_iron`| 1                     |

This keeps stone as the workhorse fill and rewards players who mine rarer ores
with fewer units spent per block.

---

## 4. Spoil Reuse

When terrain is dug away (flattened, trenched), the system produces **spoil**.
Spoil is untyped; it returns as `mat_stone` at a 1:1 block-to-unit ratio
regardless of what was originally placed. This avoids material duplication
exploits and keeps the save format simple (no per-block material tag stored).

**PROPOSAL:** Spoil is credited immediately to inventory. If inventory is full,
spoil drops as a pickup entity at the player's feet, despawning after 120 s.

---

## 5. Protected Anchors

Certain world positions must never be filled or overwritten by player terrain:

- Boss-arena trigger volumes (all 15 bosses, strict order, Stevie final — untouched).
- Mine entrance at `(111, 60)` and the procedural mine corridor.
- Seam positions referenced by their existing `id` fields (`seam_*` and `v_*`).
- Zone-transition portals and NPC spawn roots.

**PROPOSAL:** A fill request that overlaps a protected anchor is silently
rejected with a HUD toast: *"The ground here cannot be reshaped."* No partial
placement occurs.

---

## 6. Co-op Sync Implications

Fill state is local to the placing player's codex in single-player (mirrors
how broken veins are stored today via the `broken()` helper and the `mg`
array). In co-op sessions:

- **PROPOSAL:** The host is authoritative for terrain fills. Guests send a
  `fill_request` message; the host validates material cost, anchor protection,
  and inventory, then broadcasts a `fill_confirm` with the block coordinates.
- Undo/dig likewise routes through the host to prevent desync.
- Guests who disconnect retain no local fill state; rejoining re-fetches the
  host's terrain layer.
- Existing seam-respawn timing (`SEAM_RESPAWN_SECONDS = 150`) is unaffected;
  fills cannot cover an active or respawning seam.

---

## 7. Save / ID Preservation

- No existing item IDs, seam IDs (`seam_*`), or vein IDs (`v_*`) are renamed
  or removed.
- Fill data is stored in a new codex key `terrain_fills: [x, z, count][]`.
  Old saves that lack this key default to an empty array (no migration needed).
- The 15-boss progression order and Stevie-final constraint are read-only
  references for anchor protection; W10 does not modify boss data.

---

## 8. Transfer Notes for Devin (W10 Owner)

1. All tier numbers in Section 2 come from `ORES` in `mining.ts`. If ore tiers
   change upstream, update the volume table to match.
2. The protected-anchor list (Section 5) should be generated from `SEAMS`,
   `VEINS`, and a to-be-defined `BOSS_ARENAS` registry — not hard-coded coords.
3. Co-op message names (`fill_request`, `fill_confirm`) are proposals; align
   with whatever message bus the networking layer already uses.
4. Unit tests needed: cost deduction, spoil return, anchor rejection, co-op
   round-trip, empty-inventory drop behaviour.
5. No filler items: resist adding "dirt" or "sand" item IDs. Use `mat_stone`.

---

## 9. Acceptance Checks

- [ ] Player can place fill using any material from Section 2 at correct cost.
- [ ] Gems and non-listed items are rejected as fill input.
- [ ] Spoil always returns as `mat_stone` at 1:1 ratio.
- [ ] Fill on a protected anchor is rejected with toast; no block placed.
- [ ] Seam and vein IDs unchanged in save files after fill operations.
- [ ] Co-op: guest fill request round-trips through host; no desync on rejoin.
- [ ] Old saves without `terrain_fills` load without error.
- [ ] Boss order (15 bosses, Stevie final) is unmodified by any W10 change.
- [ ] No new item IDs introduced.
- [ ] Mine corridor pathing unobstructed after adjacent fills.
