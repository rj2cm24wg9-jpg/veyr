# Terrain-Held AWS Docs — Boss Order Verification Checklist

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a supporting spec for Veyrmarch. It defines the
> verification process that ensures all terrain-held AWS documentation
> respects the strict 15-boss progression order, chapter gating rules,
> and material-link integrity. No implementation changes are proposed
> here; Devin owns all game code. This spec covers docs-side auditing
> only and must be approved before any verification passes are run.

---

## 1. Canonical Boss Order

All held docs **must** reference bosses only in the order below. Any doc
that implies a different ordering, skip path, or alternate difficulty
ranking is a conflict and must be flagged.

| Slot | Boss Name   | Chapter Gate | Notes                        |
|-----:|-------------|:------------:|------------------------------|
|    1 | Cookie      | Chapter 1    | Tutorial / first encounter   |
|    2 | Bram        | Chapter 1    | Unlocks after Cookie defeat  |
|    3 | *(TBD)*     | Chapter 2    |                              |
|    4 | *(TBD)*     | Chapter 2    |                              |
|    5 | Boe         | Chapter 3    |                              |
|    6 | *(TBD)*     | Chapter 3    |                              |
|    7 | *(TBD)*     | Chapter 4    |                              |
|    8 | *(TBD)*     | Chapter 5    |                              |
|    9 | *(TBD)*     | Chapter 5    |                              |
|   10 | *(TBD)*     | Chapter 6    |                              |
|   11 | Finlay      | Chapter 7    |                              |
|   12 | *(TBD)*     | Chapter 7    |                              |
|   13 | *(TBD)*     | Chapter 8    |                              |
|   14 | Grave King  | Chapter 8    | Penultimate boss             |
|   15 | Stevie      | Chapter 9    | **Final boss / hardest**     |

> Slots marked *(TBD)* are placeholders. Docs referencing unnamed slots
> must use the slot number, never a fabricated name.

---

## 2. Chapter Gating Rules

Each chapter gate is a hard lock: the player cannot encounter boss N+1
until boss N is defeated and the chapter requirement is met.

| Rule ID | Rule                                                                 |
|--------:|----------------------------------------------------------------------|
| CG-01   | A doc must never describe materials or terrain drops gated behind a boss the player has not yet reached. |
| CG-02   | Material unlock tables must list the **earliest** boss slot that grants access, not a later one. |
| CG-03   | Cross-chapter references must state the chapter gate explicitly.     |
| CG-04   | No doc may present Stevie (slot 15) content as available before Chapter 9. |
| CG-05   | Save-file references must not assume any boss is skippable.          |

---

## 3. Material ↔ Boss Link Matrix

Use this matrix when verifying that a held doc correctly ties terrain
materials to the boss whose defeat unlocks them. Preserve existing
item/material/boss IDs exactly as they appear in the live data; do not
rename or re-number.

| Material / Item ID | Unlocked By (Boss Slot) | Chapter | Verification Status |
|--------------------|:-----------------------:|:-------:|:-------------------:|
| *(populate from live data)* | — | — | ☐ Not checked |

**Instructions for the verifier:**

1. Export the current material-to-boss mapping from the held docs.
2. Fill one row per material/item ID.
3. Mark each row with one of the statuses in Section 5.

---

## 4. Verification Checklist

Run every item below against each terrain-held AWS doc. A doc passes
only when every applicable item is marked ✅.

### 4a. Boss Order Integrity

| #   | Check                                                                                   | Status |
|----:|-----------------------------------------------------------------------------------------|:------:|
| B-01 | All boss references use the canonical slot numbers from Section 1.                     | ☐      |
| B-02 | No boss is described as appearing before its listed slot.                               | ☐      |
| B-03 | Cookie is always slot 1; Stevie is always slot 15 and labelled final/hardest.          | ☐      |
| B-04 | Bram (2), Boe (5), Finlay (11), Grave King (14) slots are never swapped or omitted.   | ☐      |
| B-05 | Difficulty language never implies a boss is harder than any higher-slot boss.           | ☐      |
| B-06 | No alternate or secret boss order is described or implied.                              | ☐      |

### 4b. Chapter Gating Integrity

| #   | Check                                                                                   | Status |
|----:|-----------------------------------------------------------------------------------------|:------:|
| G-01 | Every material/terrain reference respects the chapter gate of its unlocking boss.       | ☐      |
| G-02 | No "early access" or "sequence break" language appears unless explicitly design-approved.| ☐      |
| G-03 | Chapter numbers match the canonical table (Section 1).                                  | ☐      |
| G-04 | Destructible-terrain docs do not expose post-gate resources to pre-gate chapters.       | ☐      |

### 4c. Material & ID Preservation

| #   | Check                                                                                   | Status |
|----:|-----------------------------------------------------------------------------------------|:------:|
| M-01 | All item IDs match the live data exactly (spelling, casing, numbering).                | ☐      |
| M-02 | All material IDs match the live data exactly.                                          | ☐      |
| M-03 | All boss IDs match the live data exactly.                                              | ☐      |
| M-04 | No new IDs are invented by the doc; any new ID must trace to an approved design change.| ☐      |

### 4d. Save-File Safety

| #   | Check                                                                                   | Status |
|----:|-----------------------------------------------------------------------------------------|:------:|
| S-01 | Doc does not instruct or imply modifying save files to skip bosses.                    | ☐      |
| S-02 | Save-state examples (if any) reflect a legal progression through all 15 slots.         | ☐      |
| S-03 | Existing save compatibility is not broken by any described change.                     | ☐      |

---

## 5. Status Definitions

| Symbol | Meaning                                                        |
|:------:|----------------------------------------------------------------|
| ☐      | Not yet checked                                                |
| ✅      | Passed — no conflict found                                     |
| ⚠️      | Minor conflict — does not block but must be corrected          |
| ❌      | Major conflict — blocks approval; must be resolved before merge |
| 🔍      | Under review — flagged, awaiting design clarification          |

---

## 6. Conflict Flagging Process

1. **Identify**: Record the doc filename, section heading, and the
   specific line or table that conflicts.
2. **Classify**: Assign ⚠️, ❌, or 🔍 per Section 5.
3. **Log**: Add an entry to the conflict table below.
4. **Notify**: Tag the doc owner and Devin (implementation owner) for
   review. Do not merge the doc until all ❌ items are resolved.

### Conflict Log

| # | Doc File | Section | Conflict Description | Severity | Assigned To | Resolved? |
|--:|----------|---------|----------------------|:--------:|-------------|:---------:|
| 1 | *(example row — delete when first real entry is added)* | — | — | — | — | ☐ |

---

## 7. When to Re-Run Verification

- Any edit to a terrain-held AWS doc that references bosses, materials,
  chapters, or save files.
- Any change to the canonical boss order (requires design approval
  first).
- Any new material or item ID added to the live data.
- Quarterly audit regardless of changes.

---

## 8. Approval

| Role              | Name | Date | Approved? |
|-------------------|------|------|:---------:|
| Docs Lead         |      |      | ☐         |
| Design Lead       |      |      | ☐         |
| Implementation (Devin) |  |      | ☐         |

> This spec does not take effect until all three approvals above are
> recorded. No verification passes should be run against held docs
> before approval.
