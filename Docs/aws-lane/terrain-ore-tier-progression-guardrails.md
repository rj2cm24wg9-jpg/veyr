# Ore Tier Progression Guardrails

> **Lane:** Terrain (supporting) → Primary (terrain engine owner)
> **Source of truth:** `web/src/game/data/mining.ts`
> **Rule:** This document proposes no code changes. All symbols, ids, tiers, and yields cited below are read directly from the source file.

---

## 1. Existing Ore Inventory (exhaustive — no filler)

Every ore id in `ORES` serves a distinct material or gem role. There are exactly twelve:

| Ore id | Tier | Hits | Item dropped | Yield | Purpose (recipe interconnect) |
|---|---|---|---|---|---|
| `stone` | 2 | 3 | `mat_stone` | 3 | Base building material; bonus drop from every non-stone seam (`seamDrops`) |
| `copper` | 2 | 4 | `mat_copper` | 3 | Entry-level metal; first pick/tool crafting gate |
| `tin` | 2 | 4 | `mat_tin` | 3 | Alloy partner for copper (bronze path) |
| `coal` | 3 | 4 | `mat_coal` | 3 | Fuel for smelting; gates iron-tier recipes |
| `amethyst` | 3 | 5 | `gem_amethyst` | 1 | Low-tier gem; enchant/trade sink |
| `iron` | 4 | 5 | `mat_iron` | 3 | Mid-game structural metal |
| `silver` | 4 | 5 | `mat_silver` | 2 | Precious metal; economy/enchant recipes |
| `gold` | 4 | 6 | `mat_gold` | 2 | High-value economy metal |
| `blackiron` | 6 | 6 | `mat_black_iron` | 2 | Late-game alloy base |
| `sapphire` | 6 | 7 | `gem_sapphire` | 1 | High-tier gem; endgame enchant |
| `ruby` | 6 | 7 | `gem_ruby` | 1 | High-tier gem; endgame enchant |
| `graveiron` | 7 | 7 | `mat_grave_iron` | 2 | Terminal-tier metal; final crafting gate |

No new ore ids should be invented. Each id is already referenced by saves (`SeamState`, codex `broken` flags) and by `ITEMS` recipes.

---

## 2. Five Underground Layers (Lanternvein Mine)

Seams are placed with `lode()` which maps a depth `z` to a position via `mineCenter(z)` / `mineWidth(z)`. The five implicit layers, read from `SEAMS`, are:

| Layer | Approx depth z | Ores present | Tier band |
|---|---|---|---|
| Mouth | 8 – 21 | `stone`, `copper`, `tin` | 2 |
| Upper | 24 – 40 | `copper`, `coal`, `tin`, `amethyst` | 2 – 3 |
| Middle | 43 – 59 | `iron`, `silver` | 4 |
| Deep | 62 – 71 | `blackiron`, `silver`, `gold` | 4 – 6 |
| Abyss | 74 – 86 | `graveiron`, `sapphire`, `ruby`, `gold` | 6 – 7 |

`mineTierAt(z, span)` already exposes the highest ore tier within `span` metres of a depth, suitable for UI or gating checks.

---

## 3. Tier-Gating Mechanic

`seamDamage(ore, pickTier)` returns **0** when `pickTier < ORES[ore].tier`, meaning the player literally cannot harvest an ore above their pick tier. This is the hard gate. Damage scales as `Math.min(2, 1 + pickTier - ORES[ore].tier)`, rewarding over-tiered picks with faster breaks but capping at 2.

`pickFor(tier)` resolves the cheapest non-soulbound pick that can break a given tier, used for hint text.

Vein walls (`VEINS`) enforce the same gate via `veinRefusal(v, pickTier)` and display a human-readable `needs` string (e.g. `"the Fangbreaker Pickaxe"`).

---

## 4. Anti-Grind Pacing

