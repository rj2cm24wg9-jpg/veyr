# Terrain-Held Docs — Save Compatibility Verification Checklist

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a supporting specification for Veyrmarch. It defines the
> verification checklist that must be satisfied before any held AWS documentation
> change is integrated, ensuring that save-file compatibility is never broken,
> migration flags receive explicit sign-off, co-op shared realms remain safe,
> and rollback is always possible. This is a docs-only proposal; it contains no
> game code and no implementation directives. It requires approval from the
> project lead before any item here is treated as binding.

---

## 1. Purpose

Every documentation update held in the AWS lane can imply schema expectations
(item IDs, material IDs, boss-progression indices, terrain-chunk formats, etc.).
Before any such doc is promoted to the main branch, the checklist below must
pass. Failure on any mandatory row blocks integration.

---

## 2. ID Preservation Matrix

All existing IDs must survive unchanged. The table below enumerates the
categories that must be audited.

| Category | Example Range | Rule | Mandatory |
|---|---|---|---|
| Item IDs | `item_0001` – current max | No renumbering, no gaps introduced | Yes |
| Material IDs | `mat_stone`, `mat_ite_vein`, … | Enum order and numeric backing unchanged | Yes |
| Boss IDs (1–15) | `boss_01` … `boss_15` | Strict sequential order; see §3 | Yes |
| Terrain-chunk type IDs | `chunk_dirt`, `chunk_bedrock`, … | No reordering; append-only additions | Yes |
| Player-progression flags | `flag_boss_01_defeated` … | Flag names and bit positions unchanged | Yes |
| Co-op realm version tag | `realm_v<N>` | Must match or exceed current live tag | Yes |

If a held doc adds a **new** ID, it must be appended after the current maximum
and must not reuse any previously retired ID.

---

## 3. Boss-Order Integrity (15-Boss Sequence)

The canonical boss order is load-bearing for save progression. Any held doc
that references boss encounters must preserve the following constraint:

| Slot | Requirement |
|---|---|
| Boss 01–14 | Order must match the existing progression table exactly |
| Boss 15 (Stevie) | Must remain the final and hardest boss; no doc may move Stevie earlier or add a boss after Stevie |

### Boss-order checklist

- [ ] No boss index has been reassigned.
- [ ] No boss has been inserted between existing indices.
- [ ] Stevie remains at index 15, flagged as final and hardest.
- [ ] Any new boss-related lore or mechanic doc does not imply a reorder.

---

## 4. Save-Format Break Detection

| Check | How to verify | Pass criteria |
|---|---|---|
| Header magic bytes | Compare doc-stated header with current save header | Identical |
| Field order in serialised structs | Diff doc field tables against live schema | No removals, no reorders |
| Data-type widths | Confirm no field has changed type (e.g., u16 → u32) without migration | Unchanged or migration flagged (§5) |
| Terrain-chunk version nibble | Confirm chunk version in doc matches live | Match |
| Inventory slot count | Confirm max-slot constant unchanged | Match |
| Defeated-boss bitfield length | Must accommodate exactly 15 bits minimum | ≥ 15 bits, no shrink |

- [ ] All six checks above pass.
- [ ] No save-format break is introduced by the held doc.

---

## 5. Migration Flag Approval Gate

If any held doc **does** require a save-format change, it must not be
integrated silently. The following approval flow applies:

| Step | Owner | Artefact |
|---|---|---|
| 1. Migration flag raised in doc | Doc author | `MIGRATION_REQUIRED: true` front-matter key |
| 2. Impact summary written | Doc author | Section in the doc listing every affected field |
| 3. Backward-read strategy confirmed | Doc author + reviewer | Statement that old saves can still be loaded |
| 4. Forward-write strategy confirmed | Doc author + reviewer | Statement on whether new saves are readable by old builds |
| 5. Explicit approval | Project lead | Signed-off comment or approval tag on the held doc |

- [ ] If `MIGRATION_REQUIRED` is absent, confirm no format change exists.
- [ ] If `MIGRATION_REQUIRED` is present, all five steps above are completed.
- [ ] No migration is merged without project-lead sign-off.

---

## 6. Co-op Shared-Realm Safety

Held docs that touch any multiplayer-relevant schema must pass additional
checks to prevent realm corruption when players on different build versions
join the same world.

| Check | Pass criteria |
|---|---|
| Realm version tag incremented only when necessary | Tag unchanged if doc is purely additive |
| Host-client version mismatch handling documented | Doc states behaviour when versions differ |
| Terrain-chunk sync format unchanged | Chunk wire format matches current live format |
| Shared inventory operations unchanged | Slot layout, stack limits, ID references intact |
| Boss-state replication unchanged | Defeated-boss bitfield identical across peers |

- [ ] All five co-op checks pass.
- [ ] No realm-corruption vector introduced.

---

## 7. Rollback Readiness

Before integration, confirm that the held doc can be reverted without
data loss.

| Rollback item | Verified |
|---|---|
| Previous doc version is archived in version control | [ ] |
| No downstream automation depends on the new doc yet | [ ] |
| Realm version tag rollback path documented (if tag was bumped) | [ ] |
| Player saves created under current live build remain loadable after rollback | [ ] |
| Co-op realms do not require a wipe on rollback | [ ] |

---

## 8. Final Integration Gate

All sections must be completed before the held doc leaves the AWS lane.

| Gate | Status |
|---|---|
| §2 ID Preservation Matrix — all rows pass | [ ] |
| §3 Boss-Order Integrity — all items checked | [ ] |
| §4 Save-Format Break Detection — all six checks pass | [ ] |
| §5 Migration Flag gate — resolved (N/A or approved) | [ ] |
| §6 Co-op Shared-Realm Safety — all five checks pass | [ ] |
| §7 Rollback Readiness — all items verified | [ ] |
| Reviewer sign-off | [ ] |
| Project-lead sign-off (required if migration flagged) | [ ] |

**If any gate is unresolved, the doc remains held and must not be merged.**

---

*End of checklist.*
