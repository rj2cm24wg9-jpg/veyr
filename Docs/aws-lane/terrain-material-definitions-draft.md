# PROPOSAL — Terrain Material Definitions for Destructible Excavation

> **Status:** PROPOSAL — for review by the primary terrain-engine lane.
> **Source of truth:** `web/src/game/data/mining.ts` (symbols cited inline).

---

## 1. Existing Ore/Material Inventory

Every entry in the `ORES` record (`web/src/game/data/mining.ts → ORES`) is listed below.

| Ore key        | `tier` | `hits` | `item` (drop id)       | `yield` | `color`    |
|----------------|--------|--------|------------------------|---------|------------|
| `stone`        | 2      | 3      | `mat_stone`            | 3       | `0xc6bdb1` |
| `copper`       | 2      | 4      | `mat_copper`           | 3       | `0x56c79a` |
| `coal`         | 3      | 4      | `mat_coal`             | 3       | `0x818498` |
| `iron`         | 4      | 5      | `mat_iron`             | 3       | `0xd99c72` |
| `blackiron`    | 6      | 6      | `mat_black_iron`       | 2       | `0x8ca6f3` |
| `graveiron`    | 7      | 7      | `mat_grave_iron`       | 2       | `0xce9af4` |
| `tin`          | 2      | 4      | `mat_tin`              | 3       | `0xc9cfd4` |
| `amethyst`     | 3      | 5      | `gem_amethyst`         | 1       | `0xa066d6` |
| `silver`       | 4      | 5      | `mat_silver`           | 2       | `0xeef2f6` |
| `gold`         | 4      | 6      | `mat_gold`             | 2       | `0xf0c94a` |
| `sapphire`     | 6      | 7      | `gem_sapphire`         | 1       | `0x3f6fd8` |
| `ruby`         | 6      | 7      | `gem_ruby`             | 1       | `0xd63a4a` |

### Existing behavioural functions (same file)

| Symbol            | Purpose                                              |
|-------------------|------------------------------------------------------|
| `seamDamage`      | Returns 0 when `pickTier < ore.tier`; else `min(2, 1 + pickTier − ore.tier)`. |
| `seamDrops`       | Returns `[[item, yield]]`; stone also drops only itself; all others add `["mat_stone", 1]`. |
| `SEAM_RESPAWN_SECONDS` | Fixed 150 s cooldown per seam.                  |
| `SEAM_REACH`      | Interaction distance: 3 m.                           |
| `SeamState`       | `{ left: number; resetAt: number }` — remaining HP + respawn timestamp. |

### Vein (one-time breakable walls) — `VEINS` array

| `id`                | `zone`   | `tier` | `needs` (flavour)              | `loot` (item, qty) tuples |
|---------------------|----------|--------|--------------------------------|---------------------------|
| `v_over_quarry`     | `over`   | 2      | a Stone Pick                   | `mat_copper 5, mat_coal 3, coin_crown 30` |
| `v_king_cellar`     | `kingdom`| 3      | a Copper Pick                  | `mat_iron 5, mat_coal 5, coin_crown 70` |
| `v_hunt_den`        | `hunt`   | 4      | an Iron Pick                   | `mat_steel 3, mat_ember_shard 2, coin_crown 110` |
| `v_mire_vault`      | `mire`   | 6      | the Fangbreaker Pickaxe        | `mat_steel 5, cons_greater_draught 2, coin_crown 180` |
| `v_waste_ossuary`   | `waste`  | 7      | the Soulbreaker Pickaxe        | `mat_grave_iron 5, cons_last_rites 2, coin_crown 300` |

---

## 2. Gap Analysis — Fields the Current Data Lacks

The following fields are **not present** anywhere in the source and would be
needed by a terrain-engine excavation system.

| Required field              | Current status | Notes |
|-----------------------------|----------------|-------|
| **Hardness / dig-time curve** | ❌ MISSING — `hits` is flat; no per-tool-tier time scaling. | `seamDamage` gives damage-per-swing but no swing-interval or time-to-break. |
| **Drop item per terrain voxel** | ⚠️ PARTIAL — `seamDrops` covers seams only; generic terrain (dirt, grass, bedrock) has no drop mapping. | |
| **Drop quantity per voxel**    | ⚠️ PARTIAL — `yield` exists for ores; no yield for non-ore terrain. | |
| **Stack / carry limits**       | ❌ MISSING — no stack-size or weight data in `ORES` or `ITEMS` reference. | |
| **Placement-back eligibility** | ❌ MISSING — no flag indicating whether a mined material can be re-placed as terrain. | |
| **Protected-anchor exemption** | ❌ MISSING — no data marks a voxel as indestructible or structure-anchored. | |
| **Respawn per-ore override**   | ⚠️ PARTIAL — `SEAM_RESPAWN_SECONDS` is a single global constant (150 s). | |
| **Visual shatter / particle color** | ⚠️ PARTIAL — `color` exists per ore but not for non-ore terrain types. | |

