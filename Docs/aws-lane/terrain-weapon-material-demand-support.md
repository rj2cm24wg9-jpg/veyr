# Weapon Material Demand – Terrain Support Doc

> **Lane:** AWS / Terrain-support · **Status:** Transfer-ready for primary lane
> **Source of truth:** `web/src/game/data/mining.ts` (read-only reference)

---

## 1. Purpose

Document how mined and refined materials feed weapon tiers, how boss order
gates demand, how pacing avoids grind, and what the primary lane must
preserve in ids and saves.

---

## 2. Existing Material Ids (from `ORES`)

| Ore key | `item` id | `tier` | `yield` | Zones present |
|------------|----------------------|--------|---------|--------------------------|
| `stone` | `mat_stone` | 2 | 3 | over, kingdom, mine |
| `copper` | `mat_copper` | 2 | 3 | over, kingdom, mine |
| `tin` | `mat_tin` | 2 | 3 | over, mine |
| `coal` | `mat_coal` | 3 | 3 | kingdom, hunt, mine |
| `amethyst` | `gem_amethyst` | 3 | 1 | mine |
| `iron` | `mat_iron` | 4 | 3 | kingdom, hunt, mire, mine |
| `silver` | `mat_silver` | 4 | 2 | kingdom, mine |
| `gold` | `mat_gold` | 4 | 2 | mine |
| `blackiron` | `mat_black_iron` | 6 | 2 | mire, mine |
| `sapphire` | `gem_sapphire` | 6 | 1 | mine |
| `ruby` | `gem_ruby` | 6 | 1 | mine |
| `graveiron` | `mat_grave_iron` | 7 | 2 | mine |

No filler materials exist; every id above is already shipped. **Do not invent
new item ids.**

---

## 3. Tier → Boss Order → Material Gate

Ore `tier` in `ORES` doubles as the pick-tier gate (`seamDamage` returns 0
when `pickTier < ORES[ore].tier`). Boss order is therefore strict:

1. **Tier 2** – `stone`, `copper`, `tin` available with a starting stone pick.
2. **Tier 3** – `coal`, `gem_amethyst` require a copper-tier pick (`pickFor(3)`).
3. **Tier 4** – `iron`, `silver`, `gold` require an iron-tier pick (`pickFor(4)`).
4. **Tier 6** – `blackiron`, `sapphire`, `ruby` require the Fangbreaker pick (`pickFor(6)`).
5. **Tier 7** – `graveiron` requires the Soulbreaker pick (`pickFor(7)`).

Each boss must be defeated to obtain or craft the next pick tier, making the
final boss (tier 7 gate) the hardest. Weapons at each tier consume the
materials unlocked at that tier and below.

---

## 4. Vein Loot and One-Time Rewards

`VEINS` in `mining.ts` grant one-time material caches gated by pick tier:

| Vein id | `tier` | Key loot ids | Zone |
|---------------------|--------|--------------------------------------|---------|
| `v_over_quarry` | 2 | `mat_copper`, `mat_coal` | over |
| `v_king_cellar` | 3 | `mat_iron`, `mat_coal` | kingdom |
| `v_hunt_den` | 4 | `mat_steel`, `mat_ember_shard` | hunt |
| `v_mire_vault` | 6 | `mat_steel`, `cons_greater_draught` | mire |
| `v_waste_ossuary` | 7 | `mat_grave_iron`, `cons_last_rites` | waste |

Broken-vein state is tracked by the `broken()` helper against the player's
codex (`mg` string array). These ids must be preserved across saves.

---

## 5. Demand Pacing Without Grind

- **Seam respawn:** `SEAM_RESPAWN_SECONDS = 150` (2.5 min). Short enough
  that a player who returns to a zone after a boss fight finds seams ready.
- **Yield tuning:** common ores yield 3 per hit-cycle; rare ores (`blackiron`,
  `graveiron`, gems, `silver`, `gold`) yield 1–2. Weapon recipes should
  require ≤ 2 full seam cycles of the rarest ingredient so a player never
  needs more than ~5 min of mining per craft. **PROPOSAL:** primary lane
  audits weapon recipes against `yield` values to confirm this ceiling.
- **Bonus damage:** `seamDamage` grants up to 2 damage when `pickTier`
  exceeds ore tier, halving hit-cycles for earlier ores. Players revisiting
  low-tier seams finish faster.
- **Vein windfalls:** one-time vein loot (§4) front-loads roughly one
  weapon's worth of the next-tier material, reducing the first craft to a
  single seam visit. **PROPOSAL:** verify each vein's `loot` quantity
  covers ≥ 50 % of the cheapest weapon recipe at that tier.

---

## 6. Save and Id Preservation Rules

| Data | Storage key / symbol | Rule |
|------|----------------------|------|
| Seam depletion | `SeamState` (`left`, `resetAt`) | Ephemeral; resets on respawn timer. No migration needed. |
| Broken veins | `broken(mg, id)` where `mg: string[]` | Permanent per-device codex. Never remove or rename a vein `id`. |
| Seam ids | Format `seam_{zone}_{ore}_{i}` via `seamField` | Positional index `i`; appending new seams is safe, reordering is not. |
| Item ids | `ORES[ore].item` | Referenced by inventory and recipes. Never rename. |

**PROPOSAL:** add a startup assertion that every `Seam.id` and `Vein.id` in
the current build is a superset of the ids in the previous release, to catch
accidental reordering.

---

## 7. Mine Depth as Tier Ramp

`mineTierAt(z, span)` returns the highest ore tier within `span` metres of
depth `z`. The `lode` helper places seams along the procedural centre-line
(`mineCenter`, `mineWidth`). Depth progression in the mine:

| Approx depth (z) | Ore keys present | Tier |
|-------------------|----------------------------------|------|
| 8 – 21 | `stone`, `tin` | 2 |
| 12 – 37 | `copper`, `tin`, `amethyst` | 2–3 |
| 28 – 54 | `coal`, `iron` | 3–4 |
| 43 – 69 | `iron`, `silver`, `blackiron` | 4–6 |
| 62 – 83 | `blackiron`, `gold`, `graveiron` | 6–7 |
| 78 – 86 | `sapphire`, `ruby`, `graveiron` | 6–7 |

This ensures deeper mine exploration maps directly to higher weapon tiers.

---

## 8. Acceptance Checks

1. Every weapon recipe references only ids present in `ORES[*].item` or
   `VEINS[*].loot` — no filler materials.
2. `seamDamage` returns 0 for any pick below the ore's tier; no tier skip.
3. `pickFor(tier)` resolves a non-soulbound pick for tiers 2–7.
4. Vein `broken` state persists across reload; no duplicate loot.
5. Appending seams to `SEAMS` does not change existing positional indices.
6. `SEAM_RESPAWN_SECONDS` keeps mining wait under 3 min per cycle.
7. No weapon at tier N requires a material gated above tier N.
8. Final boss gate (tier 7 / `mat_grave_iron`) is reachable only after all
   prior bosses, confirming hardest-last ordering.

---

*End of document – no game-code edits proposed.*
