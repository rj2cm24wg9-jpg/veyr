# AWS6 — Cave & Ore Destination Plan

| Field       | Value                                                        |
|-------------|--------------------------------------------------------------|
| Status      | **PROPOSED** — needs Charlie approval, not approved           |
| Tickets     | W05 / V05 (proposed, not created)                            |
| Authority   | No implementation authorised until status changes to APPROVED |

---

## 1  Purpose

Propose tiered, tool-gated cave destinations so that ore gathering has a
clear progression arc.  Everything below is derived from the existing data in
`web/src/game/data/mining.ts` and `web/src/game/data/zones.ts`.  Nothing is
invented; every proposal is labelled **[PROPOSAL]**.

---

## 2  Evidence: Existing Ore Table

Source: `ORES` in `web/src/game/data/mining.ts`.

| Ore        | Tier | Hits | Yield | Item              | Colour   |
|------------|------|------|-------|-------------------|----------|
| stone      | 2    | 3    | 3     | mat_stone         | 0xc6bdb1 |
| copper     | 2    | 4    | 3     | mat_copper        | 0x56c79a |
| tin        | 2    | 4    | 3     | mat_tin           | 0xc9cfd4 |
| coal       | 3    | 4    | 3     | mat_coal          | 0x818498 |
| amethyst   | 3    | 5    | 1     | gem_amethyst      | 0xa066d6 |
| iron       | 4    | 5    | 3     | mat_iron          | 0xd99c72 |
| silver     | 4    | 5    | 2     | mat_silver        | 0xeef2f6 |
| gold       | 4    | 6    | 2     | mat_gold          | 0xf0c94a |
| blackiron  | 6    | 6    | 2     | mat_black_iron    | 0x8ca6f3 |
| sapphire   | 6    | 7    | 1     | gem_sapphire      | 0x3f6fd8 |
| ruby       | 6    | 7    | 1     | gem_ruby          | 0xd63a4a |
| graveiron  | 7    | 7    | 2     | mat_grave_iron    | 0xce9af4 |

**Tier gaps in the ore table:** no tier 1 ore, no tier 5 ore.

---

## 3  Evidence: Seam Counts by Zone

Source: `SEAMS` array in `web/src/game/data/mining.ts`.

| Zone    | stone | copper | tin | coal | amethyst | iron | silver | gold | blackiron | sapphire | ruby | graveiron | Total |
|---------|-------|--------|-----|------|----------|------|--------|------|-----------|----------|------|-----------|-------|
| over    | 6     | 5      | 2   | —    | —        | —    | —      | —    | —         | —        | —    | —         | 13    |
| kingdom | 4     | 3      | —   | 3    | —        | 3    | 2      | —    | —         | —        | —    | —         | 15    |
| hunt    | —     | —      | —   | 3    | —        | 3    | —      | —    | —         | —        | —    | —         | 6     |
| mire    | —     | —      | —   | —    | —        | 3    | —      | —    | 2         | —        | —    | —         | 5     |
| mine    | 3     | 4      | 3   | 4    | 2        | 4    | 3      | 2    | 3         | 1        | 1    | 3         | 33    |

**Zones with zero seams:** castle, kennel, keep, waste, citadel, burger.

---

## 4  Evidence: Zone Bands

`zoneBand()` returns the lowest and highest ore tier present in a zone.

| Zone    | Lo | Hi | Ores (tier order)                                                        |
|---------|----|----|--------------------------------------------------------------------------|
| over    | 2  | 2  | stone, copper, tin                                                       |
| kingdom | 2  | 4  | stone, copper, coal, iron, silver                                        |
| hunt    | 3  | 4  | coal, iron                                                               |
| mire    | 4  | 6  | iron, blackiron                                                          |
| mine    | 2  | 7  | stone, copper, tin, coal, amethyst, iron, silver, gold, blackiron, sapphire, ruby, graveiron |

---

