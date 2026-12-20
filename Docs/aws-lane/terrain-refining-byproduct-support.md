# Terrain Refining Byproduct Support

> **PROPOSAL** — design intent only. No implementation or game code.
> Supports Devin terrain/mining work and the master storyline.

---

## 1  Purpose

When a player refines raw ore at an E03 Smelter or E04 Alchemical Crucible,
the process must produce **meaningful secondary outputs** — slag,ite dust,
and trace metals — that feed back into building, consumable crafting, and
waste-disposal loops. Every byproduct must have at least one concrete use.
**No filler items.** If an item cannot justify a use, it must not exist.

---

## 2  Design Rules

| # | Rule |
|---|------|
| R-1 | Every byproduct item must have ≥ 1 crafting or building recipe that consumes it. |
| R-2 | Byproducts are **never** vendor-trash. If a byproduct loses all recipes in a future patch, remove the drop — do not leave it in loot tables. |
| R-3 | Item IDs are **permanent**. A retired ID is tombstoned; it must never be reassigned to a different item. |
| R-4 | Save files referencing a retired ID display the item as `[Defunct]` with zero gameplay effect; the stack is preserved for save-integrity. |
| R-5 | Byproduct drop rates are deterministic per refining recipe, not random, so players can plan material chains. |
| R-6 | Waste disposal (see §5) must carry a non-trivial resource cost to prevent infinite stockpiling of unwanted byproducts. |
| R-7 | If any boss encounter is referenced, the strict 15-boss order applies and Stevie is always boss 15 — the final and hardest. |

---

## 3  Byproduct Catalogue

### 3.1  Slag Variants

| Item ID | Name | Source Stage | Yield per Smelt | Primary Use |
|---------|------|-------------|-----------------|-------------|
| BYP-0010 | Iron Slag | E03 — iron ore | 2 units | Slag-ite mortar (building) |
| BYP-0011 | Dark Slag | E03 — shadow ore | 1 unit | Cursed foundation blocks |
| BYP-0012 |Ite-ite Slag | E04 — ite-crystal ore | 1 unit | Resonance paste (consumable) |

### 3.2  Dust Variants

| Item ID | Name | Source Stage | Yield per Smelt | Primary Use |
|---------|------|-------------|-----------------|-------------|
| BYP-0020 |Ite Dust | E03 — any ore | 1 unit | Lantern fuel (consumable) |
| BYP-0021 | Charite Dust | E04 — char-ore | 2 units | Smoke bombs (consumable) |
| BYP-0022 | Pale Dust | E04 — bone-ite ore | 1 unit | Bone-ite mortar (building) |

### 3.3  Secondary Metal Traces

| Item ID | Name | Source Stage | Yield per Smelt | Primary Use |
|---------|------|-------------|-----------------|-------------|
| BYP-0030 | Tin Trace | E03 — iron ore | 0–1 unit (weight 60 %) | Bronze alloy ingredient |
| BYP-0031 | Silver Trace | E03 — shadow ore | 0–1 unit (weight 30 %) | Silver-edge weapon coating |
| BYP-0032 | Void Trace | E04 — ite-crystal ore | 0–1 unit (weight 15 %) | Late-game ward consumable |

> Trace yields use a fixed weight table seeded by the recipe, not global RNG.
> The weight is evaluated once per smelt action.

---

## 4  Recipe Integration (representative, not exhaustive)

### 4.1  Building Recipes

| Recipe | Inputs | Output | Notes |
|--------|--------|--------|-------|
| Slag-ite Mortar | 4 × BYP-0010, 1 × water | 2 × mortar block | Structural; used in wall/floor tilesets |
| Cursed Foundation | 3 × BYP-0011, 2 × bone ash | 1 × cursed slab | Required for Abyssal Keep tileset |
| Bone-ite Mortar | 3 × BYP-0022, 1 ×iteiteiteiteiteiteiteiteite chalkite chalk | 2 × pale block | Catacomb tileset |

