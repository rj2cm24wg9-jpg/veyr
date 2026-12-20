# Terrain Realm Permissions — Excavation Rules

**Status:** PROPOSAL — nothing described here is implemented yet.

---

## 1. Overview

Shared authoritative destructible terrain is a core feature of the co-op realm
experience. Every block excavated is resolved server-side and replicated to all
connected players. Because terrain is persistent and shared, a clear permission
model is required to prevent grief, protect offline members, and allow realm
owners to maintain control.

This document covers excavation permission rules, griefing prevention, audit
logging, and rollback capabilities.

---

## 2. Roles

| Role | Description |
|------|-------------|
| **Owner** | The player who created the realm. One per realm. |
| **Member** | A player explicitly invited and accepted into the realm. |
| **Guest** | Any authenticated player who joins via a public or link-shared realm but has not been promoted to Member. |

---

## 3. Excavation Permission Rules

### 3.1 Owner Rights — PROPOSAL
- The owner may excavate any unprotected block in the realm.
- The owner may excavate blocks inside another member's protected anchor radius after confirming an explicit override prompt.
- The owner may revoke excavation rights from any member or guest at any time.

### 3.2 Member Rights — PROPOSAL
- Members may excavate any unprotected block outside of another player's protected anchor radius.
- Members may excavate within their own protected anchor radius freely.
- Members may not excavate within another member's protected anchor radius unless that member has granted shared-dig permission on that anchor.

### 3.3 Guest Rights — PROPOSAL
- Guests may not excavate by default.
- The owner may enable a realm-level flag, `guest_excavation_allowed`, to permit guests to excavate unprotected surface-layer blocks only (depth ≤ 2).
- Guests may never excavate within any protected anchor radius.

---

## 4. Protected Anchors — PROPOSAL

- A member or owner may place a **protection anchor** on a block they own.
- Each anchor defines a spherical protection radius (default: 8 blocks).
- Blocks inside the radius may only be excavated by the anchor owner or players on that anchor's allow-list.
- Each player is limited to a maximum of 3 active anchors per realm.
- Destroying an anchor requires the anchor owner's confirmation or an owner override.

---

## 5. Griefing Prevention — PROPOSAL

- **Depth gating:** newly joined members may not excavate below depth 10 until they have been a realm member for at least 24 hours.
- **Proximity throttle:** if a player excavates more than 5 blocks within 2 blocks of another player's placed structure within a 60-second window, further excavation in that area is paused for 120 seconds.
- **Reputation score:** repeated rollback targets accumulate a grief score; at threshold the player is auto-demoted to guest and the owner is notified.

---

## 6. Rate Limits — PROPOSAL

| Role | Blocks per minute | Burst cap (5 s window) |
|------|-------------------|------------------------|
| Owner | 120 | 30 |
| Member | 60 | 15 |
| Guest | 20 | 5 |

- Rate limits are enforced server-side before the authoritative terrain mutation is applied.
- Excess requests receive a throttle response; the client should display a cooldown indicator.

---

## 7. Audit Log of Terrain Edits — PROPOSAL

- Every excavation event is written to an append-only audit log partitioned by realm and calendar day.
- Each entry records: `timestamp`, `player_id`, `role_at_time`, `block_coordinate`, `block_type`, `edit_type` (excavate / place / rollback), and `batch_id`.
- Logs are retained for 90 days, after which they are archived to cold storage.
- The owner may view the audit log through a realm management panel.

---

## 8. Rollback of a Bad Edit Batch — PROPOSAL

- The server groups rapid sequential edits by the same player into a **batch** (edits within 2 seconds of each other share a `batch_id`).
- The owner may select a batch from the audit log and trigger a rollback, restoring all affected blocks to their pre-edit state.
- Rollback is itself an audited event and creates a new batch entry of type `rollback`.
- If a rollback conflicts with subsequent legitimate edits by other players, the server should flag the conflict and require the owner to confirm a forced restore.
- Members may rollback only their own most recent batch (self-undo), within a 5-minute window.

---

## 9. Offline Member Protection — PROPOSAL

- When a member is offline, their protected anchor radii remain enforced.
- No player other than the owner may excavate within an offline member's anchor radius.
- If the owner excavates within an offline member's anchor radius, the offline member receives an asynchronous notification upon next login detailing the changes and offering a one-click rollback.
- Anchors of members who have been offline for more than 30 days may be reclaimed by the owner without notification.

---

## 10. Acceptance Tests — PROPOSAL

1. **Owner excavates unprotected block** — block is removed, audit entry is created, all connected clients see the update within one server tick.
2. **Member excavates inside own anchor** — excavation succeeds.
3. **Member excavates inside another member's anchor without permission** — server rejects the request with a permission error.
4. **Guest attempts excavation with flag disabled** — server rejects the request.
5. **Guest excavates surface block with flag enabled** — succeeds for depth ≤ 2, rejected for depth > 2.
6. **Rate limit exceeded** — player receives throttle response; no terrain mutation occurs for excess requests.
7. **Proximity throttle triggers** — after 5 rapid excavations near a structure, further attempts in the area are paused.
8. **Owner rollbacks a batch** — all blocks in the batch are restored; a rollback audit entry is created.
9. **Rollback conflict** — owner is prompted to confirm forced restore when a subsequent edit overlaps.
10. **Offline member protection** — while member is offline, non-owner excavation inside their anchor radius is rejected.
11. **Offline notification** — owner excavates in offline member's radius; on next login the member sees a change summary and rollback option.
12. **Self-undo within window** — member rolls back own last batch within 5 minutes; succeeds.
13. **Self-undo outside window** — member attempts rollback after 5 minutes; server rejects.

---

*All items above are proposals and do not describe current functionality.*
