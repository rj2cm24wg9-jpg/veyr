# Terrain / Storyline Support – Save Slot Verification

**Status:** PROPOSAL – not yet reviewed or approved
**Lane:** aws-lane
**Date:** 2026-12-21

---

## 1 Purpose

This document defines **pass/fail verification criteria** for the save-slot
system as it relates to terrain, mining, and storyline support in the
dark-medieval action RPG. It contains **no game-code changes**; it exists
solely as a constraints-and-checklist reference for the main implementation
lane.

---

## 2 Scope

| In scope | Out of scope |
|---|---|
| Save-slot serialisation of terrain state | Terrain generation algorithms |
| Mining-progress persistence | Combat or damage formulas |
| Storyline-flag round-trip integrity | UI layout or rendering |
| Boss-order invariant enforcement | Network / multiplayer sync |
| Backward-compatible save loading | New item or loot-table design |

---

## 3 Hard Constraints

### 3.1 Boss Order Invariant

The game defines exactly **15 bosses** in a strict linear order.
**Stevie is boss 15 – the final and hardest boss.**

| # | Constraint |
|---|---|
| C-1 | The save file MUST store the defeated-boss set as an ordered list of IDs. |
| C-2 | On load, the engine MUST reject any save where a later boss is marked defeated while an earlier boss is not. |
| C-3 | Boss IDs 1-15 MUST remain stable across versions; no ID may be reassigned or reordered. |
| C-4 | Stevie (ID 15) MUST be gated behind bosses 1-14 all being defeated. |

### 3.2 Save Compatibility

| # | Constraint |
|---|---|
| C-5 | Existing save files from prior versions MUST load without data loss. |
| C-6 | New terrain/mining fields MUST default to safe zero-values when absent in legacy saves. |
| C-7 | Save-slot IDs already written to disk MUST NOT be reinterpreted or recycled. |

### 3.3 Content Integrity

| # | Constraint |
|---|---|
| C-8 | No filler items may be introduced to pad save data; every persisted field must map to a gameplay-relevant value. |
| C-9 | Terrain chunk states MUST be stored per-slot, not globally. |
| C-10 | Mining-resource tallies MUST be non-negative integers after every load cycle. |

---

## 4 Verification Checklist

Each item is **PASS** or **FAIL**. All must pass for the save-slot
implementation to be accepted.

### 4.1 Round-Trip Integrity

- [ ] **V-1** Save a new game, quit, reload – all terrain chunks match the
      state at time of save.
- [ ] **V-2** Mine a resource node, save, reload – mined-out state persists
      and resource count is unchanged.
- [ ] **V-3** Advance storyline past at least 3 flag transitions, save,
      reload – every flag matches.

### 4.2 Boss-Order Enforcement

- [ ] **V-4** Defeat bosses 1-5 in order, save, reload – defeated set is
      exactly {1,2,3,4,5}.
- [ ] **V-5** Manually corrupt a save to mark boss 8 defeated while boss 7
      is alive – loader MUST reject or repair with logged warning.
- [ ] **V-6** Defeat all 14 pre-Stevie bosses, confirm Stevie encounter
      unlocks, save, reload – unlock state persists.
- [ ] **V-7** Defeat Stevie, save, reload – boss 15 defeated flag is set and
      end-game storyline flags are intact.

### 4.3 Backward Compatibility

- [ ] **V-8** Load a legacy save (pre-terrain) – game starts with default
      terrain; no crash, no data loss on original fields.
- [ ] **V-9** Load a legacy save, play, re-save – new fields are written;
      file can be loaded again cleanly.
- [ ] **V-10** Verify save-slot IDs on disk are unchanged after a
      version-migration load/save cycle.

### 4.4 Multi-Slot Isolation

- [ ] **V-11** Create saves in slots A, B, C with different terrain and
      storyline states – loading each slot restores only its own data.
- [ ] **V-12** Delete slot B – slots A and C remain intact and loadable.

### 4.5 Edge Cases

- [ ] **V-13** Fill every inventory and terrain field to max values, save,
      reload – no overflow or truncation.
- [ ] **V-14** Save with zero mining progress, reload – tallies are 0, not
      null or negative.
- [ ] **V-15** Interrupt (kill process) during save-write, then relaunch –
      previous valid save is recoverable or the partial write is
      detected and rejected.

---

## 5 Pass / Fail Criteria for Main Implementation Lane

| Result | Condition |
|---|---|
| **PASS** | All items V-1 through V-15 pass, and all constraints C-1 through C-10 are satisfied by inspection of the implementation. |
| **FAIL** | Any single V-item fails, or any C-constraint is violated. |

A **FAIL** result blocks merge of the save-slot implementation into the main
branch until the failing items are resolved and re-verified.

---

## 6 Notes

- This document will be updated in-lane as constraints evolve.
- Automated regression tests covering V-1 through V-15 are strongly
  recommended but are tracked in the implementation lane, not here.
- No external URLs are referenced; all context is self-contained.