## 5  Evidence: Lanternvein Mine Depth Progression

Lode seams are placed at increasing `z` values.  `mineTierAt(z)` returns the
highest ore tier within a ±10 m span.  Approximate depth bands from the lode
`z` positions in `SEAMS`:

| Depth band (z) | Ores present                          | Peak tier |
|-----------------|---------------------------------------|-----------|
| 8 – 21          | stone                                 | 2         |
| 11 – 30         | copper, tin                           | 2         |
| 26 – 45         | coal, amethyst                        | 3         |
| 37 – 59         | tin (tail), iron                      | 4         |
| 51 – 69         | silver, blackiron (start), gold       | 6         |
| 62 – 80         | blackiron, gold, graveiron, sapphire  | 7         |
| 78 – 87         | graveiron, ruby                       | 7         |

Mine bounds: `minZ: 0, maxZ: 87` (from `ZONES.mine`).

---

## 6  Evidence: Veins (One-Time Ore Walls)

Source: `VEINS` in `web/src/game/data/mining.ts`.

| Id              | Zone   | Tier | Needs (text)              | Loot summary                          |
|-----------------|--------|------|---------------------------|---------------------------------------|
| v_over_quarry   | over   | 2    | a Stone Pick              | mat_copper ×5, mat_coal ×3, 30 crowns |
| v_king_cellar   | kingdom| 3    | a Copper Pick              | mat_iron ×5, mat_coal ×5, 70 crowns   |
| v_hunt_den      | hunt   | 4    | an Iron Pick               | mat_steel ×3, mat_ember_shard ×2, 110 crowns |
| v_mire_vault    | mire   | 6    | the Fangbreaker Pickaxe    | mat_steel ×5, cons_greater_draught ×2, 180 crowns |
| v_waste_ossuary | waste  | 7    | the Soulbreaker Pickaxe    | mat_grave_iron ×5, cons_last_rites ×2, 300 crowns |

Pick tiers inferable from vein `needs` text and tier field:
- Stone Pick → tier 2
- Copper Pick → tier 3
- Iron Pick → tier 4
- Fangbreaker Pickaxe → tier 6
- Soulbreaker Pickaxe → tier 7

Vein state is single-player only (`broken()` checks a local codex array).

---

## 7  Evidence: Key Mechanics

| Mechanic           | Detail                                                                 | Source                        |
|--------------------|------------------------------------------------------------------------|-------------------------------|
| `seamDamage`       | 0 if `pickTier < ore.tier`; else `min(2, 1 + pickTier − ore.tier)`    | `mining.ts` `seamDamage()`    |
| `seamDrops`        | ore yield + 1 mat_stone (except stone itself); nothing if damage = 0   | `mining.ts` `seamDrops()`     |
| Respawn            | `SEAM_RESPAWN_SECONDS = 150` (2 min 30 s)                             | `mining.ts`                   |
| Reach              | `SEAM_REACH = 3`                                                       | `mining.ts`                   |
| `pickFor(tier)`    | Lowest-tier non-soulbound pick that can break ore of that tier         | `mining.ts` `pickFor()`       |

---

## 8  Gaps Identified

1. **Zones with no seams:** castle, kennel, keep, waste, citadel, burger.
   Waste has a vein (`v_waste_ossuary`) but no respawning seams.
2. **Tier gaps in ores:** no tier 1 ore exists; no tier 5 ore exists
   (this plan does not assess pick tiers beyond the vein `needs` text).
3. **Surface-only gathering:** over, kingdom, hunt, mire seams are all
   surface.  Only the Lanternvein Mine provides an underground experience.
4. **Endgame ore scarcity:** graveiron (tier 7) exists only in the mine
   (3 lode seams) and the waste vein (one-time).

---

## 9  **[PROPOSAL]** Tiered Cave Destinations

Reuse existing zones and the mine's depth-band model.  Each cave tier is
gated by the pick tier needed to enter or to work the ore inside.

