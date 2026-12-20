# Homestead Cellar Excavation – Terrain Support

**Lane:** AWS / Terrain-support
**Status:** Draft – transfer-ready for primary terrain lane
**Source:** `web/src/game/data/mining.ts`

---

## 1. Overview

The homestead cellar is a player-dug underground room beneath the homestead structure.
This document covers terrain-side requirements: how excavation reuses the existing
mining/seam model, how the house above is protected, how storage and crafting tie in,
and what safeguards prevent flooding and collapse. Co-op shared-realm rules and
acceptance checks are included.

---

## 2. Excavation Mechanic – Grounding in Existing Mining

### 2.1 Pick tier gating

Cellar rock should respect the same tier curve used by `ORES` in `mining.ts`.
Each cellar layer is assigned an ore-equivalent tier so that `seamDamage(ore, pickTier)`
(see `mining.ts › seamDamage`) returns 0 when the player's pick is too weak.

| Cellar layer | Equivalent tier | Minimum pick | Reference |
|---|---|---|---|
| Topsoil (floor boards) | 2 | Stone pick | `ORES.stone.tier` |
| Packed earth | 3 | Copper pick | `ORES.coal.tier` |
| Bedrock shelf | 4 | Iron pick | `ORES.iron.tier` |

> **PROPOSAL:** Reuse `seamDamage()` and `pickFor(tier)` (`mining.ts › pickFor`) to
> derive the tooltip telling the player which pick they need, exactly as `veinRefusal`
> does for vein walls.

### 2.2 Hit counts and drops

Each cellar block should declare `hits` and `yield` analogous to an `ORES` entry.
`seamDrops()` (`mining.ts › seamDrops`) already returns `[item, yield][]` pairs
including a bonus `mat_stone` for non-stone ores; cellar blocks follow the same
pattern so excavated earth yields stone and occasionally deeper materials.

> **PROPOSAL:** Cellar block definitions should be a new data table whose shape
> mirrors `ORES` (`{ tier, hits, item, yield, color }`) so the primary lane can
> feed them through the same rendering and damage pipeline.

---

## 3. Protected Anchors for the House

### 3.1 Exclusion volume

A set of anchor columns directly under the homestead's load-bearing points must be
flagged indestructible. The terrain engine must refuse `seamDamage` on these cells
regardless of pick tier.

> **PROPOSAL:** Mark anchor cells with a sentinel tier higher than any existing ore
> tier (the current maximum is `7`, from `ORES.graveiron.tier`). A tier of `255`
> guarantees `seamDamage` returns `0` for every real pick.

### 3.2 Visual treatment

Anchor columns render with a distinct colour (reuse `ORES.stone.color` `0xc6bdb1`
or similar) and a "load-bearing" tooltip so the player understands they cannot dig
there.

---

## 4. Storage and Crafting Interplay

### 4.1 Cellar storage

Excavated volume unlocks storage slots. Each cleared block adds capacity; the
relationship is linear so the player is rewarded for deeper digging.

### 4.2 Crafting stations

Certain crafting stations (forge, smelter) may be placed only in the cellar once
bedrock-tier blocks are cleared, gating them behind an iron-pick requirement
(`pickFor(4)` → iron pick, per `mining.ts › pickFor`).

> **PROPOSAL:** Gate station placement on the deepest tier the player has excavated,
> queried the same way `zoneBand()` (`mining.ts › zoneBand`) computes `Band.hi` for
> a zone's seams.

---

## 5. Flooding and Collapse Safeguards

### 5.1 Flooding

If the homestead is in a zone that contains water (e.g. `"mire"`), digging below a
water-table depth triggers flooding. The terrain engine should check the zone id of
the homestead and compare the cellar depth against a per-zone threshold.

> **PROPOSAL:** Require the player to craft a drainage item (consuming `mat_stone`
> and `mat_iron`) before excavating below the threshold, mirroring how `veinRefusal`
> (`mining.ts › veinRefusal`) blocks progress until the right tool is equipped.

### 5.2 Collapse

Removing too many adjacent non-anchor blocks without shoring causes a collapse event
that refills a section and damages the player. Shoring consumes `mat_stone` (the
universal mining by-product from `seamDrops`).

> **PROPOSAL:** Track an unsupported-span counter per row. When it exceeds a fixed
> limit the collapse triggers. Placing a shore post (crafted from `mat_stone`) resets
> the counter for that row.

---

## 6. Co-op Shared Realm Rules

In multiplayer the cellar is a shared structure. Key constraints:

- **Vein / seam model is single-player only** – `mining.ts` header comment:
  *"Single-player worlds only; the walls broken are kept with the codex on this
  device."* The cellar must NOT reuse the local-codex `broken()` helper
  (`mining.ts › broken`) for shared realms.
- **PROPOSAL:** Cellar block state is stored realm-side (not device-codex) so all
  players see the same excavation progress.
- Anchor columns are immutable server-side; no client can override them.
- Excavation actions are authority-checked: the server validates pick tier via the
  same `seamDamage` logic before committing a block removal.

---

## 7. Acceptance Checks

| # | Check | Grounding |
|---|---|---|
| 1 | Player with pick below required tier sees refusal message | `veinRefusal` pattern (`mining.ts`) |
| 2 | `seamDamage` returns 0 for anchor columns (sentinel tier) | `seamDamage(ore, pickTier)` returns 0 when `pickTier < tier` |
| 3 | Excavated blocks drop correct items and quantities | `seamDrops` contract: ore item + bonus `mat_stone` |
| 4 | `pickFor(tier)` tooltip shows correct next pick for each layer | `mining.ts › pickFor` |
| 5 | Flooding triggers only in eligible zones below water-table depth | Zone id check |
| 6 | Collapse triggers when unsupported span exceeds limit | Span counter proposal §5.2 |
| 7 | Shore post placement resets collapse counter | Crafting consumes `mat_stone` |
| 8 | Storage capacity scales with cleared volume | Linear relationship §4.1 |
| 9 | Crafting station placement gated on deepest excavated tier | `zoneBand().hi` pattern |
| 10 | Co-op realm stores cellar state server-side, not via `broken()` | `broken()` is device-local |

---

*End of document – ready for primary-lane review.*
