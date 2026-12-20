# Underground Base Support — Terrain Requirements

Support document for the primary terrain lane.
Grounded in `web/src/game/data/mining.ts`.

---

## 1. Scope

This document covers excavated-room requirements, lighting and air
expectations, structural support, and homestead interplay for underground
bases inside the Lanternvein Mine and any future sub-surface zones. It does
**not** propose new building-system mechanics; it identifies what the terrain
engine must expose so that higher-level systems can function.

---

## 2. Existing Underground Geometry

The mine tunnel centre-line and width are procedural functions:

- **`mineCenter(z)`** — lateral offset via two sine terms (`mining.ts`).
- **`mineWidth(z)`** — base 5.2 m plus a ±2 m sine oscillation (`mining.ts`).

Seams are placed at `mineCenter(z) ± (mineWidth(z) − 1.65)` via the `lode`
helper, confirming that the carved volume already varies per-depth.

The mine entrance is fixed at `MINE_ENTRANCE = { x: 111, z: 60 }`
(`mining.ts`). All mine seams carry `zone: "mine"` and `face: true`.

---

## 3. Excavated-Room Requirements

### 3.1 Minimum Clearance

| Dimension | Requirement | Rationale |
|-----------|-------------|-----------|
| Width | ≥ `mineWidth(z)` at room centre | Must not exceed carved volume |
| Height | ≥ 2.5 m clear | Player capsule + headroom |
| Depth (z-span) | ≥ 4 m | Smallest useful room footprint |

### 3.2 Ore-Tier Gating

`mineTierAt(z, span)` (`mining.ts`) returns the highest ore tier within
`span` metres. The terrain engine should reject room excavation where the
required pick tier (see `seamDamage`) exceeds the player's equipped pick.

**PROPOSAL:** Terrain should expose a `canExcavate(z, pickTier): boolean`
query that internally calls `mineTierAt` and compares against `pickTier`.

### 3.3 Seam Preservation

Rooms must not delete `Seam` positions. The `SEAMS` array (`mining.ts`)
is authoritative; any seam whose `(x, z)` falls inside a proposed room
boundary must remain mineable on its wall face.

---

## 4. Lighting Expectations

### 4.1 Ambient Darkness

Underground volumes default to zero ambient light. The terrain engine must
flag every voxel/cell below the surface entry (`MINE_ENTRANCE`) as
`underground: true` so the renderer can suppress sky contribution.

### 4.2 Light-Source Slots

**PROPOSAL:** Each excavated room should provide attachment points on walls
and ceiling at intervals no greater than `mineWidth(z)` metres. The
building system (not terrain) will populate these; terrain only guarantees
the anchor normals.

### 4.3 Seam Glow

`ORES[ore].color` (`mining.ts`) already defines per-ore colours. Exposed
seams should emit a faint point light at that colour so players can
navigate toward resources. Intensity should scale inversely with
`SEAM_REACH` (3 m, `mining.ts`) — full brightness at contact, zero at
reach distance.

---

## 5. Air / Ventilation

### 5.1 Connectivity Rule

**PROPOSAL:** A room is "ventilated" when a continuous carved path of
width ≥ 1 m connects it to `MINE_ENTRANCE`. The terrain engine should
maintain a connectivity graph of excavated cells and expose
`isVentilated(z): boolean`.

### 5.2 Stale-Air Depth

`mineTierAt(z)` shows ore tier rising with depth. Beyond the deepest
current seam (`z ≈ 86`, ruby lode in `mining.ts`), rooms that lose
ventilation should apply a debuff flag; gameplay systems read the flag.

---

## 6. Support Structures

### 6.1 Ceiling Stability

Where `mineWidth(z)` exceeds 6 m (the sine peak), unsupported ceiling
spans risk collapse. The terrain engine should track span length per room.

**PROPOSAL:** Expose `spanUnsupported(room): number`. If the value exceeds
a threshold (suggest 6 m, matching peak `mineWidth`), the room requires a
pillar or arch placed by the building system before excavation completes.

### 6.2 Pillar Footprint

Pillars occupy a 1 × 1 m column. They must not overlap seam positions
(`SEAMS` array) or block the `mineCenter(z)` walkable lane.

---

## 7. Homestead Interplay

Underground rooms are **not** a parallel building system. They interact
with the existing homestead through:

- **Storage:** rooms may hold containers; terrain provides floor-plane
  collision only.
- **Crafting stations:** placed by building system on terrain-provided
  anchor points (same mechanism as §4.2 light slots).
- **Vein rewards:** `VEINS` (`mining.ts`) grant one-time loot gated by
  `veinRefusal(v, pickTier)`. A room adjacent to a `Vein` position should
  surface the vein's `text` as flavour but must not re-grant loot; the
  `broken()` helper (`mining.ts`) is authoritative.
- **Respawn timers:** `SEAM_RESPAWN_SECONDS` (150 s, `mining.ts`) governs
  seam regeneration. Room ownership must not alter this timer.

---

## 8. Acceptance Checks

| # | Check | Pass Criteria |
|---|-------|---------------|
| 1 | Room fits carved volume | Room bounds ⊆ `mineCenter ± mineWidth` at every z |
| 2 | Pick-tier gate | `canExcavate` returns false when `pickTier < mineTierAt(z)` |
| 3 | Seam integrity | All `SEAMS` with `zone:"mine"` remain interactive post-excavation |
| 4 | Underground flag | Cells below `MINE_ENTRANCE.z` report `underground: true` |
| 5 | Ventilation | `isVentilated` returns true only with unbroken path to entrance |
| 6 | Span warning | `spanUnsupported > 6` triggers support requirement before commit |
| 7 | Vein one-shot | `broken(codex, v.id)` prevents duplicate vein loot in rooms |
| 8 | Respawn unchanged | Seam timer equals `SEAM_RESPAWN_SECONDS` regardless of room state |
| 9 | Light anchors | Anchors present at ≤ `mineWidth(z)` m intervals on room walls |
| 10 | No building-system duplication | Terrain exposes geometry only; no crafting/inventory logic |

---

## 9. Open Questions for Primary Lane

1. Should `mineWidth` / `mineCenter` be promoted to a shared util so the
   room validator can import them without depending on the full mining
   module?
2. Is there a maximum z-depth beyond which excavation is permanently
   blocked (past the ruby lode at z ≈ 86)?
3. Preferred data format for the connectivity graph (§5.1) — flat array of
   cell ids or spatial hash?

---

*End of document. All items marked PROPOSAL require primary-lane approval
before implementation.*
