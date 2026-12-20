# Armour Material Demand Support

Support document for the primary terrain lane.
Grounded in `web/src/game/data/mining.ts`. All symbols cited from that file.

---

## 1. Ore Tier Ladder and Boss-Gated Progression

`ORES` defines a strict tier integer per ore. The tiers present in the codebase are:

| Tier | Ores (by `ORES` key) | Material item id | Yield |
|------|----------------------|------------------|-------|
| 2 | `stone`, `copper`, `tin` | `mat_stone`, `mat_copper`, `mat_tin` | 3, 3, 3 |
| 3 | `coal`, `amethyst` | `mat_coal`, `gem_amethyst` | 3, 1 |
| 4 | `iron`, `silver`, `gold` | `mat_iron`, `mat_silver`, `mat_gold` | 3, 2, 2 |
| 6 | `blackiron`, `sapphire`, `ruby` | `mat_black_iron`, `gem_sapphire`, `gem_ruby` | 2, 1, 1 |
| 7 | `graveiron` | `mat_grave_iron` | 2 |

Armour tiers must map one-to-one onto these ore tiers. No filler materials or
synthetic ids should be introduced; every armour recipe must consume only the
`item` ids already listed in `ORES` (and `mat_steel` / `mat_ember_shard` from
`VEINS` loot tables).

Boss order gates which pick tier the player holds (`pickFor` returns the
lowest-tier non-soulbound pick for a given tier). A boss must be defeated
before the player can wield the pick that opens the next ore tier, so armour
of tier N is only craftable after the boss that unlocks tier-N mining.

## 2. Zone Band Pacing

`zoneBand` returns `{ lo, hi, ores }` per zone. The existing zone layout is:

| Zone | Ore tiers (lo–hi) | Key ores |
|------|--------------------|----------|
| `over` | 2 | `stone`, `copper`, `tin` |
| `kingdom` | 2–4 | `stone`, `copper`, `coal`, `iron`, `silver` |
| `hunt` | 3–4 | `coal`, `iron` |
| `mire` | 4–6 | `iron`, `blackiron` |
| `mine` | 2–7 | full ladder, depth-gated via `mineTierAt` |

Armour demand must respect these bands: a player should be able to gather
enough material for the current-tier armour set within the zone(s) they have
already unlocked, without needing to grind respawns excessively.

## 3. Seam Respawn and Demand Budget

`SEAM_RESPAWN_SECONDS` is **150 s**. Each seam yields `ORES[ore].yield` units
per full depletion (`hits` swings at `seamDamage` rate). `seamDrops` also
awards 1 `mat_stone` as a by-product for every non-stone ore.

**PROPOSAL:** Define each armour piece's material cost so that a full set
(head, chest, legs, feet) requires no more than **3 full respawn cycles** of
the seams available in the relevant zone band. Calculate budget as:

    seams_in_band × yield_per_seam × 3 cycles ≥ total_set_cost

This keeps demand pacing tight to exploration rather than respawn-camping.

## 4. Vein Rewards as Tier Punctuation

`VEINS` give one-time loot behind breakable walls, gated by pick tier:

| Vein id | Zone | Tier gate | Notable loot |
|---------|------|-----------|--------------|
| `v_over_quarry` | `over` | 2 | `mat_copper` ×5, `mat_coal` ×3 |
| `v_king_cellar` | `kingdom` | 3 | `mat_iron` ×5, `mat_coal` ×5 |
| `v_hunt_den` | `hunt` | 4 | `mat_steel` ×3, `mat_ember_shard` ×2 |
| `v_mire_vault` | `mire` | 6 | `mat_steel` ×5 |
| `v_waste_ossuary` | `waste` | 7 | `mat_grave_iron` ×5 |

**PROPOSAL:** Treat vein loot as a one-time subsidy that covers roughly one
armour piece at the corresponding tier. Recipe costs should account for this
so the vein feels rewarding but not sufficient for a full set.

## 5. Preserving Existing Ids and Saves

- All ore `item` ids (`mat_stone`, `mat_copper`, `mat_tin`, `mat_coal`,
  `mat_iron`, `mat_black_iron`, `mat_grave_iron`, `mat_silver`, `mat_gold`,
  `mat_steel`, `mat_ember_shard`) and gem ids (`gem_amethyst`, `gem_sapphire`,
  `gem_ruby`) are already in player inventories and codex saves.
- `SeamState` (`{ left, resetAt }`) is persisted per seam `id`. The `id`
  format is `seam_{zone}_{ore}_{index}` (built by `seamField`).
- `broken` tracks vein ids in a `string[]` on the codex.
- **No existing id may be renamed, removed, or re-keyed.** New armour item ids
  may be added but must not collide with any id above.

## 6. No Filler Materials

Every material consumed by an armour recipe must already appear as an `item`
in `ORES` or as loot in `VEINS`. Do not invent intermediate "ingot" or
"refined" ids unless the primary lane adds them to `ITEMS` first.

**PROPOSAL:** If a refining step is desired (e.g. ore → ingot), the primary
lane should add the new item id to `ITEMS` and a corresponding entry in the
crafting system before armour recipes reference it. This document does not
prescribe those ids.

## 7. Gem Socket Consideration

Gems (`gem_amethyst` tier 3, `gem_sapphire` tier 6, `gem_ruby` tier 6) have
yield 1 and high hit counts. They are scarce by design.

**PROPOSAL:** Gems should be optional socket materials for armour, not
required for base crafting. This preserves their rarity as a prestige path
rather than a gate.

## 8. Acceptance Checks

1. Every armour recipe references only ids present in `ORES[*].item` or `VEINS[*].loot`.
2. No armour of tier N is craftable without a pick of tier ≥ N (enforced by `seamDamage` returning 0).
3. Full-set material cost ≤ 3× respawn-cycle yield of the zone band (`zoneBand`).
4. Vein loot (`VEINS`) covers ≈ 1 piece per tier; remaining pieces require seam farming.
5. Existing `SeamState`, seam ids, and `broken` vein ids unchanged after integration.
6. `pickFor(tier)` still resolves correctly for every ore tier in `ORES`.
7. No new material ids introduced without primary-lane sign-off.
8. Save migration: loading a pre-patch codex with no armour data causes no errors.

---

*Transfer-ready for primary terrain lane. All proposals marked PROPOSAL.*
