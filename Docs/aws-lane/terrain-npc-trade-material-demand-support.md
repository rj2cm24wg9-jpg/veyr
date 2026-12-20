# NPC Trade Material Demand

> **PROPOSAL** — This document is a supporting spec for discussion.
> It contains no implementation or game code.
> Status: Draft for Charlie review.

---

## Purpose

Define which NPCs in Veyrmarch buy and sell mined materials obtained through
Devin's terrain/mining system, establish price bands and stock limits, prevent
common exploit patterns, and outline how the economy scales across solo and
co-op realms. This spec feeds into the master storyline progression without
dictating boss encounter design.

---

## Design Rules

1. **Item ID Preservation** — Every mined-material item receives a unique
   persistent ID at creation time. IDs are **never** reused, even after the
   item is consumed, sold, or destroyed. Saves must round-trip all IDs without
   loss.
2. **No Filler Items** — Every tradeable material must have at least one
   crafting or quest use beyond pure sale value. If a material exists only to
   be vendored it must be removed or given a purpose.
3. **Boss-Gate Progression** — The 15-boss order is strict. If an NPC's
   inventory or price tier references boss progression, it must respect the
   fixed sequence with **Stevie as boss 15 (final, hardest)**.
4. **Realm-Shared Economy** — In co-op realms, NPC stock and price state is
   shared across all players in that realm instance.
5. **Deterministic Pricing** — Prices are computed from base values and
   modifiers only; no hidden RNG surcharges.

---

## NPC Merchant Roster

| NPC Name | Location Tier | Buys | Sells | Unlock Condition |
|---|---|---|---|---|
| Haldric the Smelter | Tier 1 (surface) | Rough Stone, Iron Scrap | Refined Iron, Coal | Available from start |
| Maren Deepvein | Tier 2 (shallow caves) | Iron Scrap, Raw Copper | Copper Ingot, Tin Ingot | After boss 2 defeated |
| Oskar Ashforge | Tier 3 (deep mines) | Raw Copper, Silver Ore | Steel Ingot, Silver Ingot | After boss 5 defeated |
| Vielle the Assayer | Tier 4 (abyssal veins) | Gold Ore, Darkite Shard | Gold Ingot, Darkite Bar | After boss 9 defeated |
| Rendahl, Keeper of Ruin | Tier 5 (endgame) | Voidite Chunk, Ruinite Crystal | Voidite Plate, Ruinite Core | After boss 13 defeated |

> NPCs never sell materials gated behind bosses the player has not yet defeated.

---

## Price Bands

Each material has a **base price** (BP). Actual buy/sell prices use fixed
multipliers:

| Transaction | Multiplier | Example (BP = 100) |
|---|---|---|
| Player sells to NPC | 0.40 × BP | 40 gold |
| Player buys from NPC | 1.00 × BP | 100 gold |

### Tier Base Prices

| Material | BP (gold) | Tier |
|---|---|---|
| Rough Stone | 8 | 1 |
| Iron Scrap | 15 | 1 |
| Coal | 12 | 1 |
| Raw Copper | 30 | 2 |
| Tin Ingot | 35 | 2 |
| Copper Ingot | 45 | 2 |
| Silver Ore | 80 | 3 |
| Steel Ingot | 95 | 3 |
| Silver Ingot | 110 | 3 |
| Gold Ore | 200 | 4 |
| Darkite Shard | 350 | 4 |
| Gold Ingot | 260 | 4 |
| Darkite Bar | 500 | 4 |
| Voidite Chunk | 750 | 5 |
| Ruinite Crystal | 900 | 5 |
| Voidite Plate | 1000 | 5 |
| Ruinite Core | 1400 | 5 |

---

## Stock Limits

Each NPC maintains a finite stock that replenishes on a timer:

| NPC | Max Stock per Item | Restock Interval |
|---|---|---|
| Haldric the Smelter | 40 | 15 minutes (real time) |
| Maren Deepvein | 30 | 20 minutes |
| Oskar Ashforge | 20 | 30 minutes |
| Vielle the Assayer | 12 | 45 minutes |
| Rendahl, Keeper of Ruin | 6 | 60 minutes |

- Stock caps are per-item, not aggregate.
- Restock timers tick only while the realm is active (at least one player online in co-op; always active in solo).
- Selling items to an NPC does **not** increase their sellable stock; bought-back items enter a separate hidden pool that decays after two restock cycles.

---

## Anti-Exploit Rules

1. **Sell Velocity Cap** — A player may sell at most 120 items of a single
   material to any one NPC per real-time hour. Excess attempts are silently
   rejected with a UI message.
2. **Cross-NPC Arbitrage Guard** — If a material's buy price at NPC-A is lower
   than the sell price at NPC-B, clamp NPC-B's sell multiplier to 0.38 × BP
   for that material until the next restock.
3. **Duplication Fence** — On each trade transaction the server validates the
   item ID exists exactly once in the player's inventory. Any ID collision
   voids the transaction and flags the save for integrity review.
4. **Co-op Realm Throttle** — In co-op, total gold injected into the realm
   via NPC material purchases is capped at 10,000 gold per player per hour.
   Excess is queued and paid out at the next restock.
5. **Boss-Skip Prevention** — NPC inventories are strictly gated by boss
   defeat flags stored in the realm save. Flags are append-only and follow
   the 15-boss order (boss 1 → … → boss 15 Stevie). Defeating a later boss
   without all prior flags present is treated as a corrupted state.

---

## Co-op Realm Economy Notes

- All players in a co-op realm see the same NPC stock counts and prices.
- Restock timers are realm-global, not per-player.
- Gold earned from NPC sales is deposited into the transacting player's
  personal wallet, not a shared pool.
- Stock depletion by one player affects availability for all others until
  restock.

---

## Save / ID Integrity

- Material item IDs are 64-bit unsigned integers, monotonically increasing per
  realm.
- Deleted or consumed items have their IDs recorded in a tombstone ledger
  within the save file. Tombstoned IDs are never reassigned.
- Save migration must preserve all item IDs and tombstones across versions.

---

## Acceptance Criteria

1. Each NPC listed above appears in-game at the correct location tier and
   respects its unlock condition.
2. Buy/sell prices match the multiplier table within ±1 gold (rounding).
3. Stock limits and restock intervals behave as specified in both solo and
   co-op.
4. All five anti-exploit rules are enforceable and testable in isolation.
5. Item IDs are never reused; tombstone ledger survives save/load cycles.
6. No NPC offers materials gated behind undefeated bosses.
7. Boss progression references respect the strict 15-boss order with Stevie
   as final and hardest.

---

## Open Decisions for Charlie

- Should restock timers be configurable per realm difficulty, or fixed as
  listed?
- Do we want a "reputation" modifier that shifts the sell multiplier (e.g.,
  0.40 → 0.45) after quest milestones?
- Should Rendahl's Tier 5 stock be further limited in co-op realms with 3+
  players to slow endgame material flooding?
- Is the 10,000 gold/player/hour co-op throttle too generous or too tight for
  the intended mid-game pacing?
- Do tombstone ledgers need periodic compaction, or is unbounded growth
  acceptable for expected play-session lengths?
