# Multiplayer-Safety Verification — Mining / Terrain Support Proposals

> **Lane:** AWS / Terrain-support (held-docs)
> **Source of truth:** `web/src/game/data/mining.ts` (read-only reference)
> **Audience:** Primary terrain-engine lane — transfer-ready
> **Scope:** Verify that any future multiplayer (co-op) mode can safely coexist
> with the mining and terrain-gate systems already defined in the codebase.

---

## 1. Current Single-Player Assumptions

The file header comment states explicitly:

> *"Single-player worlds only; the walls broken are kept with the codex on
> this device."*

All analysis below treats that as the baseline and checks what must hold
before any shared-realm work begins.

---

## 2. Shared Realm State — Seam Identity & Determinism

### 2.1 Seam IDs

Every `Seam` carries a deterministic `id` built from zone, ore, and index
(e.g. `seam_${zone}_${ore}_${i}` — see `seamField`). These IDs **must**
remain stable across clients in a shared realm.

- **PROPOSAL:** Any networked seam-state sync must key on the existing
  `Seam.id` values. Do not generate IDs at runtime on each client.

### 2.2 Procedural Mine Geometry

`mineCenter(z)` and `mineWidth(z)` are pure functions of `z`. They are
deterministic and safe for multiple clients to evaluate independently.

- No random seed is involved; no risk of divergence.

### 2.3 Vein IDs

`VEINS` entries use hand-authored `id` strings (e.g. `"v_over_quarry"`).
These are unique, stable, and safe to use as network keys.

---

## 3. Duplication Risks

### 3.1 Seam Drops

`seamDrops(ore, pickTier)` returns a fixed `[item, count][]` array.
`ORES[ore].yield` is the authoritative quantity. If two players mine the
same seam simultaneously, naïve client-side loot grants would **double**
the yield.

- **PROPOSAL:** Seam hit-tracking (`SeamState.left`) and loot emission
  must be authority-controlled (server or host). A client may animate the
  hit but must not credit inventory until the authority confirms the
  state change.

### 3.2 Seam Respawn Timer

`SEAM_RESPAWN_SECONDS` (150 s) governs `SeamState.resetAt`. In co-op the
timer must live on the authority, not per-client, to prevent one player
seeing a respawned seam while another still sees it depleted.

- **PROPOSAL:** `SeamState` (fields `left`, `resetAt`) should be part of
  the shared realm document, not local device storage.

### 3.3 Vein (One-Time Gate) Duplication

`broken(mg, id)` checks a local `string[]` of broken vein IDs. Each
`Vein` grants a one-time `loot` array (e.g. `mat_copper ×5`,
`coin_crown ×30`). Granting this on every client would be a critical
duplication bug.

- **PROPOSAL:** Broken-vein state must be authoritative and shared. The
  loot grant happens once per realm, not once per observer.

---

## 4. Authority Boundaries

| Concern | Authority owner | Clients may … |
|---|---|---|
| `SeamState.left` decrement | Server / host | Send hit request |
| `SeamState.resetAt` | Server / host | Read & display timer |
| `seamDamage` calculation | Either (deterministic) | Compute locally for UI |
| `seamDrops` grant | Server / host | Preview only |
| `broken()` vein set | Server / host | Read for gate rendering |
| `veinRefusal` check | Either (deterministic) | Compute locally for UI |
| `pickFor` / `zoneBand` | Either (deterministic, data-only) | Compute freely |

- **PROPOSAL:** Draw the authority line at **state mutation**. Pure
  look-up functions (`seamDamage`, `veinRefusal`, `pickFor`, `zoneBand`,
  `mineTierAt`) are safe to run on any client because they read only from
  the static `ORES`, `SEAMS`, and `VEINS` constants.

---

## 5. Preserve IDs and Saves

- All `Seam.id` values are derived from the `seamField` / `lode` helpers
  and the ordering of the `SEAMS` array. Reordering or inserting entries
  **changes indices** and therefore changes IDs.
  - **PROPOSAL:** Freeze the current `SEAMS` array order, or migrate to
    content-addressed IDs (e.g. `seam_${zone}_${ore}_${x}_${z}`) before
    any multiplayer persistence ships.

- `VEINS[].id` strings are hand-written and safe, but any addition must
  avoid colliding with existing IDs.

- `SEAM_REACH` (3 m) defines interaction range. In co-op, the authority
  must validate that the requesting player is within `SEAM_REACH` to
  prevent remote-mine exploits.

---

## 6. Acceptance Checks

Before any multiplayer-mining feature is accepted, verify:

1. **ID stability** — `Seam.id` and `Vein.id` values are identical on
   host and every client for the same world seed / data version.
2. **No double-grant** — A seam mined by two players at once yields
   `ORES[ore].yield` total, not per player.
3. **One-time vein integrity** — A `Vein` loot grant fires exactly once
   per realm; `broken()` is consistent across all clients immediately
   after the grant.
4. **Timer consistency** — `SeamState.resetAt` is evaluated on the
   authority clock; clients display but do not independently reset seams.
5. **Reach validation** — Authority rejects hits where the player
   position is farther than `SEAM_REACH` from the seam coordinates.
6. **Save-format compatibility** — Existing single-player codex data
   (broken-vein lists, seam states) can be imported into a shared realm
   without ID collisions or loot re-grants.
7. **Determinism parity** — `mineCenter`, `mineWidth`, `seamDamage`,
   `veinRefusal` return identical results on all platforms (no
   floating-point divergence in the sine calls).

---

*This document is transfer-ready for the primary terrain-engine lane.
All items marked **PROPOSAL** require primary-lane review and approval
before implementation.*
