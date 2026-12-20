# W03 shared excavation authority · proposal for Devin

**Pending review.** Based on [Q06 at d6867bf](https://github.com/rj2cm24wg9-jpg/veyr/blob/d6867bffa8298bce0b98dca54c0fe2ffeaa67396/Docs/programme/Q06_REALM_AUTHORITY_BASELINE.md) and main `cb866a3fe6b39af73717a909012827a72ee5b993`. Full W03 stays with Devin after W02, W10 and Q02. No production changes or asset/content work.

Q06 found that a second funded request can spend again. The proposed guarantee is one committed effect per world, character and logical edit, even if the reply disappears. A client sending a new ID for every network attempt loses this guarantee.

## Evidence and limits

[The test](../../web/server/w03-terrain-edit-authority.test.mjs) uses an in-memory realm for real credentials, membership, session rotation and heartbeat. Only temporary SQL objects model the edit. Integer targets stand in for chunk addresses. Seeded version rows, a fixed cost of one and yield of two make duplicate effects visible. A local pending file models durable storage. The gap test reads the log directly. No terrain data, plot geometry, real tool economy, browser transport, persistent migration or hosted DB is involved.

Node 24.22.3 from `web` ran `node --test server/w03-terrain-edit-authority.test.mjs` (9 passed) and `node --test server/rpc.test.mjs server/exchange.test.mjs` (187 passed). PGlite queues concurrent submissions on one connection. Reverse-order tests verify atomic outcomes under serialization. They cannot establish deadlock freedom or independent transaction isolation.

## Proposed storage and RPC contract

All fields below are required. Use foreign keys to vm_worlds and vm_characters with lifecycle rules that retain committed identities through soft deletion. Restrict direct reads and writes to the authority role.

| Relation | Columns | Key and constraints |
|---|---|---|
| vm_edit_clock | world_id uuid, seq bigint | PK world_id, seq starts at 0 |
| vm_edit_versions | world_id uuid, zone text, cx int, cz int, version bigint | PK (world_id, zone, cx, cz), version starts at 0 |
| vm_edit_receipts | world_id uuid, character_id uuid, edit_id uuid, payload_hash bytea, seq bigint, result jsonb | PK (world_id, character_id, edit_id), unique (world_id, seq), 32-byte digest |
| vm_edit_deltas | world_id uuid, seq bigint, changes jsonb | PK (world_id, seq), FK to receipt by that pair |

Keep receipts for the world lifetime. Compact deltas only behind a durable snapshot. Use Devin's authoritative cell storage and existing inventory rows in the same transaction. Versions can live on the corresponding storage rows if the keys and lock order match.

```sql
vm_edit(p_player uuid, p_secret text, p_world uuid, p_char uuid,
        p_session uuid, p_edit_id uuid, p_payload jsonb) returns jsonb
vm_edit_since(p_player uuid, p_secret text, p_world uuid, p_char uuid,
              p_session uuid, p_after bigint, p_limit int) returns jsonb
vm_edit_snapshot(p_player uuid, p_secret text, p_world uuid, p_char uuid,
                 p_session uuid) returns jsonb
```

Example proposed v1 payload, subject to W02 coordinate review

```json
{"v":1,"op":"dig","zone":"over","material":"sand","cells":[[0,0,0]],"expected":[[0,0,"7"]]}
```

Cells are integer (x,y,z). Expected entries are (cx,cz,version). Derive touched chunks server-side using the agreed grid, including negative coordinates. Reject unknown fields, duplicate cells or chunks, noncanonical numbers, invalid ranges, oversized edits and any missing or extra version. Sort cells and expected entries numerically by coordinate. Hash SHA-256 of the UTF-8 PostgreSQL jsonb text of the normalized v1 object on the server. Freeze this serializer with golden vectors across upgrades. Exclude transport, secrets, session and ID. The prototype uses a reduced tuple with the same ordering principle. Encode bigint counters as decimal strings on the production wire to avoid JavaScript precision loss.

## Proposed transaction

1. Authenticate player and owned live character. Lock the live world FOR UPDATE, then membership, character, affected plot rows by ID and version rows by (zone COLLATE "C", cx, cz). Recheck ownership and deletion under lock. Require matching player and character, no leave timestamp, current non-null session, last_seen newer than 40 seconds and world edit rights. The session is a public label, never a credential. Apply the same identity and freshness gates plus read rights to sync calls.
2. After the character lock and before plot or version locks, compare the canonical digest with the receipt. If equal return the stored result unchanged, even after moving, spending stock or changing versions. Reject a changed digest as key reuse. Bind IDs on commit. A rejected intent that is revised gets a fresh ID.
3. For new work require accepted position newer than 10 seconds, same zone, legal tool, range to every cell, support and bounds. Deny protected spawn, portal, quest, structure and reserved cells. Check every intersecting plot against current ownership or explicit build grant. Fail closed on ambiguous protection data. Serialize plot creation and protection changes with the same world lock.
4. Treat absent version rows as zero under the world lock. Compare the full expected set before writing. On mismatch return status conflict and all current touched versions with no effects. Create required rows in canonical order only for accepted work. Derive costs, capacity and yield from locked authoritative state. Reject the whole edit if any cell or debit fails.
5. Apply all cells and inventory changes, bump each touched version once and increment the world clock row once with UPDATE RETURNING. Avoid nontransactional sequence allocation. Insert the immutable receipt and one ordered public delta before commit. Store status committed, edit ID, sequence, new versions and exact cost/yield in the result. Include authoritative cell changes and versions in the delta, excluding private balances and credentials. Roll back everything on error. Publish from the committed log only.

## Proposed client recovery and rollout

Persist a random UUID and immutable payload in IndexedDB scoped by realm, world and character **before** sending. Keep credentials separate. Retry uncertain outcomes with the same ID and body after authenticating and re-entering with the new session. On acknowledgement reconcile authoritative inventory and mark the pending record resolved atomically. Never reapply a historical receipt as an inventory increment. On conflict resync and require a new intent. On permission loss suspend pending writes.

Persist the last contiguous applied sequence with local state. Treat broadcasts as hints. Ignore old sequences, buffer gaps and request ordered pages after the watermark. Return head, oldest retained sequence and deltas, with a server page cap. Recheck head on reconnect and periodically for a missing final broadcast. If history is missing, load state, versions and watermark from one consistent snapshot and drain later deltas. An edit acknowledgement alone cannot advance past a gap.

Add versioned RPCs and tables through reviewed, rerunnable migrations with restricted grants, fixed search path and API allowlist tests. Seed existing worlds at sequence zero from an agreed snapshot. Enable writes only after compatible clients advertise support and all shared writers use the same transaction. Keep legacy worlds unchanged and incompatible clients out of writable shared worlds. Disable new writes on rollback while preserving receipts, snapshots and log. Review world-lock throughput, receipt retention, protection policy, payload bounds and grid mapping before approval.

## Implementation verification gate

Repeat on the real schema with two isolated browser clients and two independent PostgreSQL connections. Synchronize starts, hold locks deliberately, swap winners and use bounded lock timeouts. Inspect committed rows and both views after each case.

- Q06 repeated join, entry and heartbeat, expired roster and replaced session, forged secret, borrowed character, non-member, one avatar, unchanged position, inventory and quests. Repeat last-charge and ample-stock cases and MP-12 generation-scoped reward replay. Legacy craft, use and play-time gaps remain separate.
- W03 duplicate submissions, lost reply across browser restart and session rotation, changed payload, scoped UUID reuse, stale versions and reverse overlapping edits. Require identical replay receipts, one economic effect, one sequence per commit, complete conflict versions, no deadlock or partial writes.
- Force failure after debit and at delta insertion. Verify no orphan receipt or sequence gap. Drop, duplicate and reorder broadcasts, recover from watermark and compacted history, and compare both clients with storage.
- Exercise protected boundaries, revoked plot grants, stale positions, incompatible clients, migration reruns and write disablement before rollout.
