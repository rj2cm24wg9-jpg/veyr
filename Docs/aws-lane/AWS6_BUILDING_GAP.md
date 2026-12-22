# AWS-6 Building / Base Gap Audit

**Commit:** 129b83d (detached, worktree `veyrmarch-aws6-3`)
**Date:** 2026-12-19
**Method:** Grep pass over building/base code, then manual verification of every cited line.
**Intent source:** Notion "04 — Building, settlements and living world" (edited 19 Dec 2026 19:28 GMT; V08–V10, backlog B01–B09), under "START HERE — Claude & Codex build queue" (V08: free placement, protected areas, individual/shared bases, storage, persistence).
**Scope:** Audit only. No multiplayer, save-format, or code changes made or proposed for immediate execution.

---

## Verdict Summary

Solo building is substantially built: ghost preview, 4-way rotation, mandatory 2 m snapping, material costs, terrain/collision validation, dismantle-with-salvage, storage, station upgrades, and a camp→village settlement ledger, all persisted per character with legacy-save migration. The approved Notion intent, however, is **shared bases in solo and co-op** — and that entire layer is absent: building is hard-gated to single-player, pieces carry no ID or owner, and there are no permissions. Of the approved B01–B08 backlog, only B01 (placement) is mostly done, and even it lacks protected locations and optional snapping. B02 (shared persistence/permissions), B03 (underground), B04 (farming), B05 (livestock), B08 (raids) are absent; B06/B07 are outside the building code. B09 items are **proposed, not approved** (held for Round 6) and are not counted as gaps below.

---

## Approved Intent vs Code

| Approved item (Notion) | Status | Evidence |
|---|---|---|
| Placement preview (ghost) | Done (solo) | `homestead-view.ts:94-95`; `Game.ts:3469` preview with valid/invalid + removal state |
| Rotation | Done | 4 turns, `Game.ts:3486`; `snapPiece` `homestead.ts:206-217` |
| Optional snapping / free placement | **Absent** | Snapping is mandatory: every piece snaps to the 2 m world grid (`homestead.ts:206-217`, grid origin `:176-178`). No free-placement mode |
| Collision validation | Done (solo) | `Game.ts:3459-3465` world collision + player-overlap check; piece collision boxes `homestead.ts:24,33-42` |
| Terrain validation | Done, with caveat | `terrainIssue` `homestead.ts:317-319`, max variation 0.8 m `:262`; server re-checks client-sent samples `validateTerrainSamples:298-310` — comment admits a lying client can send flat numbers |
| Resource cost | Done | `price()` `homestead.ts:257-260`; material check in `placementIssue:321-330`; deducted in `homestead-save.ts` place branch |
| Protected locations (no-build areas) | **Absent** | `placementIssue:321-330` checks only world bounds (`WORLD_BOUNDS:6`), 240 cap, occupied snap, roof support, materials. Building is allowed anywhere in the overworld, including towns/landmarks; only gate is zone `"over"` (`Game.ts:3418,3477`) |
| Individual bases | Done (solo only) | Per-character homestead, keyed `homestead.<char>` in `vm_solo_meta` (`homestead-save.ts:9-17`) |
| Shared bases (co-op) | **Absent** | Hard solo gate: `Game.ts:3418` returns unless `realm.solo`; `Game.ts:3476` "Homesteads are personal to Single Player and do not sync to online realms"; `base-craft.ts:6,18` `BASE_SOLO_ONLY` |
| Ownership | **Absent** | `Piece` type `homestead.ts:185` is `{kind,i,j,turn,tier?,x?,z?}` — no owner field; `Homestead:188` is `{pieces,chests,bed}` |
| Permissions owner/member/visitor | **Absent** | No permission concept anywhere in building code; exact rules also still TBC in Notion |
| Structure IDs (B02) | **Absent** | Identity is positional `pieceKey` = `slot:i:j` (`homestead.ts:227-230`), not a stable ID |
| Repair | **Absent** | No piece HP/damage state; `BuildAction:189-192` is place/remove/rest/upgrade/deposit/withdraw only. "Upgrade" is station tier 1→2 only (`homestead-save.ts` upgrade branch) |
| Dismantling | Done (solo) | Remove + salvage half cost rounded down (`price(kind,true):257`, `Game.ts:3495`); guards in `removalIssue:331-336` (non-empty chest, supported roof) |
| Storage saved solo + co-op | Partial | Solo done: chest 16 / barrel 12 / strongbox 32 slots (`homestead.ts:38,137,140`), deposit/withdraw in `homestead-save.ts`. Co-op absent (solo gate above) |
| Atomic transfers / simultaneous use (B02) | Partial | Solo PGlite transaction only; no simultaneous-transfer handling exists because there is no shared access |
| Underground bases, same system (B03) | **Absent** | Build blocked outside zone `"over"` (`Game.ts:3440,3477`); base crafting also requires `"over"` (`base-craft.ts` near-check) |
| 240-piece cap + perf investigation | Cap done; investigation **not found** | `BUILD_LIMIT = 240` `homestead.ts:16`, enforced in `placementIssue:323` and `readHomestead:338+`. No benchmark/perf investigation found in the building files — Notion requires one before raising the cap |
| Advanced farming / cooking (B04) | Partial | Cooking exists via campfire/base recipes (solo). Farming absent: planter is decorative (`homestead.ts` STONE_PIECES), well interaction is flavour text only; no crops, growth, harvest, seasons |
| Livestock / taming / breeding (B05) | **Absent** in building systems | No livestock, feed, breed, or tame code tied to bases |
| Enemy raids + defence (B08) | **Absent** | No raid code in `systems/` or `Game.ts`; nothing damages pieces (hence no repair need yet). Warning/offline rules still open in Notion |
| Settlement tiers | Partial | `settlement.ts:19-31` camp (bed+fire) → village (4 beds, well, bench, 4 palisade, 10 stored food); ledger only — header comment `:5-8` states no NPCs spawn yet, town/city are later tiers |
| NPC routines/reputation (B06), travel/mounts (B07) | Out of building scope | Not assessed here; settlement ledger spawns no NPCs (`settlement.ts:5-8`) |