### 4.2  Consumable Recipes

| Recipe | Inputs | Output | Effect |
|--------|--------|--------|--------|
| Lantern Charge | 2 × BYP-0020, 1 × glass vial | 1 × lantern fuel | Restores 50 % lantern duration |
| Smoke Bomb | 3 × BYP-0021, 1 × cloth wrap | 2 × smoke bombs | 4 s enemy-blind AoE |
| Resonance Paste | 2 × BYP-0012, 1 × BYP-0020 | 1 × resonance paste | +15 % ite-damage for 30 s |
| Silver Edge Oil | 1 × BYP-0031, 1 × tallow | 1 × silver oil | +20 % vs undead for 60 s |
| Void Ward | 2 × BYP-0032, 1 × BYP-0022 | 1 × void ward | Absorbs one void-damage hit |

---

## 5  Waste Handling

Players who accumulate unwanted byproducts may dispose of them at a
**Slag Heap** structure (unlocked after E03 completion).

| Action | Cost | Result |
|--------|------|--------|
| Dump ≤ 20 units | 1 × coal | Units destroyed; minor smoke VFX |
| Dump 21-100 units | 3 × coal, 1 × water | Units destroyed; terrain soot stain (cosmetic, 5 min) |
| Dump > 100 units | 5 × coal, 2 × water | Units destroyed; attracts a Slag Wraith ambient encounter |

The coal cost prevents zero-consequence hoarding and gives coal a secondary
sink beyond smelting.

---

## 6  Save / ID Preservation

1. All `BYP-*` IDs live in a dedicated ID block (`0x4000–0x40FF`).
2. A **tombstone ledger** in the item registry marks any retired ID with
   `retired_patch` and `reason`. Tooling must reject any attempt to allocate
   a previously used ID.
3. On load, any stack whose ID maps to a tombstoned entry is converted to a
   `[Defunct]` display item: zero weight, zero value, not usable, not
   droppable, but preserved in inventory so the save round-trips cleanly.
4. Automated tests must assert: no duplicate IDs across the full item
   registry, and no tombstoned ID present in any active recipe.

---

## 7  Boss-Order Note

No boss encounters are introduced by this proposal. Should a future revision
tie a byproduct recipe to boss-gated content, the strict 15-boss order
applies:

> Bosses 1–14 in canonical sequence → **Boss 15: Stevie** (final, hardest).

Byproduct recipes must never require materials that drop only from Stevie,
as that would gate basic refining behind the final encounter.

---

## 8  Acceptance Criteria

- [ ] Every `BYP-*` item in the catalogue has ≥ 1 shipped recipe that consumes it.
- [ ] No item in the catalogue exists solely as vendor-sell or discard fodder.
- [ ] Deterministic yield values confirmed: a given recipe always produces the stated byproduct count (traces use fixed weight, not global RNG).
- [ ] Slag Heap disposal costs are balanced against coal supply curves in E03/E04 zones.
- [ ] Tombstone ledger tooling rejects reused IDs in CI.
- [ ] Save-load round-trip test: inventory containing every `BYP-*` ID (including at least one tombstoned ID) loads without data loss.
- [ ] No filler items pass design review.

---

## 9  Open Decisions for Charlie

1. **Bone-ite Mortar recipe** — the chalk input placeholder needs a real item ID. What existing material should fill this slot?
2. **Slag Wraith encounter** — ambient or scripted? Should it drop anything, or is it purely punitive?
3. **Trace weight tuning** — are the 60 / 30 / 15 % weights acceptable, or should they scale with a refining-skill stat if one is added later?
4. **Void Ward cap** — should players be limited to carrying N void wards at once to prevent trivialising void-damage bosses?
5. **Cosmetic soot stain** — is a 5-minute terrain decal acceptable for multiplayer sync, or should it be client-only?
6. **ID block range** — `0x4000–0x40FF` gives 256 slots. Sufficient for foreseeable byproducts, or reserve a wider block now?