| Mechanism | Symbol / constant | Effect |
|---|---|---|
| Respawn cooldown | `SEAM_RESPAWN_SECONDS = 150` | 2.5 min per seam; prevents camp-and-farm loops |
| Hit count scaling | `ORES[ore].hits` (3 → 7) | Higher-tier seams take longer to break even with the right pick |
| Yield tapering | `ORES[ore].yield` (3 → 1 for gems, 2 for late metals) | Rarer ores give fewer units per seam |
| Reach limit | `SEAM_REACH = 3` | Player must navigate to the seam; no ranged harvesting |
| Bonus stone only | `seamDrops` gives `["mat_stone", 1]` alongside the primary ore | No surprise bonus rares; predictable output |

**PROPOSAL:** Consider exposing `SEAM_RESPAWN_SECONDS` per-ore or per-tier so the primary lane can tune cooldowns independently for high-tier seams without touching low-tier pacing.

---

## 5. Surface Zone Bands

`zoneBand(zone)` returns `{ lo, hi, ores }` for each zone's seams. Current bands from `SEAMS`:

| Zone id | Ores (tier order) | Band lo–hi |
|---|---|---|
| `over` | `stone`, `copper`, `tin` | 2 – 2 |
| `kingdom` | `stone`, `copper`, `coal`, `iron`, `silver` | 2 – 4 |
| `hunt` | `coal`, `iron` | 3 – 4 |
| `mire` | `iron`, `blackiron` | 4 – 6 |
| `waste` | *(no seams; vein only — `v_waste_ossuary`, tier 7)* | — |
| `mine` | all twelve ores | 2 – 7 |

**PROPOSAL:** The `waste` zone has a tier-7 vein but zero seams. If the primary lane wants ambient mining there, seams of `graveiron` could be added to `SEAMS` using `seamField("waste", ...)` without new ore ids.

---

## 6. Save / Id Preservation Rules

- Every `Seam.id` is generated as `seam_${zone}_${ore}_${index}` by `seamField`. Reordering the `positions` array or inserting entries before existing ones **will shift indices and break saved `SeamState` maps**. New seams must be appended at the end of each `seamField` call.
- `VEINS[].id` values (`v_over_quarry`, `v_king_cellar`, `v_hunt_den`, `v_mire_vault`, `v_waste_ossuary`) are stored in the codex `broken` array via `broken(mg, id)`. These ids must never be renamed or removed.
- `ORES` keys are used as the `ore` field in saved `Seam` objects. Removing or renaming a key orphans save data.

**PROPOSAL:** Introduce a migration note in the primary lane's save-version manifest whenever `SEAMS` ordering changes, mapping old indices to new ones.

---

## 7. Interconnect Summary (ore → recipe chain)

Each ore's `item` feeds into `ITEMS` recipes (resolved via `pickFor` and crafting). The dependency chain enforces natural progression:

```
stone (t2) → stone pick → copper/tin (t2)
copper + tin (t2) → bronze tools → coal (t3)
coal + iron (t4) → steel tools → blackiron (t6)
blackiron (t6) → Fangbreaker pick → graveiron (t7)
gems (t3/t6) → enchants (parallel luxury track, not on critical pick path)
silver/gold (t4) → economy items (parallel wealth track)
```

No ore is orphaned; every one either gates the next pick tier or feeds a parallel progression track.

---

## 8. Acceptance Checks

1. **Hard gate holds:** For every `ore` in `ORES`, `seamDamage(ore, ORES[ore].tier - 1) === 0`.
2. **Correct pick resolution:** `pickFor(tier)` returns a non-soulbound pick for tiers 2 – 7, or `null` only when no pick exists at that tier.
3. **Layer monotonicity:** Within the mine, `mineTierAt(z)` never decreases as `z` increases (layers don't regress).
4. **Id stability:** No existing `Seam.id` or `Vein.id` string changes across a patch.
5. **Yield bounds:** `ORES[ore].yield` is ≥ 1 for all ores (no zero-yield seams).
6. **Respawn positive:** `SEAM_RESPAWN_SECONDS > 0`.
7. **Vein refusal text:** `veinRefusal(v, 0)` returns a non-null string for every `v` in `VEINS` (tier > 0 always).
8. **Zone band completeness:** `zoneBand(zone)` returns non-null for every zone that has entries in `SEAMS`.
