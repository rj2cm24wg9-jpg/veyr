# Tool Material Demand — Pickaxe, Shovel & Prospecting Tool Tiers

> **Type:** Supporting spec (no implementation)
> **Lane:** Devin — Destructible Terrain & Mining
> **Game:** Veyrmarch (dark-medieval action RPG, co-op 1–4 players)
> **Owner for open decisions:** Charlie

---

## 1  Purpose

This document defines the material economy around terrain-interaction tools so
that Devin's terrain implementation can assume stable crafting gates, repair
sinks, and upgrade paths. It exists to:

- Guarantee every tool tier has a clear boss-progression gate.
- Create predictable material demand curves across the five underground layers.
- Ensure no tool is filler — each tier unlocks meaningful new terrain or
  resources that feed back into the wider item graph.
- Protect save compatibility by never reusing or reassigning existing item IDs.

---

## 2  Design Rules

1. **One tier per act.** Five acts → five tool tiers. A tier's recipe must
   require at least one material gated behind the act's first boss kill.
2. **Three tool families.** Pickaxe (hard rock / ore), Shovel (soil / loose
   fill), Prospecting Tool (reveals hidden veins / voids). Each family follows
   the same five-tier ladder.
3. **No filler items.** If a tool exists, it must be the only way to interact
   with at least one terrain type or resource node.
4. **Repair is a sink, not a gate.** Repair costs use the *previous* tier's
   common material so players are never stuck.
5. **Upgrade, don't replace.** Upgrading a tool at a workbench consumes the
   old tool plus new materials. This keeps inventory lean and preserves the
   player's repair investment.
6. **Multiplayer parity.** Tool tier checks are server-authoritative. All
   party members see terrain destruction; only the actor pays durability.
7. **Protected locations are indestructible.** Quest sites and boss arenas
   ignore tool tier entirely — no tool may damage them.
8. **Preserve existing IDs.** All names below marked *(proposed)* are new
   entries. No existing item ID may be moved or retyped.

---

## 3  Tier Table — Concrete Proposals

All item names below are **proposed** and need Charlie's sign-off before ID
allocation.

| Tier | Act Gate (boss kill required) | Pickaxe *(proposed)* | Shovel *(proposed)* | Prospecting Tool *(proposed)* | Key Craft Materials *(proposed)* | Terrain Unlocked |
|------|------|------|------|------|------|------|
| 1 | Act 1 — Boss 1 | Rusted Pickaxe | Rusted Shovel | Rusted Divining Rod | 8 Scrap Iron + 2 Rotted Haft | Layer 1 — Topsoil & soft stone |
| 2 | Act 2 — Boss 4 | Tempered Pickaxe | Tempered Shovel | Tempered Divining Rod | Prev tool + 6 Forged Steel + 3 Charcoite | Layer 2 — Dense rock, copper veins |
| 3 | Act 3 — Boss 7 | Hollowed Pickaxe | Hollowed Shovel | Hollowed Divining Rod | Prev tool + 5 Hollowite Shard + 2 Cursed Binding | Layer 3 — Cursed stone, silver veins |
| 4 | Act 4 — Boss 11 | Abyssal Pickaxe | Abyssal Shovel | Abyssal Divining Rod | Prev tool + 4 Abyssal Ore + 3 Warden Sinew | Layer 4 — Abyssal rock, gold veins |
| 5 | Act 5 — Boss 14 (pre-Stevie) | Shattered Pickaxe | Shattered Shovel | Shattered Divining Rod | Prev tool + 3 Shattered Core + 1 Titan Marrow | Layer 5 — Primordial bedrock, titan veins |

> **Note:** Boss numbers assume the 15-boss strict ordering with Stevie as
> Boss 15. Exact boss identities are owned by the narrative spec.

### 3a  Durability & Repair Costs

