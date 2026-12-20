# PROPOSAL — Spoil & Soil Stockpiles from Excavation

| Field       | Value                                      |
|-------------|--------------------------------------------|
| **Status**  | PROPOSAL — not yet implemented             |
| **Lane**    | Devin (aws-lane)                           |
| **Topic**   | Spoil/soil stockpile lifecycle management  |
| **Game**    | Dark-medieval browser RPG                  |

---

## 1. Purpose

When players mine tunnels, dig caves, or excavate terrain, the displaced earth and
rock ("spoil") must go somewhere. Today the material simply vanishes, which breaks
immersion and removes a potential resource loop.

This document proposes a spoil-and-stockpile system that:

- Produces tangible spoil when terrain is destroyed or excavated.
- Gives players meaningful choices about where spoil is stored (inventory vs world).
- Allows spoil to be reused for building, terraforming, and fortification.
- Defines despawn rules so abandoned spoil does not bloat the world state forever.

---

## 2. Proposal Details

### 2.1 Spoil Generation

- Every terrain block removed yields a **spoil item** whose type mirrors the source
  material (e.g. `loose_soil`, `rubble_stone`, `ite_ite_ore_dust`).
- Yield ratio is configurable per material (default 1 block → 1 spoil unit).
- Spoil is created at the moment the terrain block's HP reaches zero.

### 2.2 Inventory Spoil (Carried)

- Spoil may be picked up into the player's inventory like any other item.
- Each spoil unit has a **weight cost** that counts against carry capacity.
- Inventory spoil never despawns; normal inventory persistence rules apply.
- Stacking limit per slot: 64 units (same material type).

### 2.3 World Piles (Placed / Dropped)

- If the player's inventory is full, spoil auto-drops as a **world pile entity** at
  the excavation site.
- Players may also manually dump carried spoil to create or add to a world pile.
- A world pile is a visible, interactive object on the tile map with its own HP.
- World piles are **lootable** by any player (PvP risk in contested areas).
- Maximum pile size: 256 units. Excess starts a new adjacent pile.

### 2.4 Reuse — Building & Terraforming

- Spoil is a first-class crafting input for:
  - **Earthen walls** and **ramparts** (soil-type spoil).
  - **Stone foundations** and **crude barricades** (rubble-type spoil).
  - **Backfill** — players can refill previously excavated tiles, restoring terrain.
- Terraforming recipes consume spoil units and a tool durability tick.
- Placed terrain inherits reduced max-HP compared to natural terrain (configurable
  multiplier, default 0.6×).

### 2.5 Despawn Rules for World Piles

| Condition                              | Timer       | Outcome              |
|----------------------------------------|-------------|----------------------|
| Pile is on an **unclaimed** tile       | 72 hours    | Pile despawns        |
| Pile is on a **claimed / owned** tile  | Never       | Persists indefinitely|
| Pile HP reduced to zero (vandalism)    | Immediate   | Pile destroyed, spoil lost |
| Server-wide cleanup (admin trigger)    | On demand   | Removes all piles older than threshold |

- Despawn timers pause while any player is within a configurable radius (default 32
  tiles) to avoid vanishing in front of active players.
- A warning particle effect appears on piles within 6 hours of despawn.

### 2.6 Data Model Sketch

```text
SpoilItem {
  id           : UUID
  material     : enum (SOIL, STONE, ite_ite,ITE_ITE, CLAY, SAND, …)
  quantity     : int (1-64 when in inventory)
}

WorldPile {
  id           : UUID
  tile_x       : int
  tile_y       : int
  material     : enum
  quantity     : int (1-256)
  hp           : int
  created_at   : timestamp
  last_touched : timestamp   // reset on any player interaction
  owner_claim  : UUID | null
}
```

### 2.7 Client Considerations

- World piles render as a small, medium, or large mound sprite based on quantity
  thresholds (1-64 / 65-128 / 129-256).
- Tooltip shows material type, quantity, and despawn countdown (if applicable).
- Picking up or dumping spoil plays a short shovel/rubble SFX.

---

## 3. Acceptance Tests

1. Mining a soil block with a pickaxe produces exactly 1 `loose_soil` spoil item in
   the player's inventory.
2. Mining when inventory is full creates a world pile at the excavation tile.
3. A world pile on an unclaimed tile despawns after 72 real-time hours with no
   player interaction.
4. A world pile on a claimed tile does **not** despawn over time.
5. A player can pick up partial quantities from a world pile.
6. Crafting an earthen wall consumes the correct number of soil spoil units.
7. Backfilling a mined tile restores a terrain block with 60 % of original max-HP.
8. World pile despawn timer pauses when a player is within 32 tiles.
9. World pile renders the correct size sprite for its quantity bracket.
10. Another player can loot an unguarded world pile in a PvP-enabled zone.
11. Destroying a world pile via damage removes it and yields no recoverable spoil.
12. Admin cleanup command removes all unclaimed piles older than the given threshold.

---

## 4. Risks & Open Questions

| #  | Item | Notes |
|----|------|-------|
| R1 | **World-state bloat** | Large-scale mining could generate thousands of piles. Despawn timers mitigate this, but stress-testing is needed. |
| R2 | **Exploit: infinite barricades** | Soil is cheap; balance the HP of player-placed terrain to avoid trivial fortification spam. |
| R3 | **Carry-weight tuning** | If spoil is too light, players ignore world piles entirely. If too heavy, excavation feels punishing. Needs playtesting. |
| R4 | **Claim system dependency** | Despawn rules rely on a tile-claim system. If that system changes, pile persistence logic must be revisited. |
| R5 | **Multiplayer sync** | World piles are mutable shared state. Concurrent loot/dump actions need conflict resolution (optimistic locking or similar). |
| R6 | **Material taxonomy** | How many distinct spoil types do we need at launch? Fewer types simplify inventory; more types enable richer crafting. |
| R7 | **Visual clutter** | Many adjacent piles could obscure the map. Consider a merge heuristic or visibility cap per screen region. |
| O1 | Should spoil from **cave collapses** follow the same rules or use a separate "debris" system? | TBD |
| O2 | Can spoil be traded or sold to NPC merchants? | TBD — ties into economy design. |
| O3 | Should piles block movement or just be walk-over objects? | TBD — gameplay feel question. |

---

*End of proposal. No implementation has been started.*
