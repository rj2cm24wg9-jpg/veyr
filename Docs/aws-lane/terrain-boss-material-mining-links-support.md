# Boss-Material Mining Links — Support Document

> **Lane:** Terrain-support · **Transfer to:** Primary (terrain-engine) lane
> **Source of truth:** `web/src/game/data/mining.ts` (read-only reference)

---

## 1. Overview

Boss progression gates material access, which gates tool tiers, which gates armour
progression. Every link in the chain is already expressed in the ore tier system
(`ORES` map, field `tier`) and the zone-specific seam/vein placement (`SEAMS`,
`VEINS`). This document traces those links, explains why the design avoids both
fetch quests and grind, and notes where terrain-level discovery clues should
appear. Stevie is the final and hardest boss.

---

## 2. Tier Ladder Grounded in `ORES`

| Tier | Representative ores (from `ORES`) | Zones where seams appear |
|------|-----------------------------------|--------------------------|
| 2 | `stone`, `copper`, `tin` | `over`, `kingdom`, `mine` (shallow) |
| 3 | `coal`, `amethyst` | `kingdom`, `hunt`, `mine` (mid) |
| 4 | `iron`, `silver`, `gold` | `kingdom`, `hunt`, `mire`, `mine` (mid-deep) |
| 6 | `blackiron`, `sapphire`, `ruby` | `mire`, `mine` (deep) |
| 7 | `graveiron` | `mine` (deepest) |

Each boss defeat unlocks travel to the next zone, exposing the next tier of seams.
The player never needs to revisit a lower zone to farm — yields per seam
(`ORES[ore].yield`) and the `SEAM_RESPAWN_SECONDS` (150 s) timer ensure a single
respawn cycle provides enough material for the next craft.

---

## 3. Strict Boss Order → Tool Tier → Armour Progression

1. **Early bosses** (zones `over` / `kingdom`) — defeating them opens tier-2/3
   seams. The player crafts a pick whose tier ≥ ore tier (see `seamDamage`).
2. **Mid bosses** (zones `hunt` / `mire`) — tier-4 and tier-6 ores become
   reachable. `seamDamage` returns 0 when `pickTier < ORES[ore].tier`, hard-
   gating progress to the correct boss kill.
3. **Stevie** — final and hardest boss, positioned beyond the tier-7 `graveiron`
   zone. Defeating Stevie is the capstone; the tier-7 materials mined beforehand
   are required to craft the gear that makes the fight viable.

`pickFor(tier)` (lines 72-76) already resolves the lowest-tier, non-soulbound pick
for any ore tier, confirming the intended craft path without fetch detours.

---

## 4. No Fetch, No Grind — Design Proof

* **Yield sufficiency:** every ore entry carries a `yield` (1–3 units) tuned so
  that the seam count per zone (visible in `SEAMS` via `seamField` calls) covers
  one full craft recipe per respawn window.
* **Respawn pacing:** `SEAM_RESPAWN_SECONDS = 150` means a cleared cluster
  returns in 2.5 minutes — short enough that a player exploring the zone
  naturally finds seams ready again, long enough to discourage standing still.
* **Vein one-shots:** `VEINS` entries are single-break, one-time finds. Their
  `loot` arrays give a meaningful material jump (e.g. the `hunt` vein drops
  steel + ember shards) so the player never needs to repeat content.
* **`seamDrops` bonus stone:** non-stone ores always add `["mat_stone", 1]`,
  keeping the universal building material flowing without a dedicated trip.

---

## 5. Discovery Clues in Terrain

The terrain engine should surface clues so players find seams and veins
organically:

* **Seam colour:** each `ORES` entry has a `color` field (e.g. copper `0x56c79a`,
  blackiron `0x8ca6f3`). **PROPOSAL:** Primary lane renders a subtle colour wash
  on the rock face within `SEAM_REACH` (3 m) of each seam position.
* **Vein text:** every `VEINS` entry carries a `text` string describing what lies
  behind the wall. **PROPOSAL:** Display this text as an inspect tooltip when the
  player is within `SEAM_REACH` and holds a pick, before breaking.
* **Mine curvature:** `mineCenter(z)` and `mineWidth(z)` produce a sinuous
  tunnel. **PROPOSAL:** Where `mineTierAt(z)` changes value, the primary lane
  could tint ambient light to the new ore's `color`, signalling a tier boundary.
* **Zone band summary:** `zoneBand(zone)` returns `{ lo, hi, ores }`.
  **PROPOSAL:** Surface `lo`/`hi` in a zone-entry HUD hint so the player knows
  what pick tier the land demands.

---

## 6. Acceptance Checks

| # | Check | Grounded in |
|---|-------|-------------|
| 1 | A pick with `tier < ORES[ore].tier` deals 0 damage (`seamDamage` returns 0). | `seamDamage()` |
| 2 | A vein refuses to break when `pickTier < v.tier`; message names the required tool (`veinRefusal`). | `veinRefusal()` |
| 3 | Each zone's seam set spans exactly the tiers returned by `zoneBand(zone)`. | `zoneBand()` |
| 4 | `pickFor(tier)` never returns a soulbound pick when a craftable one exists at that tier. | `pickFor()` sort order |
| 5 | Vein loot arrays contain no duplicates and every item id matches an `ITEMS` key. | `VEINS[].loot` |
| 6 | `mineTierAt(z)` returns `null` in dead stretches and the correct tier near seams. | `mineTierAt()` |
| 7 | `broken(mg, id)` correctly gates repeat collection of vein loot. | `broken()` |
| 8 | Stevie's fight is reachable only after tier-7 materials are available (post-`waste` zone vein). | `v_waste_ossuary` requires tier 7 |

---

## 7. Stevie — Final Boss Notes

Stevie sits beyond the highest material tier. The `waste` zone vein
(`v_waste_ossuary`, tier 7) demands the Soulbreaker Pickaxe and yields
`graveiron` + consumables. This is the last crafting input before the Stevie
encounter. No higher tier exists in `ORES`; Stevie is the ceiling.

**PROPOSAL:** The terrain around Stevie's arena should incorporate tier-7
`graveiron` colour (`0xce9af4`) into rock surfaces, visually confirming the
player has reached the end of the material chain.

---

## 8. Open Questions for Primary Lane

1. Should `SEAM_REACH` (3 m) double as the interaction radius for vein inspect
   tooltips, or does the primary lane want a separate constant?
2. The `face` boolean on seams controls wall-mount orientation — does the terrain
   engine need additional normal data per seam for the colour-wash proposal?
3. Is there a HUD hook for `zoneBand` data, or should this lane draft one?

---

*End of support document — 108 lines*
