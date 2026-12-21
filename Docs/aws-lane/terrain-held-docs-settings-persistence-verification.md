# Settings-Persistence Verification — Terrain / Mining Support

> **Lane:** AWS-lane (supporting)
> **Primary owner:** Terrain-engine lane
> **Source under review:** `web/src/game/data/mining.ts` (read-only)
> **Scope:** Verify which player settings and state persist across sessions and
> devices, document defaults, reset behaviour, save-compatibility concerns, and
> flag gaps. All change proposals are marked **PROPOSAL**.

---

## 1. Persisted State Identified in Source

### 1.1 Seam Health — `SeamState`

| Symbol | Path | Shape |
|---|---|---|
| `SeamState` | `mining.ts` | `{ left: number; resetAt: number }` |

- `left` — remaining hit-points on a seam (initial value equals `ORES[ore].hits`).
- `resetAt` — epoch-second timestamp; after this time the seam is full again
  (`SEAM_RESPAWN_SECONDS = 150`).

**Default:** A seam with no stored `SeamState` should be treated as full
(`left === ORES[ore].hits`).

**Gap 1 — no explicit default documented.**
The code exports the type but does not export a factory or constant for the
"pristine" default. Consumers must derive it from `ORES[ore].hits`.

### 1.2 Broken Veins — `broken()`

| Symbol | Path | Signature |
|---|---|---|
| `broken()` | `mining.ts` | `(mg: string[] \| undefined, id: string) => boolean` |

- The first argument (`mg`) is described in the JSDoc as *"kept with the codex
  on this device"* (file header comment: "Single-player worlds only; the walls
  broken are kept with the codex on this device").
- Each `Vein` carries a unique `id` (e.g. `"v_over_quarry"`).
- A vein is broken when its `id` appears in the `mg` string array.

**Default:** `mg` may be `undefined`; `broken()` returns `false` in that case
(wall intact).

### 1.3 Summary of Persistent Keys

| Key concept | Serialised shape | Per-device | Per-session | Cross-device |
|---|---|---|---|---|
| Seam health | `SeamState` per seam `id` | Yes | Yes (timer) | **Unknown** |
| Broken veins | `string[]` of vein ids | Yes (codex) | Yes | **Unknown** |

---

## 2. Defaults & Reset Behaviour

### 2.1 Seam Respawn (Implicit Reset)

`SEAM_RESPAWN_SECONDS` (150 s) governs automatic reset. Once `Date.now()/1000
>= resetAt`, the seam is full. This is a time-based soft reset, not a user
setting.

### 2.2 Vein Permanence

Broken veins are **permanent** per the design comment ("the walls broken are
kept with the codex"). No reset path is described in the source.

**Gap 2 — no manual reset / undo mechanism for broken veins.**
If save data is corrupted or a player wants to replay, there is no documented
way to re-seal a vein.

### 2.3 Hard Reset / New-Game

**Gap 3 — no "clear mining progress" entry-point is exported.**
Neither `SeamState` storage nor the `mg` array expose a reset-all helper.

---

## 3. Save-Compatibility Concerns

### 3.1 Seam ID Stability

Seam `id` values are generated positionally:
`seamField()` → `` `seam_${zone}_${ore}_${i}` ``.
If a seam is inserted into or removed from a zone's position array, every
subsequent index shifts, **silently re-mapping saved state to wrong seams**.

**Gap 4 — positional id generation is fragile across content patches.**

### 3.2 Vein ID Stability

Vein ids are hand-written string literals (e.g. `"v_mire_vault"`), so they are
stable across patches. No gap here.

### 3.3 Ore / Item Key Renames

`ORES` keys and `Vein.loot` reference item ids from `ITEMS`
(`web/src/game/data/items.ts`). A renamed item id would silently break
persisted loot expectations. No migration layer is visible.

**Gap 5 — no versioned save schema or migration path.**

---

## 4. Cross-Device Sync

The file header states *"Single-player worlds only; the walls broken are kept
with the codex on this device."* This explicitly scopes vein progress to the
local device. Seam state is similarly local (timer-based).

**Gap 6 — no cloud-sync or cross-device merge strategy is defined.**

---

## 5. PROPOSAL Items

| # | Proposal | Rationale |
|---|---|---|
| P1 | **PROPOSAL** — Export a `freshSeamState(ore): SeamState` helper that returns `{ left: ORES[ore].hits, resetAt: 0 }`. | Eliminates ambiguity for consumers (Gap 1). |
| P2 | **PROPOSAL** — Add a `resetVeins(): string[]` function returning an empty array, and document it as the canonical clear path. | Addresses Gap 2 / Gap 3. |
| P3 | **PROPOSAL** — Switch seam ids to content-addressed form, e.g. `` `seam_${zone}_${ore}_${x}_${z}` ``, so insertions do not shift ids. | Addresses Gap 4. |
| P4 | **PROPOSAL** — Introduce a `MINING_SAVE_VERSION` constant and a lightweight migration map checked on load. | Addresses Gap 5. |
| P5 | **PROPOSAL** — Define a merge strategy (last-write-wins or union) for the `mg` broken-vein array if cloud save is ever added. | Addresses Gap 6. |

---

## 6. Acceptance Checks

- [ ] Every `SeamState` record round-trips through save/load with no data loss.
- [ ] A missing `SeamState` for a known seam id defaults to full health.
- [ ] `broken(undefined, id)` returns `false` for every `Vein.id` in `VEINS`.
- [ ] Inserting a new seam into `SEAMS` does not corrupt existing saved seam
      states (verifies P3 or equivalent).
- [ ] Renaming an ore key or item id is caught by a typed migration check
      (verifies P4 or equivalent).
- [ ] After a hard reset, `mg` is empty and all `SeamState` entries are absent
      or pristine.
- [ ] `SEAM_RESPAWN_SECONDS` timer resets seam to full after 150 s regardless
      of session boundaries.

---

*Document generated by AWS supporting lane. All proposals require primary-lane
approval before implementation.*
