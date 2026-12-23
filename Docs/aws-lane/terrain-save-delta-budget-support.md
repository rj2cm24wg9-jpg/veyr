# Terrain Save Delta Budget Support

> **Lane**: AWS / persistence support
> **Status**: Transfer-ready for primary (terrain-engine) lane
> **Scope**: Storage estimates, delta compaction, corruption/versioning, load-time budget, acceptance tests

---

## 1  Current Mining State (grounded in source)

The mining system is defined in `web/src/game/world/mining.ts`.

| Symbol / concept | Detail |
|---|---|
| `SEAMS` (imported from `web/src/game/data/mining`) | Static array of seam definitions; each entry carries `id`, `zone`, `ore`, `face`, `x`, `z`. |
| `ORES` (same import) | Lookup keyed by ore kind; provides `hits` (max HP), `item`, `tier`, `color`. |
| `SeamNode` (from `web/src/game/world/nodes`) | Runtime node per seam: `{ id, item, kind, tier, max, seal, x, y, z, seam, showDamage }`. |
| `showDamage(left)` | Per-instance callback; updates instanced-mesh transform + `aCrack` attribute. A seam with `left <= 0` is rendered as a flat rubble stub (scale collapse in the `!intact` branch). |
| `ZoneId` / `ZONES` (from `web/src/game/data/zones`) | Zone lookup provides `ox` offset; seam world-x = `ZONES[zone].ox + s.x`. |
| Collision | `col?.circle(x, z, radius, () => shown > 0)` — collision is conditional on seam being intact. |

Each seam's mutable gameplay state reduces to two values: **`left` (remaining hits)** and **`seal` (respawn lock / timestamp)**. Everything else is derived from static data or recomputed by `showDamage`.

---

## 2  Storage Estimate Per Excavation Edit

Minimal delta per seam interaction:

| Field | Type | Bytes |
|---|---|---|
| `seam.id` (key) | uint16 | 2 |
| `left` (remaining hits) | uint8 (max = `ORES[kind].hits`, small int) | 1 |
| `seal` (null or timestamp ms) | 0 or uint48 | 0–6 |
| **Per-edit total** | | **3–9 bytes raw** |

With JSON encoding (current likely format): `{"id":42,"left":2,"seal":null}` ≈ 30–45 bytes.

**Estimate for a full zone snapshot**: if `SEAMS` contains ~100 entries per zone, worst-case dirty-all ≈ 100 × 9 = **900 bytes binary / ~4.5 KB JSON**.

> **PROPOSAL**: Use a binary packed format (MessagePack or flat buffer) for delta payloads to stay under 1 KB per zone even at 100 % dirty rate.

---

## 3  Chunk Delta Compaction

Because seam state is keyed by the static `seam.id` from `SEAMS`, deltas are naturally idempotent — a newer write for the same id fully replaces the older one.

**PROPOSAL — compaction strategy**:

1. **Write-ahead log (WAL)**: Each excavation hit appends a micro-delta (`id`, `left`, `seal`).
2. **Compact on zone exit or every N seconds**: Merge WAL entries per `id`, keep only latest, write a single zone snapshot.
3. **Snapshot cap**: One row per `ZoneId` in DynamoDB (or one S3 object per zone). Max item size is bounded by `SEAMS.filter(s => s.zone === zone).length × 9` bytes — well within 400 KB DynamoDB item limit.
4. **Tombstone**: When `left === max` (full respawn), the entry can be **omitted** from the snapshot (default = pristine), shrinking storage over time.

---

## 4  Corruption & Versioning Checks

| Check | Detail |
|---|---|
| **Schema version header** | PROPOSAL: Include a `version: uint8` at the start of every snapshot. Loader rejects or migrates unknown versions. |
| **ID validation** | On load, discard any `id` not present in the current `SEAMS` array. This guards against stale data after content patches that remove or renumber seams. |
| **Range clamp** | `left` must satisfy `0 <= left <= ORES[seam.ore].hits`. Out-of-range values are clamped and logged. Derived from `data.hits` used in `showDamage`. |
| **Seal sanity** | `seal` must be `null` or a timestamp ≤ now + max-respawn-window. Future timestamps beyond tolerance are nullified. |
| **CRC-32 trailer** | PROPOSAL: Append a CRC-32 (4 bytes) to the binary payload. On mismatch, discard snapshot and reset zone to pristine (safe because `showDamage(data.hits)` is the default in `seamNodes`). |
| **Idempotent default** | The `for … seams.entries()` loop in `seamNodes` always calls `showDamage(data.hits)` before any saved state is applied, so a missing or corrupt snapshot simply yields a fresh zone — no crash path. |

---

## 5  Load-Time Budget

Target: saved state must be **applied within the same frame budget that `seamNodes` already uses** (one `for` loop over `seams`).

| Phase | Cost | Budget |
|---|---|---|
| Deserialise binary snapshot | O(n) where n = dirty seams in zone | < 0.5 ms for 100 entries |
| Build lookup `Map<id, {left, seal}>` | O(n) | negligible |
| Inside existing `for (const [i, s] of seams.entries())` — lookup + `showDamage(left)` | Already O(1) per seam; `showDamage` sets transform + `aCrack` attribute, triggers `needsUpdate` | No additional GPU upload beyond what already happens |
| Total additional frame cost | | **< 1 ms** (PROPOSAL: assert in dev build) |

> **PROPOSAL**: Fetch the zone snapshot **before** calling `seamNodes` so the data is synchronously available inside the loop. Avoids a second pass and a second `instanceMatrix.needsUpdate` flush.

---

## 6  Acceptance Tests

All tests reference symbols/structures from `web/src/game/world/mining.ts` and its imports.

| # | Test | Criteria |
|---|---|---|
| T1 | **Round-trip fidelity** | For every entry in `SEAMS`, set `left` to a random valid value and `seal` to a timestamp. Serialise → deserialise. Assert all fields match. |
| T2 | **Compaction idempotence** | Append 5 deltas for the same `seam.id` with decreasing `left`. Compact. Result contains exactly one entry with the final `left`. |
| T3 | **Tombstone elision** | Set `left = ORES[kind].hits` (pristine). After compaction the entry is absent from the snapshot. On load, `showDamage` is called with `data.hits` (default path). |
| T4 | **Unknown-id rejection** | Inject an `id` not in `SEAMS`. On load, entry is silently discarded; no `SeamNode` is affected. |
| T5 | **Range clamp** | Supply `left = 255` for a seam whose `ORES[kind].hits` is e.g. 5. Loader clamps to `max`. |
| T6 | **CRC corruption** | Flip one byte in a valid payload. Loader detects CRC mismatch, discards snapshot, zone loads pristine. |
| T7 | **Version migration** | Snapshot with `version = 0` is loaded by a `version = 1` reader. Migration path runs; fields are correct. |
| T8 | **Load-time budget** | In dev build, instrument `seamNodes`; assert total apply time < 2 ms for the largest zone. |
| T9 | **Collision consistency** | After loading a snapshot where `left = 0`, the `col?.circle` predicate (`() => shown > 0`) returns `false` — no collision on depleted seam. |
| T10 | **Zone-scoped isolation** | Save deltas for zone A. Load zone B. Zone B snapshot contains no zone-A ids. |

---

## 7  Summary for Primary Lane

- Mutable state per seam is tiny (3–9 bytes); the static `SEAMS`/`ORES` data drives everything else.
- `showDamage(left)` is the single integration point — call it with the persisted `left` value inside the existing `seamNodes` loop.
- All proposals above are marked **PROPOSAL** and require primary-lane approval before implementation.
