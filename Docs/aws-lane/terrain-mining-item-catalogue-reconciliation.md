# Mining Item Catalogue Reconciliation Checklist

> **Scope:** Mined materials, mining tools, and refined outputs only.
> This is explicitly **not** an equipment-id audit.
> All references grounded in `web/src/game/data/mining.ts`.

---

## 1 Purpose

Ensure every item id referenced by the mining system has exactly one
corresponding entry in the main item catalogue (`ITEMS`), that no
duplicate or orphan ids exist, and that save-file references remain
stable throughout any catalogue tidy-up.

---

## 2 Ore-Yield Items (from `ORES`)

Each value in the `ORES` record carries an `item` string that must
resolve in the catalogue. The full set referenced in `mining.ts`:

| Ore key | `item` id | `yield` | Notes |
|------------|---------------------|---------|---------------------------|
| stone | `mat_stone` | 3 | Also a secondary drop |
| copper | `mat_copper` | 3 | |
| coal | `mat_coal` | 3 | |
| iron | `mat_iron` | 3 | |
| blackiron | `mat_black_iron` | 2 | |
| graveiron | `mat_grave_iron` | 2 | |
| tin | `mat_tin` | 3 | |
| amethyst | `gem_amethyst` | 1 | Gem, not mat prefix |
| silver | `mat_silver` | 2 | |
| gold | `mat_gold` | 2 | |
| sapphire | `gem_sapphire` | 1 | Gem, not mat prefix |
| ruby | `gem_ruby` | 1 | Gem, not mat prefix |

### Checklist

- [ ] Every `item` id above exists in `ITEMS` exactly once.
- [ ] No two ore keys map to the same `item` id.
- [ ] `mat_stone` (secondary drop in `seamDrops`) is not accidentally
      duplicated under a second id such as `mat_rock` or similar.
- [ ] Gem-prefix items (`gem_amethyst`, `gem_sapphire`, `gem_ruby`)
      are not duplicated under `mat_` variants in the catalogue.

---

## 3 Vein Loot Items (from `VEINS`)

The `VEINS` array adds loot ids not present in `ORES`:

| Vein id | Extra loot ids | Source |
|---------------------|-------------------------------|---------------------|
| `v_over_quarry` | `coin_crown` | currency |
| `v_king_cellar` | `coin_crown` | currency |
| `v_hunt_den` | `mat_steel`, `mat_ember_shard`| refined / material |
| `v_mire_vault` | `cons_greater_draught` | consumable |
| `v_waste_ossuary` | `cons_last_rites` | consumable |

### Checklist

- [ ] `mat_steel` exists once in the catalogue (refined output, not a
      duplicate of `mat_iron`).
- [ ] `mat_ember_shard` exists once; confirm no alias like
      `mat_embershard` or `mat_ember`.
- [ ] `mat_grave_iron` (also an ore yield) is not duplicated by a
      `mat_graveiron` variant.
- [ ] `cons_greater_draught` and `cons_last_rites` each exist once.
- [ ] `coin_crown` exists once as a currency entry.

---

## 4 Mining Tools

`pickFor()` in `mining.ts` filters `ITEMS` by `moveset.includes("pick")`.
The `VEINS` entries name specific picks in their `needs` strings:

- *"a Stone Pick"* — tier 2
- *"a Copper Pick"* — tier 3
- *"an Iron Pick"* — tier 4
- *"the Fangbreaker Pickaxe"* — tier 6
- *"the Soulbreaker Pickaxe"* — tier 7

### Checklist

- [ ] Each named pick resolves to exactly one `ITEMS` entry with the
      matching `tier` and a `moveset` containing `"pick"`.
- [ ] No two catalogue entries share the same pick name at the same tier.
- [ ] `pickFor()` returns the expected id for tiers 2–7; verify no
      tier gap leaves `null` unexpectedly.
- [ ] Soulbound picks (`Fangbreaker`, `Soulbreaker`) have
      `soulbound: true` so `pickFor()` prefers craftable picks first.

---

## 5 Duplicate & Orphan Detection

- [ ] Run a full-catalogue scan: no id appears more than once.
- [ ] Every `mat_*` and `gem_*` id referenced in §2–§3 has at least
      one acquisition path (ore seam, vein, or recipe).
- [ ] No catalogue `mat_*` / `gem_*` entry is unreferenced by any
      seam, vein, recipe, or shop — flag as potential filler.

---

## 6 Save-File Stability

- [ ] **PROPOSAL:** Before removing or renaming any id, grep persisted
      save structures (`SeamState`, codex `mg` arrays, inventories)
      for that id string.
- [ ] **PROPOSAL:** If a duplicate is found, keep the id already
      present in saves and alias-redirect the other rather than
      deleting it outright.
- [ ] `broken()` in `mining.ts` checks `mg?.includes(id)` against
      vein ids — do not change any `v_*` id in `VEINS`.

---

## 7 Proposals for Primary Lane

1. **PROPOSAL:** Add a build-time lint that asserts every `ORES[*].item`
   and every `VEINS[*].loot[][0]` resolves in `ITEMS`.
2. **PROPOSAL:** Add a uniqueness assertion: no two `ITEMS` entries
   share the same id string.
3. **PROPOSAL:** Tag each catalogue entry with an `acquiredVia` enum
   (`seam | vein | craft | shop | drop`) so orphan detection is
   machine-checkable rather than manual.

---

*Document is transfer-ready for the primary lane. No game code has
been modified; all symbols and paths reference `web/src/game/data/mining.ts`.*
