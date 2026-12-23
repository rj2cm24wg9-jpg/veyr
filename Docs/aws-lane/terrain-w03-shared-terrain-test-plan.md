# W03 – Shared Authoritative Terrain: Test Plan

## Purpose

Verify that server-authoritative excavation (mining seam edits) is correct
under concurrency, reconnection, and late-join scenarios. All references below
are grounded in the current client-side mining implementation at
`web/src/game/world/mining.ts`.

---

## 1 Current Client State (reference only – read-only)

| Symbol / concept | Location | Notes |
|---|---|---|
| `SeamNode` | returned by `seamNodes()` | Per-seam node carrying `id`, `item`, `kind`, `tier`, `max` (= `data.hits`), and mutable damage via `showDamage(left)` |
| `showDamage(left)` | closure inside `seamNodes()` | Drives `aCrack` attribute and instance transform; `left <= 0` collapses the rock to a flat rubble mesh |
| `SEAMS` / `ORES` | imported from `web/src/game/data/mining` | Static seam list (`s.id`, `s.zone`, `s.ore`, `s.face`) and ore definitions (`data.hits`, `data.item`, `data.color`, `data.tier`) |
| `Colliders.circle` | optional collision registration | Guard `() => shown > 0` already tracks whether seam is intact |
| `damage` attribute | `aCrack` `InstancedBufferAttribute` | Normalised crack depth `1 - left / data.hits`; updated per instance |

The server must become the single source of truth for each seam's remaining
`left` value and the item-grant event.

---

## 2 Test Categories

### 2.1 Ordering – Sequential Hit Resolution

| # | Scenario | Expected |
|---|---|---|
| O-1 | Player A sends hit on seam `s.id` when `left = max`. Server decrements to `max - 1`, broadcasts updated `left`. | All clients call `showDamage(max - 1)`. |
| O-2 | Two hits from same player arrive in rapid succession. | Server processes in receive-order; each broadcast carries monotonically decreasing `left`. |
| O-3 | Hit arrives for seam already at `left = 0`. | Server rejects; no item granted, no broadcast. |

### 2.2 Conflict – Concurrent Edits from Multiple Players

| # | Scenario | Expected |
|---|---|---|
| C-1 | Players A and B both hit the same seam (server `left = 1`). A's message arrives first. | A's hit → `left = 0`, item granted to A. B's hit rejected (seam depleted). |
| C-2 | Players A and B hit the same seam (`left = 2`). Messages arrive in same server tick. | Server serialises: first → `left = 1`, second → `left = 0`. Each player receives the item for their own accepted hit only. |
| C-3 | Player A hits seam X, Player B hits seam Y (different seams, same zone). | Independent; both succeed. Verifies no cross-seam locking. |

### 2.3 Reconnect / Resync

| # | Scenario | Expected |
|---|---|---|
| R-1 | Player disconnects, seam is partially mined by others, player reconnects. | On reconnect the server sends current `left` for every seam in the zone. Client calls `showDamage(left)` for each `SeamNode` matched by `s.id`. |
| R-2 | Player disconnects, seam is fully depleted, player reconnects. | Seam arrives with `left = 0`; client renders rubble (collapsed transform, `aCrack = 1`). |
| R-3 | Player had a pending (unacknowledged) hit at disconnect. | **PROPOSAL** – server should ignore stale/duplicate hit messages after reconnect handshake; client should re-derive visual state solely from the authoritative snapshot. |

### 2.4 Anti-Duplication of Mined Items

| # | Scenario | Expected |
|---|---|---|
| D-1 | Client sends same hit request twice (network retry). | **PROPOSAL** – each hit request carries a client-generated idempotency token; server deduplicates within a window. Only one `data.item` granted. |
| D-2 | Server broadcasts `left` update; slow client renders the crack, then receives a duplicate broadcast (e.g. TCP retransmit at app layer). | `showDamage` is idempotent (guard `if (shown === left) return`), so visual is safe. Inventory grant must also be gated server-side. |
| D-3 | Depleted seam (`left = 0`) respawns. Client receives respawn event. | `showDamage(max)` restores full geometry. **PROPOSAL** – respawn message must reset `left` to `data.hits` (`SeamNode.max`) atomically; no item grant until next valid hit. |

### 2.5 Late Joiner State

| # | Scenario | Expected |
|---|---|---|
| L-1 | New player joins zone where all seams are intact. | Server snapshot contains every `s.id` with `left = max`. `seamNodes()` already initialises to `data.hits`; no delta needed. |
| L-2 | New player joins zone with mixed seam states. | **PROPOSAL** – server sends a seam-state array `{ id, left }[]` covering all entries from `SEAMS` for the zone. Client applies `showDamage(left)` per node after `seamNodes()` returns. |
| L-3 | New player joins while another player is mid-swing. | Snapshot reflects last committed `left`; in-flight hit resolves normally via subsequent broadcast. |

---

## 3 Proposed Server Responsibilities (PROPOSAL)

These do not exist yet; they are recommendations for the primary lane.

1. **Seam state store** – keyed by `s.id` (from `SEAMS`), holding `left` (init `ORES[s.ore].hits`).
2. **Hit RPC** – accepts `{ seamId, idempotencyToken }`, validates `left > 0`, decrements, returns `{ newLeft, grantedItem? }`.
3. **Broadcast** – after each accepted hit, emit `{ seamId, left }` to all zone subscribers.
4. **Snapshot on join/reconnect** – emit full `{ id, left }[]` for the player's `ZoneId`.
5. **Respawn timer** (if applicable) – resets `left` to `max`, broadcasts reset.

---

## 4 Pass / Fail Criteria

- Every scenario above must pass with ≥ 2 concurrent clients.
- No item is granted without a corresponding server-side decrement.
- `showDamage` visual state on every client matches the server `left` value
  within one broadcast round-trip.
- Reconnecting or late-joining client reaches identical visual state as
  existing clients within one snapshot + catch-up cycle.

---

## 5 Out of Scope

- Terrain mesh deformation (owned by primary lane).
- Ore drop physics / loot visuals.
- Anti-cheat beyond idempotency (rate-limiting, distance checks).

---

*Document is transfer-ready for the primary terrain lane.*
