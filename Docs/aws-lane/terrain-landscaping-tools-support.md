# Landscaping & Terraforming Tools – Support Document

> **Lane:** AWS / Support · **Transfer to:** Primary (Terrain Engine)
> **Source of truth:** `web/src/game/data/mining.ts`

---

## 1. Overview

This document covers flatten, raise, lower, and smooth terrain operations, their
material costs, interaction with protected areas (seams, veins, mine geometry),
undo expectations, and acceptance checks. All references are grounded in the
read-only mining data file; no coordinates, ids, or APIs are invented.

---

## 2. Operations

| Operation | Description |
|-----------|-------------|
| **Flatten** | Set vertices in the brush to a target elevation. |
| **Raise** | Increase elevation of vertices within the brush radius. |
| **Lower** | Decrease elevation of vertices within the brush radius. |
| **Smooth** | Average neighbouring vertex heights to reduce noise. |

Each operation should consume material proportional to the volume displaced
(see §3).

---

## 3. Material Costs

Mining data defines material yields via `ORES` (`web/src/game/data/mining.ts`).
Landscaping should consume the same material items that seams produce.

| Terrain type | Cost item (symbol from `ORES`) | Notes |
|--------------|-------------------------------|-------|
| Earth / dirt | `mat_stone` | Base material; `ORES.stone.item` |
| Reinforced | `mat_iron` | `ORES.iron.item` – for structural fills |
| Deep / mine | `mat_black_iron` | `ORES.blackiron.item` – rare, high-tier |

**PROPOSAL:** Scale cost by `ORES[ore].tier` so higher-tier ground is
proportionally more expensive to reshape. A flatten op on tier-2 ground would
cost `tier × volume` units of `mat_stone`; tier-6 ground would cost the
equivalent in `mat_black_iron`.

---

## 4. Protected-Area Interplay

### 4.1 Seam Protection

`Seam` objects (`web/src/game/data/mining.ts` – type `Seam`) carry `x`, `z`,
`zone`, and `face` fields. The reach radius is defined by `SEAM_REACH` (value 3).

- Terrain ops MUST be rejected when the brush overlaps any active seam within
  `SEAM_REACH` metres.
- After a seam is depleted its `SeamState.resetAt` timer governs respawn
  (`SEAM_RESPAWN_SECONDS` = 150 s). Terrain ops inside the radius should remain
  blocked while the respawn timer is running.

### 4.2 Vein Protection

`VEINS` are one-time breakable walls (`Vein` type). Each has a `tier` and
position (`x`, `z`, `zone`). The `broken()` helper tracks whether a vein has
been opened.

- Unbroken veins: terrain ops MUST NOT alter geometry within the vein's cell.
- Broken veins: geometry may be altered freely.

### 4.3 Mine Geometry

The Lanternvein Mine tunnel is procedurally shaped by `mineCenter(z)` and
`mineWidth(z)` (`web/src/game/data/mining.ts`). `mineTierAt(z, span)` returns
the ore tier active near a given depth.

- **PROPOSAL:** Treat the band `mineCenter(z) ± mineWidth(z)` as a protected
  corridor. Flatten / raise / lower ops that would narrow the corridor below
  `mineWidth(z)` or shift the centre should be refused.
- Smooth ops may run inside the corridor only when they do not reduce width
  below the procedural minimum.

---

## 5. Undo Expectations

- Each landscaping action must snapshot affected vertex heights **before**
  application.
- Undo restores the snapshot and refunds consumed materials in full.
- **PROPOSAL:** Maintain a per-session stack (LIFO) of up to 20 snapshots.
  Oldest entries are discarded silently.
- Undo must re-check protected areas: if a seam spawned (via
  `SEAM_RESPAWN_SECONDS`) between the op and the undo, the undo must still
  respect `SEAM_REACH` and refuse if it would collide.

---

## 6. Acceptance Checks

| # | Check | Grounded in |
|---|-------|-------------|
| 1 | Brush rejects overlap with any `Seam` within `SEAM_REACH` | `SEAM_REACH`, `Seam.x/z` |
| 2 | Brush rejects overlap with unbroken `Vein` (`broken()` returns false) | `VEINS`, `broken()` |
| 3 | Mine corridor width never reduced below `mineWidth(z)` | `mineCenter()`, `mineWidth()` |
| 4 | Player inventory contains required `ORES[ore].item` × volume | `ORES`, `item`, `tier` |
| 5 | Pick tier gate: player must own a pick at or above `ORES[ore].tier` to landscape that ground | `seamDamage()`, `pickFor()` |
| 6 | `seamDamage(ore, pickTier)` returns > 0 for the relevant ore before the op is allowed | `seamDamage()` |
| 7 | Undo refund does not exceed materials originally spent | `SeamState`, snapshot stack |
| 8 | Smooth op preserves `SEAM_REACH` exclusion zone around active/respawning seams | `SEAM_RESPAWN_SECONDS` |
| 9 | Zone-scoped: ops only affect seams/veins whose `zone` matches the player's current `ZoneId` | `ZoneId`, `Seam.zone` |
| 10 | `zoneBand()` tier range is displayed to the player before confirming a costly op | `zoneBand()`, `Band` |

---

## 7. Open Questions for Primary Lane

1. Should the smooth kernel size respect `SEAM_REACH` automatically, or should
   the caller clamp it?
2. Is `mineWidth(z)` the visual boundary or the collision boundary? Landscaping
   needs the collision one.
3. Should broken veins (`broken() === true`) leave any residual collision for
   landscaping, or is the cell fully free?

---

*Document generated from `web/src/game/data/mining.ts` symbols only. All
proposals are marked PROPOSAL and require primary-lane approval before
implementation.*
