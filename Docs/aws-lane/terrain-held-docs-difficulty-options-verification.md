# Terrain / Storyline Support — Difficulty Options Verification

**Status:** PROPOSAL — not yet reviewed or approved.

**Lane:** aws-lane (terrain-held-docs)
**Author:** (aws-lane contributor)
**Date:** 2026-12-21

---

## 1. Scope

This document defines what terrain and mining parameters **may** scale with a
player-chosen difficulty setting, what **must never** scale, and how save and
multiplayer (MP) consistency must be preserved. It provides a verification
checklist with explicit pass/fail criteria so that the main lane (Devin) can
confirm compliance before any difficulty-related work is merged.

No game code changes are proposed here. This is a constraints-and-verification
document only.

---

## 2. Invariants — Must Never Scale

The following elements are **locked regardless of difficulty selection**:

| Element | Rationale |
|---|---|
| Boss encounter order (strict 15-boss sequence) | Progression narrative is fixed; reordering would break storyline gates. |
| Stevie as final (15th) and hardest boss | Canonical climax of the Veyrmarch storyline. |
| Progression-gate requirements (which boss unlocks which region/terrain) | Gates define the critical path; scaling them would create softlocks. |
| Existing entity/item/terrain IDs | Changing IDs would corrupt existing saves. |
| Save-file schema and field semantics | Backwards compatibility with existing saves is mandatory. |
| Boss unlock flags stored in save data | A save created on one difficulty must not lose or gain boss completions. |

> **Unverified assumption:** the current save schema already stores boss
> completion as individual flags per boss. This must be confirmed during
> verification (see §5, item C-1).

---

## 3. Parameters That May Scale

The following are **candidates** for difficulty scaling. Each must still pass
the verification checklist before implementation.

- **Terrain hazard damage** (e.g. lava tick damage, fall damage multiplier).
- **Mining speed / yield multipliers** (ore per swing, vein density).
- **Mob spawn density and aggression radius** within terrain zones.
- **Resource scarcity** (chest loot tables, drop-rate modifiers).
- **Environmental timers** (e.g. oxygen in submerged caves, heat in volcanic
  terrain).

### 3.1 Scaling Constraints

- Multipliers must be stored as a **single difficulty enum** in the save
  header, not as individual float overrides, to keep saves portable.
- In MP sessions the **host's difficulty enum** is authoritative; clients
  inherit it for the duration of the session.
- Changing difficulty mid-session must **not** retroactively alter already-mined
  terrain chunks or already-spawned entities.

> **Unverified assumption:** terrain chunks are currently immutable once
> generated. Needs confirmation (see §5, item C-2).

---

## 4. Risks

| # | Risk | Mitigation |
|---|---|---|
| R-1 | Difficulty enum added to save header breaks older loaders. | Loader must treat missing field as "Normal" default; verify with a pre-patch save. |
| R-2 | MP de-sync if client applies local difficulty to shared terrain. | Enforce host-authoritative enum; client UI shows host difficulty, read-only. |
| R-3 | Yield multiplier at high difficulty makes a boss-gate resource unobtainable. | Gate resources must have a guaranteed minimum drop ≥ 1 regardless of multiplier. |
| R-4 | Terrain hazard scaling makes a required-path region impassable. | Cap hazard multiplier so that a full-health player can always traverse the critical path. |
| R-5 | Regression in boss ordering if difficulty branch touches encounter tables. | Automated test (see §5, item V-3) must assert exact 15-boss sequence. |

---

## 5. Verification Checklist

Each item must be marked **PASS** or **FAIL** with evidence (screenshot, log
snippet, or test output). A single FAIL blocks merge.

### Current-State Confirmations

| ID | Check | Status |
|---|---|---|
| C-1 | Save schema stores boss completion as individual per-boss flags (not a single counter). | ☐ Unverified |
| C-2 | Terrain chunks are immutable once generated (no post-gen mutation path exists). | ☐ Unverified |
| C-3 | Existing saves load without error on the current build (baseline sanity). | ☐ Unverified |
| C-4 | MP session already has a host-authoritative model for world state. | ☐ Unverified |

### Validation After Implementation

| ID | Check | Pass/Fail Criteria |
|---|---|---|
| V-1 | Load a pre-patch save into a post-patch build. | PASS if no errors, difficulty defaults to Normal, all boss flags intact. |
| V-2 | Change difficulty, save, reload. | PASS if difficulty enum persists and scalable params match the selected level. |
| V-3 | Enumerate boss encounters in order from a fresh save on every difficulty. | PASS if all difficulties produce the identical 15-boss sequence with Stevie at position 15. |
| V-4 | Verify progression gates on lowest and highest difficulty. | PASS if every gate requires exactly the same boss-completion prerequisite on both settings. |
| V-5 | Host sets Hard; client inspects local terrain hazard values. | PASS if client values equal host values; client difficulty selector is read-only. |
| V-6 | Mine a vein, change difficulty mid-session, inspect the same chunk. | PASS if already-mined state is unchanged; only newly generated chunks reflect new difficulty. |
| V-7 | On highest difficulty, confirm every gate resource drops at least once from its source. | PASS if minimum drop ≥ 1 for each gate resource. |
| V-8 | On highest hazard scaling, traverse every critical-path terrain zone at full health. | PASS if player survives traversal without unavoidable death. |
| V-9 | Entity and terrain IDs in a post-patch save match the canonical ID list. | PASS if no IDs have been added, removed, or renumbered relative to the pre-patch baseline. |

---

## 6. Handover Notes for Devin / Main Lane

1. **No code changes** are included in this proposal. Implementation should
   only begin once all C-series checks are confirmed and this document is
   approved.
2. The difficulty enum values and their multiplier tables should be defined in
   a **single configuration file**, not scattered across systems.
3. Any automated tests written for V-3 and V-4 should be added to the CI
   pipeline so that future branches cannot silently reorder bosses or alter
   gates.
4. If C-2 is found to be false (terrain chunks *can* mutate post-generation),
   additional safeguards are needed before difficulty scaling touches terrain
   parameters. Flag this back to aws-lane for a revised proposal.
5. Save migration logic (R-1) should be reviewed by whoever owns the
   serialisation layer before merge.

---

*End of proposal.*
