# B03 · Underground base persistence and authority

**Prep only. All integration choices below are proposals for review.** Base `cb866a3fe6b39af73717a909012827a72ee5b993`. Devin owns implementation after B02 and W03. Reviewed [Q06](https://github.com/rj2cm24wg9-jpg/veyr/blob/d6867bffa8298bce0b98dca54c0fe2ffeaa67396/Docs/programme/Q06_REALM_AUTHORITY_BASELINE.md), [W03](https://github.com/rj2cm24wg9-jpg/veyr/blob/bba6d1e2c595aed702a25ce6b74503eb753065b5/Docs/programme/W03_SHARED_EXCAVATION_AUTHORITY_PREP.md) and [B02](https://github.com/rj2cm24wg9-jpg/veyr/blob/d0fae6462038db50ea661a9c19eb4920ed94b7d1/Docs/programme/B02_OWNERSHIP_STORAGE_PREP.md) without merging them.

## Evidence

The [prototype](../../web/server/b03-underground-base-prep.test.mjs) uses temporary SQL tables and functions with the in-memory realm's real identity, membership, session rotation and inventory helpers. From web on Node 24.22.3, `node --test server/b03-underground-base-prep.test.mjs` passed 9/9 and `node --test server/rpc.test.mjs server/exchange.test.mjs` passed 187/187. No production edits, assets or migrations.

- Common and rare ore and an explicit terrain reserve renewed only when eligible. Neither elapsed time nor claim release erased excavation history.
- Owner, shared member and stranger checks covered mixed footprints, private claims, protected sites, revocation and expiry. Duplicate UUIDs returned one receipt. Changing the footprint or version under the same key failed.
- Same-cell and overlapping submissions produced one whole winning footprint each. Forcing receipt insertion to fail rolled back inventory, cells, versions, event and sequence. The retry received sequence 1.
- A JSON checkpoint restored a base and tunnel. The reconnecting member replayed two missed deltas, ignored a duplicate and recovered the original acknowledgement. Six voids corresponded to six stone units across two bags and four committed edits.

**Limits.** PGlite queues submissions on one connection. These tests cannot establish deadlock freedom, independent transaction isolation or browser convergence. Reload replaces the cell projection from serialized data while inventory, membership, clock and receipts stay on that connection. No process restart, hosted DB, geometry, building, placement or actual client persistence was exercised. The fixture uses integer addresses, a single claim per world, one invited character, one stone unit per dig and supplied elapsed seconds. It does not enforce physical reach or tool balance.

## Proposed state and renewal contract

Use W03's authoritative storage and sequence. B03 adds persistence and permission rules to that path. Key cells by world, zone and integer x/y/z. Keep generator revision, original host and occupancy, current state, **ever excavated** marker, player placement identity, resource class, remaining units, generation, next eligible server time and version. Resolve claim and protection from current overlays under lock. Retain excavation history independently of claim lifetime, inventory and current visible material.

| State or overlay | Background renewal rule |
|---|---|
| Protected site, current claim or occupied structure footprint | Exclude every renewal class, including untouched cells |
| Excavated tunnel, room, shaft or previously excavated backfill | Permanent exclusion, even after release, transfer or demolition |
| Player block, natural cave air, unknown origin or missing history | Exclude. Absence of a stored cell cannot authorize filling a void |
| Unclaimed, never-dug, depleted natural solid host | Restore ore availability only when due. Preserve occupancy |
| Explicit unused generator reserve | Allow terrain renewal only for a verified non-traversable reserve with no exclusions. Disable if W03 cannot distinguish it from air |

The test uses 150 seconds for common ore and reserves and 900 seconds for rare ore. These are trial values. Production should calculate due time on the server and recheck eligibility under the same world lock as edits. Never infer eligibility from a timer alone. A no-op tick changes no version or sequence. A successful tick advances the affected versions and writes one ordered delta without inventory credit. Never create a reserve from a dig. Rebuilding a chunk must apply saved excavation records before any renewal pass.

## Proposed edit contract

1. Reuse W03's edit RPC with authenticated player, character, world, current session, logical UUID, operation, canonical sorted targets, expected chunk versions and B02 claim revisions. Derive affected cells, support boundaries and yield server-side. Reject missing, duplicate or out-of-bounds targets.
2. Adopt B02's lock order across writers. Lock world, acting membership, claims by UUID, storage by UUID if affected, character, then inventory and chunk/cell rows in stable coordinate order. This resolves W03's earlier character-before-plot proposal in favour of one common order. Review contention before relaxing world serialization. Renewal and claim changes must take the same world lock.
3. Validate owned live character, active membership, matching session and heartbeat younger than 40 seconds. Protected castles, quest sites, essential roads and boss arenas override every role. Check every affected cell. Individual claims allow the owner. Shared claims add explicitly granted editors. Deny strangers, revoked members and expired sessions. Apply ordinary W03 rules to unclaimed areas. Reject the entire footprint on any denial.
4. After current access checks, find the receipt by world, character and edit UUID. Compare the canonical payload excluding credentials and session. Return matching committed results before mutable checks. Reject changed payloads. For new work recheck claim revisions, fresh position, reach, tools, support, inventory capacity and expected versions. Return current versions on conflict. A revised intent needs a new UUID.
5. Commit excavation marker, occupancy, resource depletion, inventory credit, versions, receipt and ordered delta together. Pay only for newly removed material. Share depletion identity with legacy nodes. Never credit a replay or an already empty cell. Preserve receipt identity through world lifetime and snapshot compaction.

## Proposed reload, migration and verification

Persist immutable pending edits before send. On reconnect authenticate again and replace the session. Load a consistent snapshot with cells, excavation history, overlay revisions and sequence watermark. Apply ordered deltas after the watermark, ignoring older messages. Buffer gaps and fetch the missing range. If history expired, replace the snapshot before processing newer events. Reconcile pending UUIDs through receipts, refresh current inventory and avoid applying a historical yield twice.

Roll out additive versioned fields behind capability checks. Preserve solo saves, legacy claims, storage, entrances and discoveries. Import historical voids conservatively. Keep unknown cells ineligible until reconciled. Compare occupancy, inventory and claim counts on migration reruns. Disable incompatible writes and renewal on rollback while retaining snapshots, receipts and deltas.

**Implementation gate.** Use two browser clients and two independent PostgreSQL connections. Swap winners and hold locks at transaction boundaries.

- Excavate across chunk boundaries, close both clients, restart storage, compact the log and reconnect. Verify traversable space, structures, claims and inventory from both views.
- Race renewal against excavation, backfill, claim creation, release and protection changes. Advance server time through both thresholds and verify no cavity, player block or protected cell changes.
- Race identical and overlapping edits in reverse order. Lose an acknowledgement, change sessions and retry. Verify one payout per removed unit, one receipt per edit and no partial losing footprint.
- Revoke access or transfer ownership while an edit waits. Check both commit orders, stale grants, expired sessions and protected boundaries.
- Force failure after credit and before publication. Verify rollback, no sequence gap, capacity refusal, snapshot fallback and convergence after duplicated or reordered events.
