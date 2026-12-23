# W04 Support — Starter Region for Terrain-First Opening

**Lane:** AWS / Terrain Support
**Status:** PROPOSAL
**Audience:** Primary terrain-engine lane (transfer-ready)

---

## 1. Purpose

Define the requirements for the starter patch of terrain that greets a new
player, grounded in the existing data in `web/src/game/data/mining.ts`.
The patch must teach four core loops — dig, gather, craft, build — before the
player leaves the opening area.

---

## 2. Current-State Anchors (read-only reference)

| Symbol / constant | File | Relevance |
|---|---|---|
| `SEAMS` (zone `"over"`, ore `"stone"`) | `mining.ts` | Six stone seams are the first mineable resource; tier 2 (`ORES.stone.tier`). |
| `SEAMS` (zone `"over"`, ore `"copper"`) | `mining.ts` | Five copper seams sit near the quarry; also tier 2. |
| `SEAMS` (zone `"over"`, ore `"tin"`) | `mining.ts` | Two tin seams at the quarry edge; tier 2 deep ore. |
| `ORES.stone` | `mining.ts` | `tier: 2, hits: 3, yield: 3, item: "mat_stone"`. Lowest hit-count ore. |
| `ORES.copper` | `mining.ts` | `tier: 2, hits: 4, yield: 3, item: "mat_copper"`. |
| `seamDamage(ore, pickTier)` | `mining.ts` | Returns 0 when `pickTier < ORES[ore].tier`; gates all mining behind a tier-2 pick. |
| `seamDrops(ore, pickTier)` | `mining.ts` | Stone yields only `mat_stone`; copper yields `mat_copper` + 1 `mat_stone`. |
| `SEAM_RESPAWN_SECONDS` | `mining.ts` | 150 s — seams are renewable; starter terrain must not hide them behind one-time walls. |
| `SEAM_REACH` | `mining.ts` | 3 m — player must stand within 3 m; terrain must leave walkable ground beside every seam. |
| `pickFor(tier)` | `mining.ts` | Returns the lowest-tier, non-soulbound pick for a given ore tier. Starter loop must let the player obtain whatever `pickFor(2)` resolves to. |
| `VEINS[0]` (`"v_over_quarry"`) | `mining.ts` | Tier-2 vein in zone `"over"` at the quarry; rewards `mat_copper`, `mat_coal`, crowns. First one-time breakable wall. |
| `veinRefusal(v, pickTier)` | `mining.ts` | Gives contextual refusal text; starter terrain should ensure the player encounters this message before they own a pick. |
| `MINE_ENTRANCE` | `mining.ts` | `{ x: 111, z: 60 }` — the Lanternvein Mine mouth sits in zone `"kingdom"`, outside the starter patch. |
| `zoneBand("over")` | `mining.ts` | Returns `{ lo: 2, hi: 2, ores: ["stone","copper","tin"] }` — the entire Overland band is tier 2. |

---

## 3. What the Starter Patch Must Teach

### 3a. Dig

- The player's first interaction with terrain is breaking a stone seam.
- `ORES.stone.hits` is 3 — the quickest feedback loop. Terrain must place at
  least one stone seam within line-of-sight of the spawn point.
- PROPOSAL: the terrain mesh around the `"over"` stone seam positions must
  present a visible rock face with `SEAM_REACH` (3 m) of clear, flat ground
  in front of it. The `face` boolean on each `Seam` already indicates wall
  orientation; honour it.

### 3b. Gather

- After the first dig the player receives `mat_stone` (3 units per
  `ORES.stone.yield`).
- Copper seams are co-located in the quarry cluster; `seamDrops` for copper
  also awards 1 `mat_stone`, reinforcing the gather loop.
- PROPOSAL: terrain should visually distinguish stone seams (colour
  `0xc6bdb1`) from copper seams (`0x56c79a`) and tin seams (`0xc9cfd4`) using
  the `ORES[ore].color` values as tint anchors for the rock-face material.

### 3c. Craft