Piece catalogue for reference: 30 kinds — 10 base pieces (`homestead.ts:32-42`), 7 additional stations registered from `base-stations.ts` (9 stations total; bench/campfire are base pieces), 13 stone/furniture pieces (`STONE_PIECES:130-169`). Tests: `homestead.test.ts` 12 tests, `settlement.test.ts` 7 tests. Solo persistence includes legacy plot-save migration and validation in `readHomestead:338-376`, plus bed respawn.

---

## Verified Gaps (approved intent, ranked)

1. **Shared bases do not exist (B02, HIGH).** Solo hard gate (`Game.ts:3418,3476`, `base-craft.ts:18`), no owner, no permissions, no structure IDs, per-character solo-meta storage (`homestead-save.ts:9-17`). This blocks the Notion acceptance test outright: "construct and reload a shared base, verify permissions and resource conservation." Closing it is a multiplayer + save-format change requiring explicit approval and a migration decision — not started here.
2. **No protected locations (B01, HIGH).** Placement validates bounds/terrain/collision/cost but never where building is forbidden, so bases can be built inside towns and landmarks, contrary to "free placement except protected locations."
3. **Snapping is mandatory, not optional (B01, MEDIUM).** The 2 m grid (`homestead.ts:206-217`) is the only placement mode; approved intent is free placement with optional snapping. Positional `pieceKey` identity also depends on the grid, so this interacts with gap 1.
4. **No repair, and nothing to repair (B02/B08, MEDIUM).** No piece health, damage, or repair action; raids are absent, so the approved raid→defend→repair loop has no first or last step.
5. **Underground building absent (B03, MEDIUM).** Zone `"over"` gate excludes caves/underground entirely; approved intent is the same system underground.
6. **Farming/livestock absent (B04/B05, MEDIUM).** Decorative planter and flavour-text well only; no crop-to-meal loop (a Notion acceptance item) and no animal care at bases. Cooking alone exists, solo-only.
7. **240 cap unbenchmarked (LOW).** Cap is enforced, but the performance investigation Notion requires before raising it was not found in the building code.

## Proposed — NOT Approved (do not treat as gaps)

Held for Round 6 (B09): structural support/collapse (current roof rule — one supporting wall, `homestead.ts:250-255,326` — is the only structural constraint), village-scale settlements, recruitable workers, production queues, connected storage (note: crafting already pulls from all chests via `storedCount`, `base-craft.ts:24`, so storage is de-facto connected for crafting only), dynamic economy, offline raid protection, food spoilage/preservation. Settlement tiers stop at village (`settlement.ts:19-31`), consistent with B09 being held.

## Still Undecided in Notion

Exact owner/member/visitor permission rules; raid timing and offline rules; crop count/soil simulation. These need decisions before B02/B04/B08 can be specified, let alone built.

---

## UNAPPROVED Fix Proposals (sequenced, for decision only)

1. **B01 completion (solo-safe first):** protected-area validation in `placementIssue` (data-driven no-build zones) — small, testable, no save change. Optional snapping is larger: it breaks positional `pieceKey` identity and should wait for proposal 2.
2. **B02 shared-base design decision:** structure IDs + owner/permissions data model, shared persistence, atomic transfers, two-player/reload/permission-denial tests. **This is an MP/save change needing Charlie's explicit approval and a migration plan; no schema designed here.**
3. **B03 underground:** lift the `"over"`-only gate once terrain/placement validation exists underground; prevent regeneration inside bases.
4. **B08+B02 repair loop:** piece health + repair action only alongside raids (warning, defence, recovery), with offline rules decided first.
5. **B04/B05:** seasonal crops → harvest → cooking bonuses; livestock care/breeding — after B01/B02, per Notion order.
6. **Cap benchmark:** measure frame/save cost at 240 pieces before any increase.

**Acceptance tests owed (from Notion, none currently passable for shared play):** construct + reload a shared base; permission denial; simultaneous transfers; disconnect/save recovery; resource conservation; crop-to-meal and animal-care loops; defend a base in a test raid.