---

## 3. PROPOSAL — Additional Definition Fields per Terrain Material

Each terrain material definition should be extended with the fields below.
All values are illustrative; the primary lane owns final tuning.

### 3a. Proposed schema additions (on existing ore keys)

```text
type TerrainMaterialExt = {
  /* existing fields from ORES: tier, hits, item, yield, color */

  /** Seconds-per-swing at each tool tier (index 0 = bare hand). */
  digTime: number[];

  /** Total swings to break at the material's own tier (scales via seamDamage). */
  // Already partially covered by `hits`; formalise as canonical field.

  /** Can the dropped item be placed back as terrain? */
  placeable: boolean;

  /** Maximum stack size in inventory. */
  stackMax: number;

  /** Weight-per-unit for carry-limit systems (arbitrary units). */
  carryWeight: number;

  /** Exempt from destruction when within N voxels of a protected anchor. */
  anchorExempt: boolean;

  /** Per-ore respawn override in seconds; null falls back to SEAM_RESPAWN_SECONDS. */
  respawnOverride: number | null;
};
```

### 3b. Proposed non-ore terrain materials (NEW — do not yet exist in code)

These ids are **proposals only**; they are not present in any source file.

| Proposed id     | Tier | Suggested hits | Drop item (proposed) | Yield | Placeable | Anchor-exempt |
|-----------------|------|----------------|----------------------|-------|-----------|---------------|
| `terrain_dirt`  | 1    | 2              | `mat_dirt` (new)     | 1     | yes       | no            |
| `terrain_grass` | 1    | 2              | `mat_dirt` (new)     | 1     | yes       | no            |
| `terrain_sand`  | 1    | 2              | `mat_sand` (new)     | 1     | yes       | no            |
| `terrain_clay`  | 2    | 3              | `mat_clay` (new)     | 1     | yes       | no            |
| `terrain_bedrock`| —   | indestructible | —                    | —     | no        | yes           |

### 3c. Hardness / dig-time proposal (seconds per swing by tool tier)

Derived from `seamDamage` (`web/src/game/data/mining.ts → seamDamage`): a tool
below the ore's tier deals 0 damage; at-tier deals 1; above-tier deals 2.
Proposed swing intervals give the primary lane a time-to-break curve.

| Ore tier | Bare hand | Tier 2 pick | Tier 3 | Tier 4 | Tier 6 | Tier 7 |
|----------|-----------|-------------|--------|--------|--------|--------|
| 1        | 1.2 s     | 0.6 s       | 0.5 s  | 0.4 s  | 0.3 s  | 0.3 s  |
| 2        | —         | 1.0 s       | 0.7 s  | 0.5 s  | 0.4 s  | 0.3 s  |
| 3        | —         | —           | 1.0 s  | 0.7 s  | 0.5 s  | 0.4 s  |
| 4        | —         | —           | —      | 1.0 s  | 0.6 s  | 0.5 s  |
| 6        | —         | —           | —      | —      | 1.0 s  | 0.7 s  |
| 7        | —         | —           | —      | —      | —      | 1.0 s  |

("—" = no damage; swing still animates but ore is unaffected, per `seamDamage` returning 0.)

---

## 4. Open Questions for Primary Lane

1. Should `hits` remain the canonical HP field, or be replaced by a new `hp` to
   avoid confusion with the proposed `digTime` array?
2. Veins (`VEINS`) are one-shot; should excavation terrain support a similar
   permanent-break mode, or only the respawning `SeamState` model?
3. `pickFor` (`web/src/game/data/mining.ts → pickFor`) resolves the cheapest
   pick for a tier. Should the terrain engine expose this to UI tooltips, or
   keep it game-logic-only?
4. The mine shape helpers (`mineCenter`, `mineWidth`) define tunnel geometry.
   Does the terrain engine need these, or will it consume a baked heightmap?
5. Stack/carry values need alignment with the inventory system in `ITEMS`
   (`web/src/game/data/items.ts`). No stack data was found in the read-only
   reference; confirm whether it lives elsewhere.
