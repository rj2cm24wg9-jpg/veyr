# Terrain-Held Docs — Economy & Balance Verification Checklist

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a supporting specification for Veyrmarch economy and
> balance verification. It does not prescribe implementation. All numbers,
> thresholds, and procedures described here require coordinator sign-off
> before any held AWS doc is updated. No existing item IDs, material IDs,
> boss IDs, or save structures are altered by this proposal.

---

## 1. Purpose

Every material, currency, and consumable tracked in the held AWS docs must
satisfy a closed-loop economy: total sources ≤ total sinks over any
reasonable play window. This checklist gives the verification steps that
must pass before a balance sheet is marked "approved" in the held docs.

---

## 2. Definitions

| Term | Meaning |
|------|---------|
| **Source** | Any event that adds material to the player's inventory (mining yield, boss drop, chest loot, quest reward). |
| **Sink** | Any event that permanently removes material (crafting consumption, repair cost, terrain rebuilding, vendor sell-to-void). |
| **Net Flow** | Sources minus Sinks for a given material over one full chapter playthrough. |
| **Inflation Loop** | A repeatable sequence where Net Flow is positive with no gating cost — strictly forbidden. |
| **Chapter Gate** | The boss kill that unlocks the next chapter's terrain and yield tables. |

---

## 3. Strict Boss Order Reference

Verification must respect the canonical 15-boss progression. Yield tables
and sink costs are only valid within or below the chapter they are gated by.

| Order | Boss ID | Chapter Gate Unlocked |
|------:|---------|-----------------------|
| 1 | BOSS_01 | Chapter 2 terrain |
| 2 | BOSS_02 | Chapter 2 yields |
| 3 | BOSS_03 | Chapter 3 terrain |
| 4 | BOSS_04 | Chapter 3 yields |
| 5 | BOSS_05 | Chapter 4 terrain |
| 6 | BOSS_06 | Chapter 4 yields |
| 7 | BOSS_07 | Chapter 5 terrain |
| 8 | BOSS_08 | Chapter 5 yields |
| 9 | BOSS_09 | Chapter 6 terrain |
| 10 | BOSS_10 | Chapter 6 yields |
| 11 | BOSS_11 | Chapter 7 terrain |
| 12 | BOSS_12 | Chapter 7 yields |
| 13 | BOSS_13 | Chapter 8 terrain |
| 14 | BOSS_14 | Chapter 8 yields |
| 15 | BOSS_STEVIE | Final — no further unlock (hardest encounter) |

---

## 4. Source / Sink Balance Table Template

For each material tracked in the held docs, one row per chapter:

| Chapter | Material ID | Sources (per full clear) | Sinks (per full clear) | Net Flow | Status |
|--------:|-------------|-------------------------:|------------------------:|----------:|--------|
| 1 | MAT_xxx | — | — | — | ☐ |
| 2 | MAT_xxx | — | — | — | ☐ |
| … | … | … | … | … | ☐ |
| 8 | MAT_xxx | — | — | — | ☐ |

**Status values:** ☐ Not checked · ✔ Balanced · ⚠ Outlier — flagged for review.

---

## 5. Verification Checklist

### 5A. Per-Material Checks

- [ ] Every material ID in the held docs has a completed balance table row for
      each chapter where it appears.
- [ ] Net Flow is zero or negative for every chapter (sinks ≥ sources).
- [ ] No material has a positive Net Flow in more than one consecutive chapter
      without an explicit coordinator-approved exception noted in the doc.
- [ ] Mining yields for a chapter's terrain are only counted after the
      corresponding chapter-gate boss is defeated.
- [ ] Boss drop quantities reference the held loot-table doc and have not been
      invented or assumed.

### 5B. Inflation Loop Audit

- [ ] For every source, trace whether the output can be converted back into
      the input at equal or greater quantity. If yes, flag as potential loop.
- [ ] Crafting recipes are verified one-way: crafted item cannot be broken
      down into ≥ 100% of its input materials.
- [ ] Terrain mining → material → terrain rebuild cycle consumes strictly
      more material than it yields on re-mine.
- [ ] Vendor sell values (if any) do not allow buy-sell arbitrage. No
      invented prices — only values already present in held docs.
- [ ] Repeatable encounters (non-boss) have diminishing or capped yields
      documented per session.

### 5C. Chapter-Gated Yield Verification

- [ ] Each yield table row references the boss gate that enables it.
- [ ] No yield from chapter N+1 terrain is obtainable before BOSS of
      chapter N is defeated.
- [ ] Saved-game data preserves gate flags — verify that existing save
      structures are not modified by any balance change.
- [ ] If a material spans multiple chapters, its per-chapter yield is
      individually verified, not just the aggregate.

### 5D. Outlier Flagging

Any value that meets one or more of these criteria must be flagged for
coordinator review before the held doc is approved:

| Criterion | Threshold |
|-----------|-----------|
| Single-source yield exceeds chapter average | > 2× mean |
| Single-sink cost exceeds chapter average | > 3× mean |
| Material appears in fewer sinks than sources | sink count < source count |
| Net Flow positive for any chapter | any positive value |
| Boss drop quantity changed from prior approved doc | any delta ≠ 0 |

Flagged items are recorded in the table below until resolved:

| Flag ID | Material ID | Chapter | Criterion Triggered | Coordinator Decision | Date |
|---------|-------------|--------:|---------------------|----------------------|------|
| — | — | — | — | — | — |

---

## 6. Process

1. **Author** fills in balance tables using only values from existing held
   AWS docs. No numbers are invented.
2. **Author** runs through checklists 5A–5D, marking each box.
3. Any unchecked box or ⚠ status blocks approval.
4. **Coordinator** reviews all flagged outliers and either approves with
   justification or requests a balance revision.
5. Approved doc is marked with coordinator initials and date at the top of
   the balance table.
6. Existing item IDs, material IDs, boss IDs, and save structures must be
   preserved exactly — no renames, no removals, no reordering.

---

## 7. Revision History

| Date | Author | Change |
|------|--------|--------|
| — | — | Initial draft (proposal, pending approval) |
