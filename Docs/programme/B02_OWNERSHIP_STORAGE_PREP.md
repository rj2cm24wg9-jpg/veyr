# B02 · Ownership and storage prep

**Proposal for review.** Main `cb866a3fe6b39af73717a909012827a72ee5b993`. Full integration depends on B01 and Q06. Sources are the [Q06 audit](https://github.com/rj2cm24wg9-jpg/veyr/blob/d6867bffa8298bce0b98dca54c0fe2ffeaa67396/Docs/programme/Q06_REALM_AUTHORITY_BASELINE.md) and [W03 proposal](https://github.com/rj2cm24wg9-jpg/veyr/blob/bba6d1e2c595aed702a25ce6b74503eb753065b5/Docs/programme/W03_SHARED_EXCAVATION_AUTHORITY_PREP.md). Neither branch was merged. No production changes or assets.

## Prototype evidence

[The test](../../web/server/b02-ownership-storage-prep.test.mjs) loads an in-memory realm and uses real character ownership, world entry, membership, session rotation and inventory functions. Claims, cell keys, invitations, chests, receipts and RPC prototypes exist only in the temporary schema. Integer footprints stand in for resolved B01 cells. Cell zero represents a protected site. Terrain and structure operations stop at permission checks. One wood chest per claim and a ten-unit wood bag cap simplify capacity tests.

From web with Node 24.22.3, `node --test server/b02-ownership-storage-prep.test.mjs` passed 10/10 and `node --test server/rpc.test.mjs server/exchange.test.mjs` passed 187/187. The initial prototype expected a false return on insufficient stock. Main's vm_take_item raises materials (web/server/schema.sql lines 752–757). The prototype now checks balance under lock before attempting the debit.

PGlite serializes overlapping submissions on one connection. The revocation test commits revocation between permission preview and submission. It cannot exercise an independent transaction blocked halfway through a write. Reconnect uses serialized pending requests and real vm_enter in memory. Browser persistence, hosted permissions, spatial validation and deadlock freedom remain unverified.

## Proposed rights and lifecycle

A claim belongs to one character in one world. A shared claim adds explicit character grants. A world code, party membership or world ownership alone confers no claim rights.

| Actor | Terrain edit | Place | Remove | Deposit | Withdraw | Manage |
|---|---|---|---|---|---|---|
| Current owner, either mode | Yes | Yes | Yes | Yes | Yes | Yes |
| Explicit shared member | Yes | Yes | Yes | Yes | Yes | No |
| Guest on individual claim | No | No | No | No | No | No |
| Other world member | No | No | No | No | No | No |
| Left, expired or replaced session | No | No | No | No | No | No |

Review whether removal and withdrawal should require separate opt-in grants. The prototype gives both to shared members. Revoking a grant advances the claim revision. Regranting cannot authorize an old uncommitted request. A committed transfer of goods remains final. Never automatically clear ownership on disconnect.

**Transfer proposal.** Only the current owner can transfer to a live, explicitly granted member of a shared claim. Preserve claim ID, footprint, structures, storage, versions and receipts. Increment the revision, replace the owner and clear all grants, including any former owner access. Require fresh grants thereafter. Individual transfer is disabled in the model. Review recipient confirmation, recovery of abandoned claims and deletion policy before enabling production transfers. Freeze disputed or orphaned claims for adjudication.

## Proposed B01/B02 integration contract

| Relation | Keys and fields |
|---|---|
| vm_claims | PK (world_id, claim_id), owner_character_id, mode, revision bigint, status |
| vm_claim_cells | PK (world_id, zone, x, y, z), claim_id with composite FK to claims |
| vm_claim_grants | PK (world_id, claim_id, character_id), rights, granted_by |
| vm_storage | PK (world_id, storage_id), claim_id, structure_id, capacity, version bigint |
| vm_storage_stacks | PK (world_id, storage_id, stack_uid), item_id, modifier, positive quantity |
| vm_base_receipts | PK (world_id, character_id, action_id), canonical payload, result, committed_at |
| vm_base_audit | PK (world_id, sequence), claim_id, actor, operation, revision, action_id |

Use UUIDs for world, character, claim, storage and logical action IDs. Preserve existing item and stack identifiers. Enforce composite world-scoped references and deny direct client writes. Restrict receipt and inventory reads to authorized actors. Proposed RPCs share the prefix `(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_session uuid, p_action uuid)` and return JSONB.

- `vm_claim_create(..., p_mode text, p_footprint jsonb)` resolves the canonical footprint server-side and inserts every cell in one transaction. A unique conflict aborts the whole claim. Reject empty, duplicate, out-of-range, oversized or protected footprints.
- `vm_claim_manage(..., p_claim uuid, p_revision bigint, p_op text, p_target uuid)` handles grant, revoke and transfer with owner authorization and revision comparison.
- `vm_storage_move(..., p_claim uuid, p_revision bigint, p_storage uuid, p_op text, p_stack text, p_item text, p_qty int)` validates direction, exact source, ownership, reach, quantity, stack rules and destination capacity. Reject equipped, bound or incompatible items. Commit the whole quantity or none. Return action ID, signed delta and committed storage version. Refresh current balances separately.
- Use an internal claim check inside every B01 placement, removal and W03 terrain mutation. A preview grants no lasting authority. Resolve the whole affected footprint including support changes. Reject foreign or mixed claims and enforce world rules outside claims. Protected castles, quest locations, essential roads and boss arenas take precedence over owners and grants. Deny unknown protection state. Block removal of occupied storage until an atomic evacuation policy exists.

## Transaction and recovery proposal

1. Validate device secret and character. Lock the live world, acting membership, claim rows in UUID order, storage rows in UUID order, character rows in UUID order, then inventory and touched cells in stable key order. Recheck ownership and active membership under lock. Require current session and last_seen newer than 40 seconds. Check fresh server position and reach for new spatial actions. The public session label alone cannot authorize anything.
2. The world row serializes absent claims, ACL changes and transfers. All participating writers must acquire it first. W03 proposed character before plot. For combined operations adopt one order across both implementations before rollout. B02 proposes claim before character so revocations and chest writes share a permission boundary. Never take a world lock after acquiring an inventory lock. Reassess throughput before narrowing locks.
3. Recheck permission under the claim lock before exposing a stored receipt. Bind the action UUID to normalized operation, claim, revision, storage, source UID, item and quantity as applicable. Exclude credentials and session. Return an identical prior result before mutable stock or revision checks. Reject changed payloads. Deny receipt access after revocation. For new actions require the expected claim revision. A revocation committed first prevents the write. If the write commits first, revocation cannot undo it.
4. Commit both balances, version, receipt and audit event together. Publish only committed changes. Retain receipt identities through the world lifetime. The prototype covers storage receipts. Extend them to claim creation and management during integration.
5. Persist the immutable request and UUID before first send. On re-entry use new credentials/session with the same pending ID. Reconcile by receipt, refresh authoritative state and clear acknowledged requests without applying a historical delta again. Suspend revoked actions and refresh permissions. Never issue an automatic replacement UUID on uncertain delivery.

## Compatibility and implementation gates

Use additive, rerunnable migrations and capability negotiation. Preserve solo homestead saves and existing character-linked plots. Import only with explicit world and owner mapping, stable IDs and an import ledger. Quarantine overlaps and protected footprints without dropping stock. Compare per-item totals before and after import. Keep incompatible clients read-only for shared claims. Rollback disables writes and retains receipts and inventory history.

Repeat the following on the real schema with two browser clients and two independent PostgreSQL connections. Swap winner order, hold locks at transaction barriers and bound waits.

- Race identical and partially overlapping claims in reverse cell order. Verify one winner, no orphan rows and independent worlds.
- Exercise the full rights matrix, protected boundaries, forged identity, absent membership, stale position and replaced sessions. Revoke while a writer waits, reverse the order, then revoke and regrant.
- Race the last unit and ample stock. Replay deposits and withdrawals after lost replies and session rotation. Change quantity, item, direction, storage and revision under the same ID. Verify a single receipt and balance delta.
- Force failure after debit and before receipt, fill both destinations and race chest removal with withdrawal. Check per-item and modifier conservation across bags and chests.
- Transfer ownership with pending edits. Verify retired access, retained stock, unchanged footprints, consistent audit order and convergence after reconnect. Repeat migration, compatibility and rollback checks.
