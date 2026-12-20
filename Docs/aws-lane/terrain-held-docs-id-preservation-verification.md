# Terrain Held-Docs: Item/Material ID Preservation Verification Checklist

> **PROPOSAL** — This document is a supporting specification for review.
> It contains no implementation or game code.
> Status: Draft for Charlie approval.

---

## 1. Purpose

Devin's terrain and mining work produces AWS-hosted documentation that defines
item IDs, material IDs, and terrain-layer mappings. Before any held doc is
integrated into the Veyrmarch main branch, every ID reference must be verified
for preservation, uniqueness, and save-file compatibility. This checklist
formalises that gate.

---

## 2. Core Design Rules

1. **IDs are permanent.** Once an item or material ID ships in any save-compatible
   build, that ID is locked forever.
2. **No ID reuse.** A retired or removed item's ID becomes a tombstone, never
   reassigned.
3. **No filler items.** Every ID in a held doc must map to a designed,
   lore-justified item or material. Placeholder or "test" entries are rejected
   at review.
4. **Contiguous ranges per category.** New IDs extend the end of their category
   range; gaps from tombstones are never back-filled.
5. **Save compatibility is non-negotiable.** A player's save from build N must
   load without data loss on build N+1.

---

## 3. ID Range Allocation Table

| Category            | Range Start | Range End | Notes                        |
|---------------------|-------------|-----------|------------------------------|
| Raw Ores            | 3001        | 3099      | Mined from terrain layers    |
| Refined Metals      | 3100        | 3199      | Smelted from raw ores        |
| Stone /Ite Types   | 3200        | 3299      | Terrain-specific stone       |
| Gem Materials       | 3300        | 3399      | Rare sub-layer drops         |
| Terrain Layer IDs   | 5001        | 5099      | Biome-layer definitions      |
| Mining Tool Items   | 6001        | 6049      | Picks, drills, chisels       |
| Terrain Consumables | 6050        | 6099      | Explosives, solvents         |

Any held doc that introduces an ID outside these ranges or overlapping an
existing allocation must be flagged and returned to Devin for correction.

---

## 4. Verification Checklist

### 4.1 ID Uniqueness

- [ ] Export all IDs from the held doc into a flat list.
- [ ] Cross-reference against `master-id-registry.csv` (canonical source).
- [ ] Confirm zero collisions. Any collision is a **blocking** failure.
- [ ] Confirm no ID appears more than once within the held doc itself.

### 4.2 No Filler / Placeholder Audit

- [ ] Every item ID has a non-empty `display_name` that is not "Test",
      "Placeholder", "TBD", or any variant.
- [ ] Every item ID has a non-empty `lore_description` field.
- [ ] Every material ID maps to at least one crafting recipe or drop table.
- [ ] No item has identical stats to another item in the same category
      (copy-paste detection).

### 4.3 Tombstone Integrity

- [ ] Gather all tombstoned IDs from `master-id-registry.csv`.
- [ ] Confirm the held doc does not resurrect or reassign any tombstoned ID.
- [ ] Tombstone count before integration equals tombstone count after
      (no silent removals).

### 4.4 Save Compatibility

- [ ] Load a reference save from the most recent stable build.
- [ ] Apply the held-doc ID definitions to a local test build.
- [ ] Confirm the save loads without errors or missing-ID warnings.
- [ ] Confirm existing inventory items retain correct names, stats, and stack
      counts after the new IDs are present.
- [ ] Confirm terrain chunks already explored do not reset or corrupt.

### 4.5 Range Hygiene

- [ ] All new IDs fall within the allocated range for their category
      (see Section 3).
- [ ] New IDs extend from the current high-water mark; no gap back-filling.
- [ ] If a new category is proposed, it must include a range reservation
      approved by Charlie before merge.

---

## 5. Boss-Order Constraint (When Referenced)

If any held doc ties a material or terrain layer to boss-gated progression,
the strict 15-boss order must be honoured. Stevie is always Boss 15 — the
final and hardest encounter. No terrain unlock or material gate may reference
a boss index above the player's current progression, and no held doc may
reorder or skip bosses.

| Boss Index | Gate Applies To                |
|------------|--------------------------------|
| 1–5        | Surface and shallow sub-layers |
| 6–10       | Mid-depth terrain, rare ores   |
| 11–14      | Deep-layer gems, cursed stone  |
| 15 (Stevie)| Endgame materials, final layer |

---

## 6. Integration Workflow

1. Devin marks held doc as ready for review.
2. Reviewer runs Sections 4.1–4.5 in order; any failure stops the process.
3. All checklist items are signed off with reviewer initials and date.
4. `master-id-registry.csv` is updated atomically with the new IDs.
5. A save-compatibility smoke test is run on CI before the merge commit.

---

## 7. Acceptance Criteria

- All Section 4 checklist items pass with zero blocking failures.
- `master-id-registry.csv` diff contains only appended rows (no edits to
  existing rows except tombstone marking).
- CI save-compatibility test exits with code 0.
- No filler items remain in the final doc.
- Charlie has signed off on any new range reservations.

---

## 8. Open Decisions for Charlie

1. **Gem sub-range split** — Should gems be further divided into "common gems"
   (3300–3349) and "cursed gems" (3350–3399), or keep one flat range?
2. **Tombstone TTL** — Should tombstoned IDs ever be hard-deleted from the
   registry after a set number of major versions, or remain indefinitely?
3. **Terrain layer cap** — Current allocation allows 99 terrain layer IDs.
   Is this sufficient for planned biome expansion, or should the range be
   widened now?
4. **CI gate strictness** — Should a save-compatibility failure auto-block the
   PR, or allow manual override with Charlie's approval?
5. **Cross-doc references** — When a terrain doc references item IDs from a
   separate held doc, should both docs be required to merge in the same PR?

---

*End of proposal. No implementation or game code is included.*
