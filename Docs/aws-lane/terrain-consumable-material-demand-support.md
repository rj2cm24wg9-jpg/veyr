# Consumable & Material Demand Support — Boss-Fight Pacing

> **Lane role:** Support document for the primary (terrain) lane.
> All references grounded in `web/src/game/data/mining.ts`.
> Items marked **PROPOSAL** require primary-lane sign-off before implementation.

---

## 1  Source of Truth — Mined Materials

The `ORES` constant (`mining.ts`) defines every mineable material and its tier:

| Tier | Ores (by `ORES` key) | Primary item id |
|------|----------------------|-----------------|
| 2 | `stone`, `copper`, `tin` | `mat_stone`, `mat_copper`, `mat_tin` |
| 3 | `coal`, `amethyst` | `mat_coal`, `gem_amethyst` |
| 4 | `iron`, `silver`, `gold` | `mat_iron`, `mat_silver`, `mat_gold` |
| 6 | `blackiron`, `sapphire`, `ruby` | `mat_black_iron`, `gem_sapphire`, `gem_ruby` |
| 7 | `graveiron` | `mat_grave_iron` |

Seam yields are set per ore (`yield` field in `ORES`); gems yield 1, metals yield 2–3.
`SEAM_RESPAWN_SECONDS` is 150 s — the natural pacing heartbeat.

---

## 2  Vein Loot as Boss-Prep Consumable Source

`VEINS` in `mining.ts` already gate one-time loot behind pick tiers in strict ascending order:

| Vein id | Zone | Tier | Key consumable loot | Intended boss order |
|---------|------|------|---------------------|---------------------|
| `v_over_quarry` | `over` | 2 | `mat_copper` ×5, `mat_coal` ×3 | 1st boss |
| `v_king_cellar` | `kingdom` | 3 | `mat_iron` ×5, `mat_coal` ×5 | 2nd boss |
| `v_hunt_den` | `hunt` | 4 | `mat_steel` ×3, `mat_ember_shard` ×2 | 3rd boss |
| `v_mire_vault` | `mire` | 6 | `mat_steel` ×5, `cons_greater_draught` ×2 | 4th boss |
| `v_waste_ossuary` | `waste` | 7 | `mat_grave_iron` ×5, `cons_last_rites` ×2 | Final boss (hardest) |

The tier column already enforces strict ordering: a player cannot open a later vein
without a pick whose tier meets or exceeds the wall (`veinRefusal` logic).

---

## 3  Demand Curve — No Grind

### 3.1  Seam density per zone (`SEAMS` array, `mining.ts`)

`zoneBand()` returns `{ lo, hi, ores }` per zone. Each zone's seam count is finite and
hand-placed; combined with `SEAM_RESPAWN_SECONDS = 150`, throughput is capped naturally.

### 3.2  Mine depth progression

`lode()` places mine seams at increasing `z` depths. `mineTierAt()` reports the working
tier within a span. Ore tiers rise monotonically with depth:

- `stone`/`copper`/`tin` → shallow (z ≈ 8–26)
- `coal`/`amethyst` → mid (z ≈ 28–47)
- `iron`/`silver` → mid-deep (z ≈ 43–69)
- `blackiron`/`gold` → deep (z ≈ 62–76)
- `graveiron`/`sapphire`/`ruby` → deepest (z ≈ 74–86)

This ensures material availability tracks boss order without requiring repeat farming.

### 3.3  **PROPOSAL** — Consumable recipe costs

> Tie consumable crafting costs to the exact `item` ids already in `ORES` and vein loot.
> Each boss-prep consumable should require materials from the *current* tier zone only,
> never from a later zone. Example: a pre-boss-3 consumable uses `mat_iron` + `mat_coal`
> (tier 3–4 ores available in `kingdom` and `hunt`), not `mat_black_iron` (tier 6).

### 3.4  **PROPOSAL** — Demand cap per boss

> Cap the total material units needed for a full consumable loadout at ≤ 3× the combined
> one-time vein yield for that tier. This guarantees a player who opens the vein and mines
> nearby seams through ≤ 2 respawn cycles has enough, preventing grind.

---

## 4  Save & ID Integrity

- Vein break state is tracked via `broken(mg, id)` (`mining.ts`); `mg` is the codex array
  stored on-device. All five vein ids (`v_over_quarry` … `v_waste_ossuary`) must be
  preserved exactly as defined in `VEINS`.
- Seam ids follow the pattern `seam_{zone}_{ore}_{index}` (built by `seamField`).
  `SeamState` (`{ left, resetAt }`) is keyed by these ids. **Do not rename or reorder
  the `SEAMS` array**; doing so changes indices and invalidates saves.
- **PROPOSAL** — Any new consumable ids added for boss-prep items should follow the
  existing `cons_` prefix convention (see `cons_greater_draught`, `cons_last_rites`).

---

## 5  Final Boss Is Hardest — Verification

`v_waste_ossuary` is tier 7, the highest tier in `ORES` (`graveiron`). `veinRefusal`
returns a blocking message for any pick below tier 7. The `needs` string references
"the Soulbreaker Pickaxe". No other vein or ore exceeds tier 7, confirming the final
boss gate is the hardest.

---

## 6  Acceptance Checks

| # | Check | Grounded in |
|---|-------|-------------|
| 1 | Each boss-prep consumable requires only materials from current-or-earlier tier zones | `ORES` tier field, `zoneBand()` |
| 2 | Vein tier order matches boss order (2 → 3 → 4 → 6 → 7) | `VEINS` array |
| 3 | Final boss vein (`v_waste_ossuary`) has the highest tier (7) | `VEINS`, `ORES` |
| 4 | Total material demand per boss ≤ 3× vein yield for that tier | **PROPOSAL §3.4** |
| 5 | `SEAM_RESPAWN_SECONDS` (150) limits farming; ≤ 2 cycles suffice | `SEAM_RESPAWN_SECONDS`, §3.4 |
| 6 | No vein ids renamed; `broken()` saves remain valid | `VEINS` ids, `broken()` |
| 7 | No seam array reorder; `SeamState` saves remain valid | `seamField` index contract |
| 8 | New consumable ids use `cons_` prefix | Existing convention in `VEINS` loot |
| 9 | `veinRefusal` blocks under-tiered picks for every vein | `veinRefusal()` logic |
| 10 | No terrain-engine code modified by this lane | Lane boundary rule |

---

*End of document. All proposals require primary-lane approval before merge.*
