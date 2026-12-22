# W06 — Five Underground Layers Support

> **PROPOSAL — AWS-Lane Support Material**
> This document is support material for the primary Devin terrain lane.
> It does **not** represent implemented code. All items marked **UNKNOWN** or
> **TO CONFIRM** require resolution by the primary lane owner before work begins.

---

## 1  Purpose

Veyrmarch's underground terrain currently has no formal layer model. This
proposal defines five discrete underground layers with distinct material
palettes, ore progression, hazards, lighting rules, streaming boundaries, and
save-persistence requirements. The goal is to give the primary terrain lane a
concrete specification to build against.

---

## 2  Proposed Scope

### 2.1  Layer Definitions by Depth

| Layer | Working Name   | Depth Range (units) | Primary Material   | Notes                        |
|-------|----------------|---------------------|--------------------|------------------------------|
| L1    | Shallow Cellar | 0 – 15              | Packed earth, clay | Tutorial-safe; low danger    |
| L2    | Stone Vaults   | 16 – 40             | Limestone, granite | First structural supports    |
| L3    | Deep Mines     | 41 – 80             | Slate, basalt      | Ore-rich; cave-in risk       |
| L4    | Abyssal Rift   | 81 – 130            | Obsidian,ite-rock | Lava adjacency hazards       |
| L5    | The Hollow     | 131 – 200           | Void-stone         | End-game; unique hazards     |

> Depth unit scale and world-space mapping: **TO CONFIRM** with primary lane.

### 2.2  Material and Ore Progression

| Layer | Common Ores            | Rare Ores              | Vein Density | Max Vein Size |
|-------|------------------------|------------------------|--------------|---------------|
| L1    | Iron, tin              | —                      | Low          | 4 blocks      |
| L2    | Iron, copper           | Silver                 | Medium       | 6 blocks      |
| L3    | Silver, gold           | Mithral                | Medium-High  | 8 blocks      |
| L4    | Gold, mithral          | Void-shard             | High         | 10 blocks     |
| L5    | Void-shard, dark-iron  | UNKNOWN                | TO CONFIRM   | TO CONFIRM    |

### 2.3  Hazards and Lighting

| Layer | Ambient Light | Light Sources Allowed       | Hazards                              |
|-------|---------------|-----------------------------|--------------------------------------|
| L1    | Dim           | Torch, lantern              | Flooding (rare)                      |
| L2    | Very dim      | Torch, lantern, glowstone   | Collapse tiles, gas pockets          |
| L3    | Near-dark     | Lantern, glowstone          | Cave-ins, toxic gas, hostile spawns  |
| L4    | Dark          | Glowstone, magma glow       | Lava flows, heat damage tick         |
| L5    | Pitch black   | Void-lantern only           | Corruption aura, UNKNOWN             |

> Specific damage values and tick rates: **TO CONFIRM**.

### 2.4  Transition and Streaming Boundaries

- Each layer boundary is a **streaming seam**. Only the player's current layer
  and one adjacent layer (above or below) should be loaded at any time.
- Transition triggers when the player crosses a depth threshold ±2 units
  (hysteresis band to prevent thrashing).
- Asset sets per layer are intended to be independently loadable bundles.
  Bundle naming convention and asset pipeline details: **UNKNOWN**.
- Vertical shafts spanning more than two layers must use a loading gate
  (e.g., elevator, rope descent) to enforce the two-layer streaming cap.

### 2.5  Save Persistence of Excavated Volumes

- Excavated blocks are stored per-layer as a sparse volume (run-length or
  octree — encoding strategy **TO CONFIRM**).
- Each layer's excavation data is a separate save segment so that layers can
  be loaded and flushed independently.
- Maximum excavated volume budget per layer: **TO CONFIRM**. Proposed soft cap
  of 50 000 modified blocks per layer for initial implementation.
- Server-authoritative writes; client predicts locally then reconciles.
  Conflict resolution strategy: **TO CONFIRM**.

---

## 3  Dependencies and Ordering

1. Terrain chunk format must support a layer tag before layer-specific
   materials can be assigned. Chunk format spec: **UNKNOWN**.
2. Asset bundles for per-layer materials depend on the art pipeline schedule:
   **TO CONFIRM**.
3. Save-segment schema must be agreed before excavation persistence work
   begins.
4. Hazard system (damage ticks, gas, collapse) depends on the combat /
   status-effect subsystem — integration point **TO CONFIRM**.

---

## 4  Acceptance Criteria

- [ ] All five layers are traversable top-to-bottom in a single session.
- [ ] Each layer renders its defined material palette with no placeholder art.
- [ ] Ore veins generate within the density and size ranges in §2.2.
- [ ] Hazards listed in §2.3 trigger at correct depths.
- [ ] Streaming loads only current + one adjacent layer at any time.
- [ ] Excavation state round-trips through save/load with zero data loss.
- [ ] Mobile and desktop clients meet the performance budgets in §5.

---

## 5  Test Plan

### 5.1  Desktop

| Test                          | Measurable Target                              |
|-------------------------------|-------------------------------------------------|
| Frame rate at layer boundary  | ≥ 60 fps during transition (1080p, mid-spec)   |
| Layer load time               | ≤ 1.5 s per layer swap                         |
| Memory (two layers resident)  | ≤ 512 MB terrain allocation                    |
| Save file size (all 5 layers, 50 k blocks each) | ≤ 10 MB              |

### 5.2  Mobile

| Test                          | Measurable Target                              |
|-------------------------------|-------------------------------------------------|
| Frame rate at layer boundary  | ≥ 30 fps during transition (720p, baseline)    |
| Layer load time               | ≤ 3 s per layer swap                           |
| Memory (two layers resident)  | ≤ 256 MB terrain allocation                    |
| Battery draw during mining    | ≤ 15 % per hour (TO CONFIRM device baseline)   |

### 5.3  Functional

- Verify each ore type spawns only in its designated layers.
- Verify hazard triggers do not fire outside their layer range.
- Verify excavation data is isolated per layer in the save file.
- Verify rapid layer oscillation (elevator spam) does not leak memory.

---

## 6  Risks and Open Questions for the Primary Lane

1. **Depth-unit scale** — no canonical mapping exists yet. Mismatch will
   cascade into lighting, streaming, and hazard tuning.
2. **Sparse volume encoding** — octree vs. RLE trade-offs need profiling
   before committing to a save format.
3. **Art asset readiness** — five distinct material sets may exceed current
   sprint art capacity.
4. **Hazard balancing** — damage numbers are not defined; placeholder values
   risk re-work.
5. **Multiplayer excavation sync** — conflict resolution for concurrent
   diggers is unspecified.
6. **Layer 5 content** — rare ores and unique hazards are still **UNKNOWN**.

---

## 7  Transfer Notes

- This document is authored by the AWS support lane and should be reviewed by
  the primary Devin terrain lane owner before any implementation begins.
- All **UNKNOWN** and **TO CONFIRM** items are blocking; they must be resolved
  or explicitly deferred in the primary lane's ticket.
- No game code has been modified as part of this proposal.
- Ticket reference for primary lane: **UNKNOWN** — to be linked once created.
