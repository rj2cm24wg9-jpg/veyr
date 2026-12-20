# Material Quality Grades — Terrain Mining Support Spec

> **PROPOSAL** — Not approved for implementation. Spec only.
> Supports Devin terrain/mining work and the Veyrmarch master storyline.

---

## Purpose

Define a four-tier quality grade system for mined materials in Veyrmarch.
Grades affect crafting output stats, merchant value, and quest acceptance.
This spec covers yield rules, tool interactions, and save-data constraints.
No filler item variants are introduced — grades are a property of the material stack, not separate item definitions.

---

## Design Rules

1. **Four grades only:** Poor, Standard, Fine, Exceptional. No sub-grades, no "legendary" mining tier.
2. **Grade is a stack property.** A single item ID (e.g. `iron_ore`) carries a `quality` field (`0–3`). Stacks never mix grades.
3. **No filler items.** Do not create `iron_ore_poor`, `iron_ore_fine`, etc. One ID per material, one inventory icon.
4. **Item-ID preservation.** Never reuse or recycle an item ID once assigned. Deleted items keep their ID reserved permanently in the registry.
5. **Save compatibility.** Existing saves that lack a `quality` field on a material stack default to grade `1` (Standard) on load. No migration deletes items.
6. **Boss-gated materials.** If a material is locked behind boss progression, the 15-boss strict order applies. Stevie is boss 15 — final and hardest. No material requires post-Stevie content.

---

## Quality Grades Reference

| Grade Index | Name         | Icon Tint Suffix | Merchant Value Multiplier |
|:-----------:|:-------------|:-----------------|:-------------------------:|
| 0           | Poor         | `_tint_grey`     | 0.5×                      |
| 1           | Standard     | *(none)*         | 1.0×                      |
| 2           | Fine         | `_tint_blue`     | 2.0×                      |
| 3           | Exceptional  | `_tint_gold`     | 4.0×                      |

---

## Yield Rates by Depth Band

Depth is measured in terrain layers below surface (layer 0).

| Depth Band (layers) | Poor % | Standard % | Fine % | Exceptional % |
|:--------------------:|:------:|:----------:|:------:|:-------------:|
| 0–15                 | 45     | 45         | 9      | 1             |
| 16–40                | 25     | 50         | 20     | 5             |
| 41–80                | 10     | 45         | 33     | 12            |
| 81+                  | 5      | 30         | 40     | 25            |

Percentages are base rates before tool-tier modifiers.

---

## Tool-Tier Modifiers

Each pickaxe tier applies a modifier that shifts probability mass upward.

| Tool Tier | Tier Index | Poor Δ  | Fine Δ  | Exceptional Δ |
|:----------|:----------:|:-------:|:-------:|:-------------:|
| Wooden    | 0          | +0      | +0      | +0             |
| Stone     | 1          | −5      | +3      | +2             |
| Iron      | 2          | −10     | +6      | +4             |
| Steel     | 3          | −15     | +8      | +7             |
| Dark Iron | 4          | −20     | +10     | +10            |

Deltas are added to the depth-band base rates. Poor cannot go below 0 %; excess is redistributed to Standard. Exceptional is capped at 60 %.

Standard % is always computed as `100 − (Poor + Fine + Exceptional)` after clamping.

---

## Crafting Stat Effects

When a recipe consumes graded materials, the output item receives a stat modifier based on the average grade of all material inputs (rounded down).

| Average Grade | Stat Modifier | Durability Modifier | Label Shown     |
|:-------------:|:-------------:|:-------------------:|:----------------|
| 0             | −10 %         | −15 %               | "Crude"         |
| 1             | +0 %          | +0 %                | *(none)*        |
| 2             | +8 %          | +10 %               | "Well-Forged"   |
| 3             | +15 %         | +20 %               | "Masterwork"    |

- Stat modifier applies to the primary stat of the crafted item (damage, armor, heal amount).
- Durability modifier applies to max durability.
- Labels appear as a prefix in the item tooltip. Standard shows no prefix.

---

## Boss-Order Constraint (Reference)

If any material or tool tier is gated behind boss defeat, the strict order is:

> Boss 1 → Boss 2 → … → Boss 14 → **Boss 15 (Stevie — final, hardest)**

Dark Iron ore veins, for example, could be gated behind a mid-progression boss. Stevie's defeat does not unlock new mining content — Stevie is the culmination, not a gate to further tiers.

No quality grade is boss-locked. Grades are a property of luck and tool skill, not progression gates.

---

## Save / ID Preservation Rules

1. Every item ID is a monotonically increasing `uint32`. The registry file is append-only.
2. When an item is removed from the game, its row stays in the registry marked `deprecated: true`. The ID is never reassigned.
3. The `quality` field is stored per stack in save data as a `uint8` (0–3). Values outside 0–3 clamp to 1 on load.
4. Stacks saved before this feature exist without `quality`. The loader inserts `quality: 1` (Standard) for any missing field.

---

## Acceptance Criteria

- [ ] Material stacks carry a `quality` field (0–3) in data definitions.
- [ ] Yield rolls respect depth-band base rates and tool-tier deltas.
- [ ] Crafting formulas apply stat/durability modifiers from average input grade.
- [ ] Inventory UI shows tint suffix on icon and grade name in tooltip.
- [ ] No new item IDs are created for grade variants — one ID per material.
- [ ] Save files without `quality` load cleanly, defaulting to Standard.
- [ ] Deprecated item IDs remain reserved; no ID reuse in registry.
- [ ] If boss gating is applied to materials, the 15-boss order is respected with Stevie as boss 15.

---

## Open Decisions for Charlie

1. **Depth-band boundaries** — Are 0–15 / 16–40 / 41–80 / 81+ the right breakpoints for Veyrmarch's terrain generation, or should they shift to match biome layers?
2. **Tool-tier naming** — "Dark Iron" is placeholder. Confirm final tier name and whether a tier 5 pickaxe exists post-Stevie or if tier 4 is the cap.
3. **Crafting label display** — Should "Crude" / "Well-Forged" / "Masterwork" appear as tooltip prefix, or as a separate line in the item card?
4. **Merchant interaction** — Should merchants refuse Poor-grade materials outright, or always buy at the 0.5× rate?
5. **Quest requirements** — Can quests require a specific minimum grade (e.g. "bring 10 Fine iron ore"), or do all quests accept any grade?
6. **Visual feedback on mine** — Should the mining particle effect change color per grade when a node is struck, or only on pickup?
7. **Stack splitting** — Confirm that stacks of different grades never merge and that auto-sort groups by grade within material type.