| Cave tier | Gate (pick tier) | Existing zone host | Depth / area          | Ores available                     |
|-----------|------------------|--------------------|-----------------------|------------------------------------|
| Shallow   | 2                | mine (z 0–30)     | Already exists        | stone, copper, tin                 |
| Mid       | 3 (iron needs 4) | mine (z 26–59)    | Already exists        | coal, amethyst, iron, tin (tail)   |
| Deep      | 6 (silver/gold need 4) | mine (z 51–80) | Already exists        | silver, gold, blackiron, sapphire  |
| Endgame   | 7                | mine (z 74–87)    | Already exists        | graveiron, ruby                    |

**[PROPOSAL]** Add tool-gate checkpoints at mine depth thresholds so players
cannot walk past ore they cannot yet work.  Gate z-values would align with
the depth bands in §5.

**[PROPOSAL]** Surface seams (over, kingdom, hunt, mire) remain as-is for
open-world gathering.  Caves are the *concentrated* source; surface is the
*introductory* source.

**[PROPOSAL]** Zones currently without seams (castle, kennel, keep, citadel,
burger) remain seam-free — they are narrative/combat spaces.  Waste keeps
only its one-time vein.

No new ores, items, zones, NPCs, or bosses are proposed.

---

## 10  Risks

| Risk                        | Detail                                                                                      |
|-----------------------------|---------------------------------------------------------------------------------------------|
| Respawn farming             | 150 s respawn (`SEAM_RESPAWN_SECONDS`) allows cycling 3 seams indefinitely.  Gate checkpoints do not prevent farming within a tier. |
| Progression skipping        | Mine entry is ungated (portal `kingdom_mine` has no `flag` in `zones.ts`), so a player can walk to deep seams before they can work them; `seamDamage` still blocks the ore itself. |
| Single-player vein state    | `broken()` reads a local codex array; the mining.ts header states veins are single-player worlds only. |
| Online / server validation  | Unknown from the two files read whether seam mining is server-validated; verify before any online cave gating. |
| Mine bounds                 | `maxZ: 87` leaves very little room for endgame content (z 74–87 is only 13 m).             |
| Tier 5 gap                  | No tier-5 ore exists.  A tier-5 gate would gate nothing new.  The jump from tier 4 → 6 may feel abrupt. |

---

## 11  Acceptance Checks (for a future implementation)

These are criteria to verify *if and when* implementation is authorised.

1. Each mine depth gate refuses entry when the player's best pick is below
   the required tier, showing a message naming the pick needed (reuse
   `veinRefusal` pattern).
2. `mineTierAt(z)` returns the correct peak tier for every 10 m span after
   any seam additions.
3. `zoneBand("mine")` still reports `lo: 2, hi: 7`.
4. Surface seams in over/kingdom/hunt/mire are unchanged in count and
   position.
5. `SEAM_RESPAWN_SECONDS` is not altered.
6. No new items, ores, or zones are introduced.
7. Vein one-time state continues to use the existing `broken()` / codex
   mechanism.
8. All pick tier → ore tier interactions pass `seamDamage` unchanged.

---

## 12  Open Questions for Charlie

1. Should mine depth gates be physical barriers (like veins) or soft
   warnings?
2. Is the 150 s respawn acceptable for concentrated cave farming, or should
   cave seams have a longer cooldown?
3. Should the `kingdom_mine` portal require a flag (e.g. a quest) to
   prevent early access to deep ores?
4. Is the tier 5 gap intentional, or should a tier-5 ore be considered in a
   separate ticket?
5. Should waste get respawning graveiron seams to support endgame outside
   the mine?
6. Is vein state (single-player codex) acceptable for online worlds, or
   does it need server-side persistence?
7. Do we want any seams in burger (currently seam-free)?

---

*Source files: `web/src/game/data/mining.ts`, `web/src/game/data/zones.ts`.*