- The player must craft the item returned by `pickFor(2)` (a stone pick)
  before any seam can be damaged (`seamDamage` returns 0 when `pickTier < 2`).
- PROPOSAL: a crafting station or anvil marker should exist on the starter
  terrain between spawn and the first seam cluster, so the player is guided
  to craft before they reach the seams.

### 3d. Build

- With `mat_stone` in hand the player should place a simple structure.
- PROPOSAL: terrain should include a foundation footprint (flat, cleared
  ground) adjacent to the quarry that signals "build here" without blocking
  seam access or the `SEAM_REACH` radius of any seam.

---

## 4. Protected-Anchors Interplay

The starter patch must not move or occlude the following data-driven anchors:

| Anchor | Constraint |
|---|---|
| Every `Seam` in `SEAMS` where `zone === "over"` | Terrain surface at `(x, z)` must be walkable; if `face === true` the seam is on a vertical wall and the terrain must provide that wall. |
| `VEINS[0]` (`"v_over_quarry"`) | Breakable-wall vein at the quarry. Terrain must render a sealed rock face here; `veinRefusal` text implies the wall is visible before the player owns a pick. |
| `SEAM_REACH` clearance (3 m) | No terrain feature (boulder, slope > 45°, water) may intrude within 3 m of a seam or vein position. |
| `SEAM_RESPAWN_SECONDS` (150 s) | Seams reappear; terrain must not treat them as destructible geometry that stays broken. The rock face persists; only the ore overlay cycles. |
| `zoneBand("over")` tier range `[2, 2]` | No terrain-generated ore in the starter patch may exceed tier 2; higher-tier ores belong to `"kingdom"` and beyond. |
| `MINE_ENTRANCE` at `(111, 60)` | Located in zone `"kingdom"`, outside the starter patch. Starter terrain must NOT include a mine mouth; the Lanternvein is a later milestone. |

---

## 5. Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| 1 | **Seam visibility** | All `"over"` stone seams from `SEAMS` are visible from spawn without camera rotation beyond 90°. |
| 2 | **Reach compliance** | A capsule collider at each seam `(x, z)` confirms ≥ 3 m (`SEAM_REACH`) of navigable ground in front of the face. |
| 3 | **Colour fidelity** | Seam tint on the terrain mesh matches `ORES[ore].color` within ΔE < 5 for stone, copper, and tin. |
| 4 | **Dig loop** | A fresh player with the result of `pickFor(2)` can break a stone seam in exactly `ORES.stone.hits` (3) swings, receiving `ORES.stone.yield` (3) × `mat_stone`. |
| 5 | **Craft gate** | Without a pick (`pickTier < 2`), `seamDamage` returns 0 and no seam takes damage. |
| 6 | **Vein refusal** | Approaching `v_over_quarry` without a pick triggers `veinRefusal` text. With a tier-2 pick the wall breaks, awarding the loot tuple from `VEINS[0].loot`. |
| 7 | **Respawn** | A depleted seam reappears after `SEAM_RESPAWN_SECONDS` (150 s); terrain wall geometry does not disappear during depletion. |
| 8 | **Build footprint** | At least one flat area (slope < 5°) of ≥ 4 × 4 m exists adjacent to the quarry cluster, outside all `SEAM_REACH` radii. |
| 9 | **No tier leak** | No ore in the starter patch has `ORES[ore].tier > 2`. |
| 10 | **Mine excluded** | `MINE_ENTRANCE` coordinates are outside the starter-patch bounding box. |

---

## 6. Open Questions for Primary Lane

1. Should the crafting-station marker be a terrain feature (anvil-shaped rock)
   or a placed entity? This affects whether it lives in the terrain mesh or
   the entity layer.
2. Does the build-tutorial footprint need a visual cue baked into the terrain
   texture, or will a UI prompt suffice?
3. Confirm the starter-patch bounding box so acceptance check 10 can be
   hard-coded.

---

*End of document — all proposals marked PROPOSAL above.*
