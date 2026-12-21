# Terrain Persistence Migration Checklist

> **⚠️ PROPOSAL — NOT IMPLEMENTED**
> Devin owns implementation of this spec.
> Any live database or production save-file migration requires **explicit written approval**
> from the designated data-owner before execution. Do not run migration tooling against
> live environments without that sign-off.

---

## 1. Overview

Migrate existing Veyrmarch saves/worlds from the legacy monolithic terrain format to
the new destructible-terrain chunk storage system. This covers single-player saves,
multiplayer realm data, protected-anchor regions, versioning metadata, and rollback
capability.

---

## 2. Pre-Migration

- [ ] Identify all save formats in the wild (version tags `v0.x` through current).
- [ ] Inventory world sizes — estimate total chunk count per save.
- [ ] Confirm destructible-terrain chunk schema is finalized and reviewed.
- [ ] Ensure migration tooling builds and passes unit tests locally.
- [ ] Verify sufficient disk/S3 headroom for backup copies (≥ 2× largest world).
- [ ] Lock deploy pipeline — no unrelated terrain writes during migration window.

---

## 3. Backup & Snapshot

- [ ] Create a byte-level backup of every save file / DB table before any mutation.
- [ ] Store backups in a separate storage prefix (`backups/terrain-pre-migration/`).
- [ ] Record SHA-256 checksums for each backup artifact.
- [ ] Verify at least one backup restores cleanly to a scratch environment.

---

## 4. Save-Version Tagging

- [ ] Stamp each legacy save with its detected format version (`terrain_version` field).
- [ ] Assign migrated saves the new version tag (e.g., `terrain_v2_chunk`).
- [ ] Persist a `migration_manifest.json` per world containing:
  - Original version
  - Migration tool version
  - Timestamp (UTC)
  - Chunk count produced
  - Checksum of source and result

---

## 5. Chunk Conversion

- [ ] Parse legacy terrain blob into region sections.
- [ ] Split each region into fixed-size chunks (aligned to world grid).
- [ ] Populate per-chunk headers: coordinates, biome hint, damage state, revision `0`.
- [ ] Write chunks to new storage layout (`worlds/{world_id}/chunks/{cx}_{cy}_{cz}`).
- [ ] Preserve any existing destruction/damage data found in legacy format.

---

## 6. Protected Anchors

- [ ] Export anchor registry from legacy save (spawn points, player structures, lore markers).
- [ ] Map each anchor to its enclosing chunk(s).
- [ ] Write `anchor_manifest.json` per world listing anchor ID → chunk set.
- [ ] Mark anchor-linked chunks with `protected: true` flag in chunk header.
- [ ] Validate no anchor falls outside the converted chunk bounds.

---

## 7. Multiplayer Realm Data

- [ ] Migrate shared-realm terrain using the same chunk pipeline.
- [ ] Preserve per-player overlay data (personal build zones, permissions).
- [ ] Re-index realm membership table to reference new chunk coordinates.
- [ ] Confirm realm-owner metadata survives round-trip.
- [ ] Test concurrent-read safety: start a read-only server against migrated data.

---

## 8. Validation Tests

| # | Test | Pass |
|---|------|------|
| 1 | Load migrated world — no missing-chunk errors on full traversal. | [ ] |
| 2 | Destroy a non-protected chunk; confirm damage persists after save/reload. | [ ] |
| 3 | Attempt destruction on a protected-anchor chunk; confirm rejection. | [ ] |
| 4 | Compare legacy terrain render hash vs. migrated terrain render hash (must match). | [ ] |
| 5 | Round-trip: export migrated save → re-import → diff yields zero delta. | [ ] |
| 6 | Multiplayer realm: two clients load same migrated world without desync. | [ ] |
| 7 | Version field on every chunk matches expected `terrain_v2_chunk`. | [ ] |
| 8 | Backup restore produces byte-identical copy of pre-migration state. | [ ] |
| 9 | Migration tool exits non-zero and leaves source untouched on injected I/O fault. | [ ] |
|10 | Saves from each legacy version tag convert without errors. | [ ] |

---

## 9. Rollback Procedure

1. Stop all servers / close client access to the target world.
2. Delete migrated chunk tree for the affected `world_id`.
3. Restore backup artifact (verify SHA-256 before overwrite).
4. Remove `terrain_v2_chunk` version tag; re-stamp original version.
5. Restart servers and confirm legacy load path functions.
6. File incident report noting rollback reason.

---

## 10. Failure Recovery

- **Partial write during conversion** — migration tool must be idempotent; re-run
  from the top. Incomplete chunk directories are detected by missing manifest and
  purged automatically on retry.
- **Checksum mismatch on backup restore** — abort restore, alert on-call, escalate.
  Do not serve a world with integrity doubts.
- **Anchor mapping failure** — quarantine the world (skip in batch run), log anchor
  IDs that failed coordinate resolution for manual triage.
- **Out-of-space** — tool checks headroom before each world; skips with clear error
  if threshold not met. No partial writes.

---

## 11. Sign-Off

| Role | Name | Date | Approved |
|------|------|------|----------|
| Data Owner | | | [ ] |
| Migration Engineer (Devin) | | | [ ] |
| QA Lead | | | [ ] |
