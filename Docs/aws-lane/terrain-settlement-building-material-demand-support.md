# Settlement & Homestead Building Material Demand

**Type:** Supporting spec (Devin terrain implementation lane)
**Status:** Draft — awaiting Charlie decisions on open questions
**Game:** Veyrmarch (dark-medieval action RPG, co-op 1–4 players, 5 acts, 15 main bosses)

---

## 1. Purpose

Destructible terrain and mining are the immediate priority for the terrain lane.
This document defines **how raw and refined materials flow from mining into
settlement and homestead building** so that:

- Every mined block has a clear downstream use.
- Building upgrades feel like natural progression, not grind.
- The system stays compatible with existing item IDs and save data.
- Protected quest / boss locations are never undermined by the demand loop.

This is a **design-level support spec**, not an implementation plan. It feeds
into Devin's terrain work by clarifying what the mining output must look like
and what quantities the building system will consume.

---

## 2. Design Rules

1. **No filler materials.** Every material that enters the inventory must connect
   to at least one building recipe or crafting path. If it doesn't, it shouldn't
   drop.
2. **Tiers mirror act progression.** Building tiers unlock as the player defeats
   act bosses, so material gates align with the 5-act structure.
3. **Mining is the primary source, not the only source.** Surface salvage and
   enemy drops may supplement, but the bulk of stone and timber comes from
   terrain interaction.
4. **Quantities stay small.** A single building upgrade should never require more
   than ~15 minutes of focused gathering at the appropriate underground layer.
5. **Multiplayer parity.** In co-op, mined blocks drop shared loot; building
   costs do **not** scale with player count.
6. **Preserve existing data.** No existing item ID may be reused or redefined.
   All new material names below are marked *(proposed)* and need final IDs from
   Charlie before implementation.
7. **Protected locations are inviolable.** Quest triggers, boss arenas, and
   their surrounding buffer zones cannot be mined, so no building recipe may
   depend on materials exclusive to those areas.

---

## 3. Material → Building Tier Proposals

### 3a. Raw Materials (mined from terrain)

| Material *(proposed name)* | Primary Layer | Yield per Block | Notes |
|---|---|---|---|
| **Rough Stone** | Layers 1–2 | 3–5 units | Abundant; walls, foundations |
| **DeepIte** | Layers 3–4 | 2–3 units | Denser stone for reinforced structures |
| **Voidshale** | Layer 5 | 1–2 units | Rare; end-game fortifications |
| **Softwood Log** | Surface / Layer 1 | 2–4 units | Basic frames, fences |
| **Ironbark Log** | Layers 2–3 | 1–3 units | Load-bearing beams, gates |

### 3b. Refined Materials (crafted at settlement workstation)

| Material *(proposed name)* | Recipe (inputs) | Output | Used In |
|---|---|---|---|
| **Cut Stone Block** | 4 Rough Stone | 2 blocks | Tier 1–2 buildings |
| **Tempered Slab** | 3 Deep Ite + 1 Cut Stone Block | 1 slab | Tier 3–4 buildings |
| **Voidstone Plate** | 2 Voidshale + 1 Tempered Slab | 1 plate | Tier 5 buildings |
| **Planed Timber** | 3 Softwood Log | 2 planks | Tier 1–2 buildings |
| **Ironbark Beam** | 2 Ironbark Log + 1 Planed Timber | 1 beam | Tier 3–4 buildings |

### 3c. Building Tiers and Cost Targets

| Tier | Unlock Gate | Example Structure | Approximate Cost | Est. Gather Time |
|---|---|---|---|---|
| 1 | Act 1 boss defeated | Palisade wall segment | 6 Cut Stone Block, 4 Planed Timber | ~5 min |
| 2 | Act 2 boss defeated | Roofed shelter | 10 Cut Stone Block, 6 Planed Timber | ~8 min |
| 3 | Act 3 boss defeated | Reinforced hall | 6 Tempered Slab, 4 Ironbark Beam | ~10 min |
| 4 | Act 4 boss defeated | Fortified tower | 10 Tempered Slab, 6 Ironbark Beam | ~12 min |
| 5 | Stevie defeated | Voidstone keep | 4 Voidstone Plate, 4 Tempered Slab, 4 Ironbark Beam | ~15 min |

*Gather-time estimates assume a solo player mining at the appropriate layer with
no efficiency upgrades.*

---

## 4. Edge Cases

### 4a. Multiplayer (co-op to 4 players)

- Mined blocks produce a single shared loot drop; all nearby players receive
  materials (no duplication exploit).
- Building costs remain constant regardless of party size. More players = faster
  gathering, not cheaper buildings.
- Only the settlement owner (or players with granted permission) may place
  structures. Materials are consumed from the builder's inventory.

### 4b. Save Compatibility

- New materials receive **new item IDs only**. No existing ID is reused.
- If a save predates the building system, the player's settlement initialises at
  Tier 0 (empty plot) on first load. No materials are retroactively added.
- Partially-built structures serialize their remaining material cost so progress
  survives save/load.

### 4c. Protected Areas

- Boss arenas, quest-critical caves, and a defined buffer radius around them are
  flagged as non-mineable in the terrain data.
- No raw material is exclusive to a protected zone. Every material must be
  obtainable from at least one unprotected region of its designated layer.
- If a player attempts to build inside a protected zone, placement is denied with
  a clear in-game message.

### 4d. Destruction and Refund

- When an enemy or terrain event destroys a player structure, **50 %** of the
  refined materials are returned to a salvage cache at the settlement centre.
- Players may manually demolish their own structures for a **75 %** refund.

---

## 5. Acceptance Checks

Before this spec is considered met in the terrain lane:

- [ ] Every raw material in §3a drops from the specified layers at the listed
      yield range.
- [ ] Refining recipes in §3b are functional at the settlement workstation.
- [ ] Building placement respects tier unlock gates (act-boss flags).
- [ ] Protected-area mining denial is enforced; no material is gated behind a
      protected zone.
- [ ] Co-op loot sharing works without duplication.
- [ ] Saves created before the system load cleanly with Tier 0 settlement.
- [ ] Solo gather times for each tier fall within ±2 minutes of the estimates in
      §3c.
- [ ] Demolish and destruction refund percentages match §4d.

---

## 6. Open Decisions for Charlie

1. **Final item IDs** — All material names above are proposals. Charlie to assign
   IDs that avoid collision with existing data.
2. **Efficiency upgrades** — Should a workstation upgrade reduce refining input
   costs, or increase output? Either changes the gather-time curve.
3. **Layer 5 access timing** — Voidshale is gated by depth, but should Layer 5
   also require a specific boss kill to enter?
4. **Salvage percentages** — 50 % on destruction and 75 % on demolish are
   starting proposals. Charlie to confirm or adjust.
5. **Co-op building permissions model** — Simple owner-grant, or a more granular
   role system (builder / visitor)?
6. **Surface timber density** — How many Softwood Log sources per surface chunk?
   Affects early-game pacing significantly.
7. **Tier 5 prestige** — Is the Voidstone keep purely functional, or should it
   carry a cosmetic / lore reward beyond stats?
