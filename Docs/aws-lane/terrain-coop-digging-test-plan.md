# Co-op Digging Test Plan

> **Scope**: Test planning only — the primary lane owns sync implementation.
> Items marked **PROPOSAL** are suggestions for the primary lane to accept or revise.

---

## 1  Key Symbols & References

All tests are grounded in the mining module at `web/src/game/world/mining.ts`:

| Symbol / Concept | Location | Relevance |
|---|---|---|
| `SeamNode` | returned by `seamNodes()` | per-seam state: `id`, `max` (from `data.hits`), `showDamage(left)` |
| `showDamage(left)` | closure per seam instance | drives instance matrix + `aCrack` attribute; skips work when `shown === left` |
| `aCrack` | `InstancedBufferAttribute` on geometry | crack-depth uniform consumed by the fragment shader |
| `damage.needsUpdate` | set inside `showDamage` | GPU upload flag — must be true after every mutation |
| `col?.circle(…, () => shown > 0)` | collider registration | collider predicate depends on current `shown` value |
| `data.hits` | from `ORES[s.ore]` | authoritative max-HP per ore kind |
| `s.id` | from `SEAMS` data | unique seam identifier used in `SeamNode.id` |

---

## 2  Test Scenarios

### 2.1  Simultaneous Excavation — Same Seam

| # | Step | Expected |
|---|---|---|
| 1 | Player A and Player B both target the same `SeamNode.id`. | Both clients accept the action locally. |
| 2 | Both clients call `showDamage(left)` with decremented `left`. | `aCrack` value equals `1 - left / data.hits` on both clients. |
| 3 | Hits arrive in different order on each client. | After reconciliation, both clients converge to the same `shown` value. |
| 4 | Final hit reduces `left` to 0. | `showDamage(0)` flattens the instance (`scale.y` collapses, `scale.x *= 0.54`). Collider predicate `() => shown > 0` returns false on both clients. |

### 2.2  Simultaneous Excavation — Adjacent Seams

| # | Step | Expected |
|---|---|---|
| 1 | Player A mines seam X, Player B mines seam Y (same zone, same `InstancedMesh`). | Each seam's `showDamage` updates its own instance index `i`. |
| 2 | Both `instanceMatrix.needsUpdate` and `damage.needsUpdate` are set. | GPU receives both updates in the same frame without overwrite. |

### 2.3  Conflicting Edits (Over-mining)

| # | Step | Expected |
|---|---|---|
| 1 | Seam has `left === 1`. Both players send a hit before either receives the other's confirmation. | Server (or authority) resolves to `left === 0`; one hit is redundant. |
| 2 | The redundant hit is rejected or no-oped. | `showDamage` is not called with a negative value. |
| 3 | **PROPOSAL**: Authority should clamp `left` to `Math.max(0, left)` before broadcast. | Prevents negative crack values (`1 - left / data.hits` must stay in 0–1). |

### 2.4  Join-in-Progress Terrain State

| # | Step | Expected |
|---|---|---|
| 1 | Player A has partially mined several seams (various `shown` values). Player B connects. | Player B receives current `left` for every `SeamNode.id` in the zone. |
| 2 | Player B's `seamNodes()` runs during zone init. | After instancing, each seam's `showDamage(left)` is called with the authoritative value. |
| 3 | Depleted seams (`left === 0`) appear flattened; collider predicate returns false. | Visual and collision parity with Player A. |
| 4 | **PROPOSAL**: Sync payload should be a map of `SeamNode.id → left` so `seamNodes` can apply state in its existing per-seam loop. | Keeps coupling minimal; primary lane defines wire format. |

### 2.5  Disconnect & Recovery

| # | Step | Expected |
|---|---|---|
| 1 | Player A disconnects mid-swing. | In-flight hit is either committed server-side or discarded; no partial `left` state. |
| 2 | Player A reconnects. | Receives full seam state snapshot (same as join-in-progress §2.4). |
| 3 | `showDamage` is called for every seam; `shown` resets from `-1` default so all instances refresh. | `instanceMatrix.needsUpdate` and `damage.needsUpdate` both set. |
| 4 | **PROPOSAL**: On reconnect, skip the `if (shown === left) return` early-out by resetting `shown = -1` before applying snapshot. | Guarantees visual refresh even if server value equals stale local value. |

### 2.6  Respawn / Seal Timer

| # | Step | Expected |
|---|---|---|
| 1 | Seam is depleted (`left === 0`). Respawn timer expires. | Authority broadcasts reset; `showDamage(data.hits)` restores full geometry and re-enables collider. |
| 2 | One client is mid-zone, another is away. | Away client receives state on next zone enter (§2.4). Present client applies immediately. |
| 3 | **PROPOSAL**: `SeamNode.seal` (currently `null` in `seamNodes`) could carry a server-issued respawn timestamp for display. | Primary lane decides format. |

---

## 3  Acceptance Checks

| Check | Criterion |
|---|---|
| **Visual convergence** | All connected clients show identical `aCrack` values (within float tolerance) for every `SeamNode.id` in the zone within one network round-trip after last mutation. |
| **Collider consistency** | `col.circle` predicate `() => shown > 0` agrees with authoritative `left > 0` on every client. |
| **No negative HP** | `left` is never negative; `1 - left / data.hits` stays in [0, 1]. |
| **GPU flags** | After any remote update, both `instanceMatrix.needsUpdate` and `damage.needsUpdate` are `true` before the next render. |
| **Idempotent showDamage** | Duplicate messages with the same `left` value trigger the `shown === left` early-out — no redundant GPU uploads. |
| **Join parity** | A freshly joined client is visually indistinguishable from one that witnessed all prior mining events. |
| **Disconnect safety** | No seam is left in a state unreachable by `showDamage` after reconnect. |

---

## 4  Out of Scope

- Sync protocol design and wire format (primary lane).
- Terrain mesh deformation beyond instanced-seam mining.
- Loot distribution and inventory (gameplay lane).
- Server authoritative hit-rate / anti-cheat validation.

---

*Document is transfer-ready for the primary lane. All proposals are advisory.*
