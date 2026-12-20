# Held-Docs Input-Mapping Verification — Excavation / Mining

**Lane:** AWS-support (terrain-held-docs)
**Primary lane:** Terrain engine
**Source of truth:** `web/src/game/data/mining.ts`
**Status:** Verification pass (retry)

---

## 1 Scope

This document audits every player-facing excavation interaction implied by the
read-only mining data for consistent desktop and mobile input assumptions.
It flags conflicts, missing cancel/confirm behaviour, and proposes canonical
mappings for the primary lane to accept or amend.

Interactions covered:

| Action | Data symbols consulted |
|---|---|
| Strike a **seam** | `SEAMS`, `ORES[ore].hits`, `seamDamage()`, `SEAM_REACH` |
| Break a **vein wall** | `VEINS`, `veinRefusal()`, `broken()` |
| Collect **seam drops** | `seamDrops()`, `ORES[ore].yield` |
| Collect **vein loot** | `Vein.loot` |

---

## 2 Observations from the data

1. **Seam striking is multi-hit.** `ORES[ore].hits` ranges from 3 (`stone`)
   to 7 (`graveiron`, `ruby`, `sapphire`). The player must deliver that many
   qualifying strikes; `seamDamage()` returns 0 when `pickTier < ORES[ore].tier`,
   meaning the input must be repeatable and interruptible.

2. **Reach gating.** `SEAM_REACH` (3 m) implies the input system must
   validate proximity before accepting a strike.

3. **Vein walls are one-shot gates.** `veinRefusal()` returns `null` on
   success or a refusal string. `broken()` checks a persisted id list.
   There is no hit-count; the wall either breaks or it does not.

4. **Refusal has two messages** (no pick vs. weak pick) — both need to be
   surfaceable after the input fires.

5. **Respawn timer.** `SEAM_RESPAWN_SECONDS` (150 s) means a depleted seam
   must reject further input until reset; the mapping must handle this
   gracefully (feedback, not silent swallow).

6. **Face orientation.** Some seams carry `face: true`. If this flips the
   player model, the input must not re-trigger while the turn animation
   plays.

---

## 3 Conflicts & gaps found

| # | Issue | Severity |
|---|---|---|
| C1 | No cancel path is defined for a multi-hit seam strike sequence. A player who begins striking `graveiron` (7 hits) has no documented way to abort mid-sequence on either platform. | **High** |
| C2 | Vein-wall break has no confirm prompt. `Vein.loot` is one-time (`broken()` is permanent); accidental activation on mobile (tap) is easy. | **High** |
| C3 | Desktop vs. mobile parity for "strike" is unspecified. Desktop presumably uses a click/key; mobile presumably uses a tap — but hold-duration, repeat-rate, and long-press semantics are not mapped. | **Medium** |
| C4 | Refusal feedback (`veinRefusal()` strings) assumes a text channel but no input-side acknowledgement (dismiss / OK) is defined. | **Medium** |
| C5 | Depleted-seam feedback (respawn timer active) has no input mapping for "show remaining time" or "dismiss cooldown notice". | **Low** |
| C6 | `face: true` seams may accept a second strike input during the turn animation, causing a double-hit. No debounce contract exists. | **Medium** |

---

## 4 PROPOSAL — Canonical input mappings

> All items below are **PROPOSAL** for primary-lane review.

### 4.1 Seam strike

| Platform | Trigger | Repeat | Cancel |
|---|---|---|---|
| Desktop | **Left-click** on seam (within `SEAM_REACH`) | Hold click = auto-repeat at 0.4 s interval | **Release click** or **Esc** interrupts; partial `SeamState.left` preserved |
| Mobile | **Tap** on seam (within `SEAM_REACH`) | **Tap-and-hold** = auto-repeat at 0.4 s | **Lift finger** or **tap elsewhere** interrupts |

**PROPOSAL — Debounce:** Ignore strike inputs for 150 ms after each registered
hit to prevent double-counting, especially on `face: true` seams (C6).

### 4.2 Vein wall break

| Platform | Trigger | Confirm | Cancel |
|---|---|---|---|
| Desktop | **Left-click** on wall → confirmation dialog | **Enter** or **click Confirm** | **Esc** or **click Cancel** |
| Mobile | **Tap** on wall → confirmation dialog | **Tap Confirm** | **Tap Cancel** or **back gesture** |

**PROPOSAL — Confirm dialog** must display `Vein.text` preview and
`Vein.needs` before committing, since `broken()` is irreversible (C2).

### 4.3 Refusal / cooldown feedback

| Situation | Display | Dismiss |
|---|---|---|
| `veinRefusal()` non-null | Toast with refusal string | Auto-dismiss 3 s **or** tap/click/Esc (C4) |
| Seam depleted (`SeamState.resetAt` in future) | Toast: "Seam recovers in Xs" | Same dismiss rule (C5) |
| `seamDamage()` returns 0 (pick too weak) | Toast: "Your pick cannot break this ore" | Same dismiss rule |

### 4.4 Drop / loot collection

| Platform | Trigger | Notes |
|---|---|---|
| Desktop | Auto-collect on final hit; no extra input | Drops per `seamDrops()` / `Vein.loot` |
| Mobile | Same auto-collect | Avoids extra tap on small screens |

---

## 5 Acceptance checks

The primary lane should verify:

- [ ] **AC-1:** Multi-hit seam sequence can be cancelled on both platforms
      without losing already-dealt hits (`SeamState.left` persists). Covers C1.
- [ ] **AC-2:** Vein wall break requires explicit confirm on both platforms;
      no single-tap/click path bypasses the dialog. Covers C2.
- [ ] **AC-3:** Desktop and mobile trigger/repeat/cancel columns in §4.1
      are implemented symmetrically. Covers C3.
- [ ] **AC-4:** Every `veinRefusal()` string and depleted-seam notice is
      dismissible via documented input on both platforms. Covers C4, C5.
- [ ] **AC-5:** Strike debounce (150 ms) prevents double-hit on `face: true`
      seams. Covers C6.
- [ ] **AC-6:** `SEAM_REACH` proximity check fires *before* the strike
      animation begins, not after.
- [ ] **AC-7:** Auto-collect of `seamDrops()` and `Vein.loot` requires no
      additional input on either platform.

---

*Document generated for transfer to the primary (terrain-engine) lane.
All proposals are non-binding until accepted there.*
