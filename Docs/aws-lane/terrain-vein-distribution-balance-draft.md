# Vein Distribution Balance Draft

> **Status:** DRAFT — transfer-ready for primary (terrain) lane.
> **Source of truth:** `web/src/game/data/mining.ts` (all symbols, coordinates, ids cited verbatim).

---

## 1. Terminology

| Term | Definition (per source) |
|------|------------------------|
| **Seam** | A respawning ore node (`Seam` type). Placed by `seamField` / `lode` helpers. |
| **Vein** | A one-time hidden breakable wall (`Vein` type, `VEINS` array). Single-player only; state kept in codex. |
| **Ore tier** | `ORES[ore].tier` — determines which pick can damage it (`seamDamage`). |
| **Pick tier** | `ITEMS` tier of the equipped pick; must be ≥ ore tier to deal any damage. |

---

## 2. Exposed Seams — Current Frequency by Zone & Depth

Counts taken directly from the `SEAMS` array:

| Zone | Ores present (tier) | Seam count | Cluster sizes |
|------|---------------------|------------|---------------|
| `over` | stone(2), copper(2), tin(2) | 6 + 5 + 2 = 13 | 2–6 per ore |
| `kingdom` | stone(2), copper(2), coal(3), iron(4), silver(4) | 4 + 3 + 3 + 3 + 2 = 15 | 2–4 per ore |
| `hunt` | coal(3), iron(4) | 3 + 3 = 6 | 3 each |
| `mire` | iron(4), blackiron(6) | 3 + 2 = 5 | 2–3 per ore |
| `mine` | stone(2)→ruby(6) | 3+4+4+4+3+3+3+2+3+2+1+1 = 33 | see §3 |

### Mine depth tiers (z-axis, via `lode`)

Depth increases with z. `mineTierAt` scans ±`span` metres.

| Approx z-range | Ores | Tier |
|----------------|------|------|
| 8–21 | stone | 2 |
| 11–30 | copper, tin | 2 |
| 28–47 | coal, amethyst | 3 |
| 43–59 | iron | 4 |
| 51–69 | silver, gold | 4–4 |
| 62–71 | blackiron | 6 |
| 74–86 | graveiron, sapphire, ruby | 6–7 |

---

## 3. Hidden Veins — Current Frequency

From `VEINS` (5 entries):

| Id | Zone | Tier | Pick gate (`needs`) | Notable loot |
|----|------|------|---------------------|-------------|
| `v_over_quarry` | over | 2 | Stone Pick | `mat_copper`×5, `mat_coal`×3 |
| `v_king_cellar` | kingdom | 3 | Copper Pick | `mat_iron`×5, `mat_coal`×5 |
| `v_hunt_den` | hunt | 4 | Iron Pick | `mat_steel`×3, `mat_ember_shard`×2 |
| `v_mire_vault` | mire | 6 | Fangbreaker Pickaxe | `mat_steel`×5, `cons_greater_draught`×2 |
| `v_waste_ossuary` | waste | 7 | Soulbreaker Pickaxe | `mat_grave_iron`×5, `cons_last_rites`×2 |

**Hidden-to-exposed ratio:** 1 vein per zone that has seams (except `mine` has 0 veins). `waste` has a vein but no seams.

---

## 4. Depletion & Anti-Farm Rules (current)

* **Seam respawn:** `SEAM_RESPAWN_SECONDS = 150` (2 min 30 s), uniform across all ores.
* **Seam reach:** `SEAM_REACH = 3` — player must be within 3 m.
* **Hit budget:** `ORES[ore].hits` (3–7); damage per swing from `seamDamage` is `min(2, 1 + pickTier − oreTier)`, so an over-levelled pick halves the swings but caps at 2 damage.
* **Yield:** `ORES[ore].yield` (1–3 units); non-stone ores also drop 1 `mat_stone` (`seamDrops`).
* **Veins:** one-time break; tracked by id in codex (`broken` helper). No respawn.

---

## 5. PROPOSAL — Balance Adjustments

### 5a. Seam respawn scaling by tier

> **PROPOSAL:** Replace the flat 150 s respawn with a per-tier formula:
> `respawnSeconds = SEAM_RESPAWN_SECONDS + 30 × (oreTier − 2)`
>
> | Tier | Current | Proposed |
> |------|---------|----------|
> | 2 | 150 s | 150 s |
> | 3 | 150 s | 180 s |
> | 4 | 150 s | 210 s |
> | 6 | 150 s | 270 s |
> | 7 | 150 s | 300 s |

Rationale: higher-tier ores already have higher `hits`; longer respawn further limits farm rate for rare materials (`mat_grave_iron`, gems).

### 5b. Mine vein addition

> **PROPOSAL:** Add one hidden `Vein` inside the mine (zone `"mine"`), tier 4, gated by an Iron Pick, rewarding `mat_silver`×3 + `mat_gold`×2 + `coin_crown`×150. This closes the mine's 0-vein gap.

### 5c. Cluster-size guideline

> **PROPOSAL:** Cap surface-zone clusters at **4 seams per ore per zone**. `over.stone` (currently 6) would shed 2 nodes; `kingdom.stone` (4) stays. Mine lodes are exempt (tunnel layout).

### 5d. Anti-farm cooldown per seam per player

> **PROPOSAL:** After a seam is depleted, the same player cannot re-mine it for `respawnSeconds × 1.5` even if the seam visually respawns earlier for other players. Enforced via `SeamState.resetAt` per-player timestamp.

---

## 6. Acceptance Checks

1. **Tier coverage:** every ore in `ORES` appears in at least one `SEAMS` entry — verify with `zoneBand` returning non-null for each zone that should have mining.
2. **Pick gate consistency:** for each `Vein`, `pickFor(v.tier)` returns a non-null item whose tier ≥ `v.tier`; `veinRefusal` returns `null` when that pick is equipped.
3. **Respawn math (if §5a adopted):** no tier produces a respawn > 300 s; tier-2 respawn unchanged at 150 s.
4. **Cluster cap (if §5c adopted):** `SEAMS.filter(s => s.zone === z && s.ore === o).length <= 4` for every surface zone.
5. **Mine vein (if §5b adopted):** `VEINS.find(v => v.zone === "mine")` is defined; `broken` correctly gates it.
6. **Anti-farm (if §5d adopted):** `SeamState.resetAt` is compared against current time with the 1.5× multiplier; unit test confirms early re-mine is rejected.
7. **Drop integrity:** `seamDrops` returns only item ids present in `ITEMS`; yields match `ORES[ore].yield`.
8. **No coordinate invention:** all seam/vein positions in code match this doc (doc must not add literal coordinates).

---

*End of draft. All proposals require primary-lane review before any code change.*
