# Terrain-Held Docs Overlap & Duplication Audit Method

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document describes an audit method for the held AWS docs backlog.
> It is a supporting spec only and contains no implementation details or
> game code. Nothing here should be acted on until the proposal is
> approved by the project lead.

---

## 1. Purpose

The held-docs backlog on AWS has grown organically. Multiple documents now
cover the same Veyrmarch subsystem from slightly different angles, creating
risk of contradictory guidance and wasted transfer bandwidth. This audit
method exists to:

- Identify duplicate and overlapping topics across the held set.
- Nominate a single **canonical doc** per topic.
- Produce a lean, non-redundant transfer set for handoff to Devin.
- Preserve every existing item ID, material ID, boss ID, and save-format
  contract already committed in approved specs.

---

## 2. Scope Boundaries

| In scope                                  | Out of scope                        |
|-------------------------------------------|-------------------------------------|
| All `.md` files in the held AWS docs lane | Game source code                    |
| Topic tags, titles, and section headings  | Asset files (sprites, audio)        |
| Cross-references between held docs        | Pricing or monetisation figures     |
| Boss-order integrity (15-boss sequence)   | External URLs or hosting details    |
| Save-format and ID preservation rules     | Docs already transferred and closed |

---

## 3. Audit Procedure — Step by Step

### 3.1 Inventory Pass

1. List every held doc by filename.
2. For each doc record: **title**, **primary topic**, **secondary topics**,
   **last-modified date**, and **word count**.
3. Enter results into the Inventory Table (Section 5).

### 3.2 Topic Tagging

Assign one or more topic tags from the controlled vocabulary below:

| Tag                | Covers                                         |
|--------------------|-------------------------------------------------|
| `TERRAIN`          | Destructible terrain, block types, mining rules |
| `MATERIAL`         | Material IDs, ore tables, crafting inputs       |
| `ITEM`             | Item IDs, equipment stats, loot tables          |
| `BOSS`             | Boss IDs, encounter design, 15-boss order       |
| `SAVE`             | Save-file format, migration, backward compat    |
| `COMBAT`           | Damage model, stamina, status effects           |
| `PROGRESSION`      | Zone gating, unlock sequence, difficulty curve   |
| `UI`               | HUD, menus, inventory screens                   |
| `AUDIO`            | Sound design direction, music cues              |
| `LORE`             | World-building, NPC dialogue, flavour text       |

A doc may carry up to three tags. If it needs more, it is likely an
over-scoped document and a split candidate.

### 3.3 Overlap Detection

Build a **Topic–Doc Matrix** (see Section 6). Any topic tag that appears in
two or more docs is flagged as a potential overlap. For each flag:

- [ ] Read both docs side-by-side.
- [ ] Note whether content is identical, complementary, or contradictory.
- [ ] Record the finding in the Overlap Register (Section 7).

### 3.4 Merge or Retire Decision

For every overlap entry apply this decision tree:

1. **Identical content** → Retire the older or shorter doc. Keep the one
   with the most recent approved edits as canonical.
2. **Complementary content** → Merge into the doc that owns the primary
   topic. Archive the donor doc with a redirect note.
3. **Contradictory content** → Escalate. Both docs are held until the
   conflict is resolved by the project lead. Neither transfers.

### 3.5 Canonical Doc Assignment

After merges, each topic tag must map to exactly one canonical doc.
Record the mapping in the Canonical Registry (Section 8).

---

## 4. Preservation Checklist

Every audit action (merge, retire, split) must pass this checklist before
the result is marked transfer-ready.

- [ ] All item IDs referenced in the source docs survive in the canonical doc.
- [ ] All material IDs survive with original numeric values unchanged.
- [ ] All boss IDs survive; the strict 15-boss order is intact with Stevie
      as boss 15 (final, hardest).
- [ ] Save-format field names and version numbers are unchanged.
- [ ] No new IDs were invented during the merge; only existing IDs carried over.
- [ ] Word count of canonical doc is within 120 % of the larger source doc
      (guards against unnoticed content loss).

---

## 5. Inventory Table Template

| #  | Filename | Title | Primary Tag | Secondary Tags | Modified | Words |
|----|----------|-------|-------------|----------------|----------|-------|
| 1  |          |       |             |                |          |       |
| 2  |          |       |             |                |          |       |
| …  |          |       |             |                |          |       |

Fill one row per held doc during the Inventory Pass (3.1).

---

## 6. Topic–Doc Matrix Template

| Tag / Doc →       | Doc A | Doc B | Doc C | … |
|--------------------|-------|-------|-------|---|
| `TERRAIN`          |       |       |       |   |
| `MATERIAL`         |       |       |       |   |
| `ITEM`             |       |       |       |   |
| `BOSS`             |       |       |       |   |
| `SAVE`             |       |       |       |   |
| `COMBAT`           |       |       |       |   |
| `PROGRESSION`      |       |       |       |   |
| `UI`               |       |       |       |   |
| `AUDIO`            |       |       |       |   |
| `LORE`             |       |       |       |   |

Mark each cell with **P** (primary), **S** (secondary), or leave blank.
Any row with two or more marks is an overlap candidate.

---

## 7. Overlap Register Template

| Overlap # | Tag        | Doc A    | Doc B    | Relation        | Decision           |
|-----------|------------|----------|----------|-----------------|--------------------|
| OV-001    |            |          |          | Identical / Complementary / Contradictory | Retire / Merge / Escalate |
| OV-002    |            |          |          |                 |                    |
| …         |            |          |          |                 |                    |

---

## 8. Canonical Registry Template

| Topic Tag     | Canonical Doc | Retired/Merged Docs | Transfer-Ready |
|---------------|---------------|----------------------|----------------|
| `TERRAIN`     |               |                      | [ ]            |
| `MATERIAL`    |               |                      | [ ]            |
| `ITEM`        |               |                      | [ ]            |
| `BOSS`        |               |                      | [ ]            |
| `SAVE`        |               |                      | [ ]            |
| `COMBAT`      |               |                      | [ ]            |
| `PROGRESSION` |               |                      | [ ]            |
| `UI`          |               |                      | [ ]            |
| `AUDIO`       |               |                      | [ ]            |
| `LORE`        |               |                      | [ ]            |

A doc is **transfer-ready** only when the Preservation Checklist (Section 4)
is fully satisfied.

---

## 9. Boss-Order Integrity Note

Any doc touching the `BOSS` tag must preserve the strict 15-boss sequence.
During every merge or edit the auditor must verify:

- Bosses 1–14 retain their committed IDs and relative order.
- Boss 15 is Stevie — final encounter, highest difficulty tier.
- No boss IDs are renumbered, swapped, or removed.

If a conflict between two docs changes boss ordering, the overlap is
automatically escalated (see 3.4, rule 3).

---

## 10. Transfer-Set Criteria

The final transfer set sent to Devin must satisfy all of the following:

- [ ] Exactly one canonical doc per topic tag (no duplicates).
- [ ] Every canonical doc is marked transfer-ready in the registry.
- [ ] Total doc count is equal to or less than the number of topic tags
      (currently 10). Exceeding this signals incomplete de-duplication.
- [ ] No doc in the set carries an open escalation.

---

*End of proposal.*
