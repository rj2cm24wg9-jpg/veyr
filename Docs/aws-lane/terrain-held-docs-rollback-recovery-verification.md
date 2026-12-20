# Terrain Held-Docs: Rollback & Recovery Verification

**Lane:** AWS / Supporting  
**Status:** Verification (retry)  
**Audience:** Primary terrain-engine lane (transfer-ready)  
**Source of truth:** `web/src/game/data/mining.test.ts` (read-only reference)

---

## 1  Scope

This document audits the terrain-adjacent data layer — ore walls (`VEINS`),
ore seams (`SEAMS`), loot tables, and crafting integration — for defined
rollback behaviour, interrupted-session recovery, and duplicate-item
prevention. Every finding is grounded in symbols and assertions already
present in the test suite; no coordinates, ids, or APIs are invented.

---

## 2  Terrain-Edit Rollback

### 2.1  Vein (wall) breakage state

The test file exposes a `broken(list, id)` helper
(`mining.test.ts` line ~37-38).  
- `broken(undefined, v.id)` returns `false` — an absent save key means
  nothing is broken, which is the implicit rollback baseline.
- `broken([v.id], v.id)` returns `true` — only an explicit entry marks
  a wall as broken.

**Verified:** A save that lacks the broken-walls array silently treats
every vein as intact. Old saves are therefore rollback-safe by default.

### 2.2  Seam damage model

`seamDamage(ore, tier)` (`mining.test.ts` lines ~47-51) returns `0`
when the pick tier is below the ore's required tier, `1` at-tier, and
`2` above-tier. Damage is pure and stateless per call — no cumulative
server state is assumed.

**Gap flagged:**  
> ⚠ **GAP-R1** — There is no visible test for partial-damage persistence
> across sessions. If a seam has been hit twice out of `d.hits` (≥ 3)
> and the session is interrupted, the tests do not assert whether that
> progress is recovered or reset.

### 2.3  PROPOSAL — Partial-seam rollback contract

> **PROPOSAL P-1:** The primary lane should add a test that saves
> partial seam damage (e.g. 2 of `ORES[ore].hits`), simulates a
> reload, and asserts the damage count is restored. If the design
> intent is to reset on reload, an explicit test asserting `0` after
> reload would document that contract equally well.

---

## 3  Interrupted-Session Recovery

### 3.1  Loot atomicity

`seamDrops(ore, tier)` (`mining.test.ts` lines ~52-54) returns a
deterministic array: ore item + `mat_stone` (or ore-only for stone).
The crafting round-trip test (lines ~62-66) feeds those drops straight
into `tryCraft`, confirming the loot list is self-consistent.

**Gap flagged:**  
> ⚠ **GAP-S1** — No test covers the case where `seamDrops` succeeds
> but the inventory write is interrupted before persistence. If the
> engine grants items client-side before the save completes, a crash
> could lose them; if it saves first, a crash could grant without
> display.

### 3.2  PROPOSAL — Write-order assertion

> **PROPOSAL P-2:** Add an integration-level test (or document the
> contract) that loot from `seamDrops` is only added to the player
> bag **after** the persistence layer acknowledges the write. This
> prevents ghost items on crash recovery.

### 3.3  Mine depth progression after reload

`mineTierAt(z, pickTier)` is tested at several depths
(`mining.test.ts` lines ~97-103). The function is pure (zone + pick
tier in, required tier out), so recovery after reload is safe as long
as the player's position `z` is persisted.

**Verified:** Depth gating is stateless and survives any reload.

---

## 4  Duplicate-Item Prevention

### 4.1  Unique vein ids

The test (`mining.test.ts` line ~12) asserts
`new Set(VEINS.map(v => v.id)).size === VEINS.length`.
Duplicate vein definitions are therefore caught at test time.

### 4.2  Unique seam ids

Similarly (`mining.test.ts` line ~57):
`new Set(SEAMS.map(({id}) => id)).size === SEAMS.length`.

**Verified:** Static data cannot contain duplicate entries.

### 4.3  Runtime double-break

`broken([v.id], v.id)` is boolean; breaking an already-broken wall
would re-insert the same id.

**Gap flagged:**  
> ⚠ **GAP-D1** — No test asserts that breaking a vein a second time
> is either rejected or idempotent (the broken-list does not grow).
> A duplicated id in the save array would not fail the `broken()`
> check but could inflate loot if the break handler re-grants `v.loot`.

### 4.4  PROPOSAL — Idempotent break guard

> **PROPOSAL P-3:** Add a test that calls the break path twice for the
> same `v.id` and asserts the persisted array still contains exactly
> one entry, and that `v.loot` is granted only once.

---

## 5  Acceptance Checks (for primary lane)

| # | Check | Status |
|---|-------|--------|
| A1 | Old saves treat all veins as unbroken | ✅ Verified |
| A2 | Seam damage is stateless per call | ✅ Verified |
| A3 | Depth gating is pure / survives reload | ✅ Verified |
| A4 | Vein ids are unique at data level | ✅ Verified |
| A5 | Seam ids are unique at data level | ✅ Verified |
| A6 | Partial-seam damage persists or resets (GAP-R1) | ❌ Needs contract |
| A7 | Loot write-order on interrupt (GAP-S1) | ❌ Needs contract |
| A8 | Double-break idempotency (GAP-D1) | ❌ Needs test |

---

## 6  Summary of Proposals

| Tag | Description | Addresses |
|-----|-------------|-----------|
| **PROPOSAL P-1** | Test partial-seam damage across save/reload | GAP-R1 |
| **PROPOSAL P-2** | Document or test loot write-order atomicity | GAP-S1 |
| **PROPOSAL P-3** | Test idempotent vein break (no duplicate loot) | GAP-D1 |

All proposals are deferred to the primary terrain-engine lane for
implementation. This document is transfer-ready; no game code has been
modified.