| Tier | Max Durability (hits) | Repair Material *(proposed)* | Repair Qty (full restore) |
|------|------|------|------|
| 1 | 120 | Scrap Iron | 3 |
| 2 | 200 | Scrap Iron | 5 |
| 3 | 300 | Forged Steel | 4 |
| 4 | 420 | Hollowite Shard | 3 |
| 5 | 560 | Abyssal Ore | 3 |

Repair always uses the **previous tier's signature material** (Tier 1 uses its
own base material as the exception). This keeps the sink accessible while still
demanding engagement with earlier content.

### 3b  Upgrade Sink Summary

Upgrading Tier N → Tier N+1 consumes:

- 1 × Tier N tool (any remaining durability is lost).
- The craft materials listed in the Tier N+1 row above.
- A workbench interaction (no field crafting).

This means a player going from Tier 1 straight to Tier 5 across a full
playthrough will consume **one tool per family per tier** — 4 tools destroyed,
1 final tool kept — plus all listed materials cumulatively.

---

## 4  Edge Cases

### 4a  Multiplayer (co-op to 4)

- **Loot / materials:** Each player maintains their own tool and inventory.
  Shared-world drops follow existing loot rules (not defined here).
- **Terrain state:** Terrain destruction is world-state, replicated to all
  clients. Only the acting player's tool loses durability.
- **Tier mismatch:** If Player A has Tier 3 and Player B has Tier 1, Player B
  cannot damage Layer 3 terrain. Player A's destruction of that terrain is
  visible to B, but B gains no mining drops from A's hits.
- **Boss-gate sync:** The host's boss-kill flags gate recipe availability. A
  joining player who has not killed the boss in their own save cannot craft the
  tier, even if the host has.

### 4b  Save Compatibility

- New item IDs must be appended, never inserted into existing ID ranges.
- If a player loads a save from before the terrain patch, they own zero tools.
  Tier 1 recipe must be available immediately after Act 1 Boss 1 is flagged
  killed in that save.
- Durability is serialised as current/max. Adding new tiers does not touch
  old serialised fields.

### 4c  Protected Areas

- Quest-critical locations and boss arenas are flagged indestructible at the
  world-data level.
- Tools striking protected terrain deal **zero terrain damage**, play a
  distinct "clang" feedback, and lose **no durability**.
- The prospecting tool returns no vein data inside protected volumes.

---

## 5  Acceptance Checks

1. Each of the 15 tool items (5 tiers × 3 families) has a unique, newly
   allocated item ID that does not collide with any existing ID.
2. Crafting each tier is impossible until the gating boss is killed.
3. Upgrading consumes the previous-tier tool and correct materials.
4. Repair costs match the table in §3a and never require a same-tier or
   higher-tier material (except Tier 1 base case).
5. A Tier N tool cannot damage Layer N+1 or deeper terrain.
6. Protected terrain is immune to all tool tiers; no durability is lost.
7. In a 4-player session, only the acting player's durability decreases and
   each player's tier is checked independently.
8. Loading a pre-patch save with boss flags already set correctly unlocks the
   appropriate recipes without migration scripts.

---

## 6  Open Decisions for Charlie

| # | Question | Impact if Unresolved |
|---|----------|----------------------|
| 1 | Final item names — accept proposed names or rename? | Blocks ID allocation. |
| 2 | Exact boss-number-to-name mapping for gate column? | Cosmetic but needed for UI tooltip text. |
| 3 | Should Tier 5 tools be repairable, or intentionally consumable as an end-game sink? | Changes durability loop for Layer 5 farming. |
| 4 | Do prospecting tools share durability values with pickaxes, or use a separate curve? | Affects material demand math. |
| 5 | Is the "previous-tier material for repair" rule acceptable, or should repair use a universal consumable? | Alters early-game economy pressure. |
| 6 | Should upgrade consume remaining durability, or refund partial materials? | Player-feel and economy impact. |
| 7 | Co-op: should joining players inherit host boss flags for recipe access? | Multiplayer progression friction. |
