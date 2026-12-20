# PROPOSAL — Terrain Backfill & Restoration Support

| Field       | Value                                      |
|-------------|--------------------------------------------|
| **Status**  | PROPOSAL — not yet implemented             |
| **Lane**    | Devin (AWS infrastructure / game systems)  |
| **Created** | 2026-12-20                                 |
| **Scope**   | Destructible-terrain backfill & restoration|

---

## 1  Purpose

The game world features fully destructible terrain — players mine tunnels,
dig pits, and carve out cave networks.  Today, once terrain is removed it is
gone forever.  This creates several problems:

* **Visual clutter** — abandoned excavations litter the landscape with
  jagged, unfinished holes that break the dark-medieval atmosphere.
* **Gameplay dead-ends** — players who dig themselves into a corner have no
  recovery path other than abandoning the area.
* **Server bloat** — every removed voxel/tile is an open-air cell the
  lighting, pathfinding, and physics systems must continue to evaluate.

This proposal introduces a *backfill and restoration* system that lets
players (and certain world events) refill excavated terrain with appropriate
materials, compact it, and eventually restore it to a near-original state.

---

## 2  Proposal Details

### 2.1  Fill Materials

Each biome defines a ranked list of **fill material** types.  Examples:

| Biome          | Primary Fill     | Secondary Fill   | Luxury Fill       |
|----------------|------------------|------------------|-------------------|
| Forest floor   | Loose soil       | Packed clay      | Mossy loam        |
| Mountain rock  | Rubble           | Mortite aggregate| Carved stone      |
| Swamp          | Peat slurry      | Reed-bound mud   | Hardened bog iron |
| Cave interior  | Gravel           |ite fill    | Reinforced basalt |

* A player must possess or craft the fill material before placing it.
* Fill material is placed one layer at a time from the bottom of the hole
  upward; skipping layers is not allowed.
* Each material has a **density score** (0.0–1.0) that determines how
  quickly it reaches full compaction.

### 2.2  Compaction

Freshly placed fill begins in a *loose* state.

1. **Natural settling** — each game-day tick, loose fill gains compaction
   equal to `density_score × 0.05`.
2. **Manual tamping** — a player with a tamping tool can accelerate
   compaction by `density_score × 0.20` per action.
3. **Rain / flood events** — water exposure adds `0.10` compaction to soil-
   type fills but *reduces* compaction ofite fills by `0.05`.

Once compaction reaches **1.0** the cell is considered *restored terrain* and
re-enters the normal terrain pipeline (collision, lighting, texture atlas).

### 2.3  Visual Seams

Restored cells must blend with surrounding original terrain:

* A **seam opacity** value (`1.0 − compaction`) drives a visible border
  effect — a faint crack / colour-shift that fades as compaction rises.
* At compaction ≥ 0.85 the seam switches to a subtle texture-overlay rather
  than a hard edge, preventing a jarring pop.
* Fully compacted cells (1.0) use the biome's standard terrain sprite with
  no overlay, making restoration visually seamless.

### 2.4  Protected-Anchor Rules

Certain terrain cells are designated **anchors** — load-bearing pillars,
dungeon walls, world-border edges, or quest-critical structures.

* Anchor cells **cannot be excavated** in the first place (existing rule).
* Any backfill cell that is *adjacent* to an anchor inherits a
  `protected_neighbour` flag.  While this flag is set:
  - The cell cannot be re-excavated until 48 real-time hours after full
    compaction (cooldown prevents grief-cycling).
  - Compaction rate receives a `+0.10` bonus per adjacent anchor (structural
    support narrative).
* If an anchor is later destroyed by a world event (siege, earthquake), all
  `protected_neighbour` flags on adjacent fills are cleared immediately and
  those cells lose `0.30` compaction (simulated collapse).

---

## 3  Acceptance Tests

| #  | Test Description                                                        | Expected Outcome                                    |
|----|-------------------------------------------------------------------------|-----------------------------------------------------|
| A1 | Player places loose soil into a 1-deep pit in the forest biome.         | Cell state becomes `fill:loose`, compaction = 0.0.   |
| A2 | Three game-day ticks pass on a soil fill with density 0.6.              | Compaction increases by 3 × 0.03 = 0.09.            |
| A3 | Player uses tamping tool on the same cell.                              | Compaction increases by an additional 0.12.          |
| A4 | Rain event fires over a gravel-filled cave cell.                        | Compaction is *reduced* by 0.05 (ite rule).     |
| A5 | Compaction reaches 1.0 on a forest cell.                                | Seam overlay removed; cell uses standard sprite.     |
| A6 | Player attempts to skip a layer (place fill at layer 3 with layer 1 empty). | Action is rejected with an informative message.   |
| A7 | Player tries to re-excavate a protected-neighbour cell before cooldown. | Action is rejected; tooltip shows remaining time.    |
| A8 | Anchor destroyed by siege event adjacent to a compacted fill cell.      | `protected_neighbour` cleared; compaction drops 0.30.|
| A9 | Fill material not in player inventory; player attempts placement.       | Action is rejected; UI shows required material.      |
| A10| Cell at compaction 0.87 renders seam as subtle texture-overlay.         | No hard-edge border; smooth blend visible.           |

---

## 4  Risks & Open Questions

1. **Performance** — tracking per-cell compaction floats across large cave
   networks may pressure the ECS storage layer.  Should we quantise to
   fixed 5 % steps instead of continuous floats?
2. **Multiplayer race conditions** — two players filling the same hole
   simultaneously could produce conflicting layer states.  Optimistic
   locking vs. authoritative-server arbitration needs a decision.
3. **Economy impact** — cheap fill materials could trivialise terrain
   destruction consequences.  Do we need a minimum material cost or a
   per-biome scarcity curve?
4. **Event-driven collapse cascades** — if an anchor destruction triggers
   compaction loss, and that loss causes a neighbour to also lose its
   protected status, we risk a runaway chain.  Should cascade depth be
   capped?
5. **Art pipeline** — the seam-overlay system assumes the renderer supports
   per-cell secondary texture layers.  Confirm with the rendering lane
   before implementation begins.
6. **Persistence** — backfill state must survive server restarts.  Decide
   whether compaction is stored in the terrain chunk format or in a
   separate side-table.
7. **Grief prevention** — beyond the 48-hour cooldown, should there be a
   daily cap on how many cells a single player can re-excavate after
   restoration?

---

*This document is a proposal only.  No code, assets, or infrastructure
changes have been made.  Implementation should not begin until the proposal
is reviewed and approved by the lane lead.*
