# Terrain Edit Rollback & Grief Recovery Support

Support document for the primary (terrain) lane.
Covers rollback of terrain edits, audit trails, co-op permission interplay,
save-size budgets, and acceptance checks.

---

## 1. Existing State Model (reference)

The codebase already tracks persistent, per-device breakable state:

- `SeamState` (`web/src/game/data/mining.ts`) stores `{ left: number; resetAt: number }` per seam.
- `Vein` entries carry a unique `id` (e.g. `"v_over_quarry"`); the helper `broken(mg, id)` checks an `mg: string[]` array to decide whether a wall has been opened.
- `SEAM_RESPAWN_SECONDS` (150 s) governs natural seam reset — a precedent for time-gated state reversal.
- Seam identifiers follow the pattern `seam_<zone>_<ore>_<index>` (built by `seamField`), giving every destructible element a stable, zone-scoped key.

These conventions should extend to any future terrain-edit ledger.

---

## 2. Audit Trail

### 2.1 Edit Record Schema — PROPOSAL

Each terrain mutation should be journalled as:

| Field | Type | Notes |
|-------|------|-------|
| `editId` | string | Monotonic, e.g. `edit_<zone>_<seq>` (mirrors `seam_<zone>_<ore>_<i>` pattern from `seamField`) |
| `zone` | `ZoneId` | Reuses the zone taxonomy already keying `SEAMS` and `VEINS` |
| `actor` | string | Player or co-op guest id |
| `timestamp` | number | Epoch ms |
| `kind` | enum | `"break" \| "place" \| "rollback"` |
| `payload` | object | Minimal delta (see §5 budget) |

### 2.2 Retention — PROPOSAL

- Keep the last **200 edits per zone** in the local codex (consistent with the single-player, on-device storage described in the mining header comment: *"the walls broken are kept with the codex on this device"*).
- Older entries are compacted into a summary count only.

---

## 3. Realm-Owner Rollback

### 3.1 Granularity — PROPOSAL

Rollback should operate at two levels:

1. **Single-edit undo** — reverse the most recent `editId` for a zone.
2. **Bulk rollback-to-timestamp** — revert all edits in a zone after a chosen journal entry, replaying in reverse order.

Both emit a `kind: "rollback"` audit record so the trail is never silently rewritten.

### 3.2 Seam & Vein Interaction

- Rolling back a broken vein wall must re-insert its `id` removal from the `mg` array checked by `broken()` (`web/src/game/data/mining.ts`).
- Seam state (`SeamState.left`, `SeamState.resetAt`) should be snapshot before any edit that repositions or removes a seam, so rollback can restore yield.
- `SEAM_RESPAWN_SECONDS` (150) already models timed recovery; rollback should **not** reset a seam's respawn clock — only terrain geometry.

---

## 4. Co-op Permission Interplay

### 4.1 Permission Tiers — PROPOSAL

| Tier | May edit terrain | May rollback own edits | May rollback others' edits |
|------|-----------------|----------------------|---------------------------|
| Guest | Zone-limited | Yes | No |
| Trusted | All zones | Yes | No |
| Owner | All zones | Yes | Yes |

### 4.2 Acceptance Checks — PROPOSAL

Before an edit is committed:

1. **Tier gate** — actor's tier must permit the target `ZoneId`.
2. **Ore-tier gate** — if the edit would destroy a seam, verify the actor's pick tier via `seamDamage(ore, pickTier)` (`web/src/game/data/mining.ts`); zero damage ⇒ reject.
3. **Vein gate** — `veinRefusal(v, pickTier)` must return `null`; otherwise surface its refusal string to the actor.
4. **Budget gate** — see §5; reject if the zone's edit ledger would exceed its byte cap.
5. **Cooldown** — no more than 1 terrain edit per `SEAM_RESPAWN_SECONDS / 30` seconds (5 s) per actor, to throttle grief.

---

## 5. Save-Size Budget

### 5.1 Baseline — PROPOSAL

Current per-seam cost: one `SeamState` (two numbers) + one `id` string.
With 60+ seams in `SEAMS` and 5 veins in `VEINS`, the existing footprint is modest.

### 5.2 Edit Ledger Cap — PROPOSAL

- **Per-zone cap**: 200 edit records × ~120 bytes ≈ **24 KB per zone**.
- **Global cap**: sum of all zone ledgers ≤ **192 KB** (8 zones × 24 KB).
- Compaction: when a zone ledger hits 200 entries, oldest 50 are replaced by a single summary record.

### 5.3 Payload Minimisation — PROPOSAL

- Store only the delta (changed cells/blocks), not full snapshots.
- Reference seams/veins by their existing `id` strings rather than duplicating coordinates already defined in `SEAMS`/`VEINS`.

---

## 6. Acceptance Test Checklist

| # | Test | Grounded in |
|---|------|-------------|
| 1 | Breaking a vein wall records an audit entry with matching `Vein.id` | `VEINS[].id`, `broken()` |
| 2 | Rollback of a vein re-seals the wall (`broken()` returns false) | `broken(mg, id)` |
| 3 | Guest cannot rollback another player's edit | §4.1 tier table |
| 4 | Edit rejected when `seamDamage()` returns 0 | `seamDamage(ore, pickTier)` |
| 5 | Edit rejected when `veinRefusal()` returns non-null | `veinRefusal(v, pickTier)` |
| 6 | Ledger compacts at 200 entries without data loss for recent edits | §5.2 cap |
| 7 | Rollback does not reset `SeamState.resetAt` | §3.2 |
| 8 | Cooldown rejects rapid sequential edits (< 5 s apart) | §4.2, `SEAM_RESPAWN_SECONDS` |

---

*All items marked PROPOSAL require primary-lane review before implementation.
No game code has been modified; all references point to `web/src/game/data/mining.ts`.*
