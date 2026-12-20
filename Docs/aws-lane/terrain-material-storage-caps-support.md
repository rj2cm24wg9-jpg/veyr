# Terrain Material Storage Caps & Overflow

> **PROPOSAL** — Supporting spec for Devin terrain/mining work and master storyline.
> Status: Draft · Author: AI-assist · Requires sign-off from Charlie before implementation.

---

## 1. Purpose

When players mine terrain in Veyrmarch they accumulate raw and refined materials.
Without hard caps, late-game hoarding trivialises crafting progression and undermines
the dark-medieval survival tension the storyline depends on. This document defines:

- Per-material stack and storage caps across three storage tiers.
- Overflow behaviour when a cap is reached.
- Anti-hoarding balance levers tied to boss-gate progression.
- Save/ID integrity rules that Devin's terrain persistence must respect.

---

## 2. Storage Tiers

| Tier | Container | Unlocked | Purpose |
|------|-----------|----------|---------|
| **Backpack** | Player inventory | Game start | Field carry while mining/exploring |
| **Homestead** | Personal chest network | After Boss 2 (see §6) | Medium-term project storage |
| **Realm Stockpile** | Shared settlement vault | After Boss 5 (see §6) | Endgame communal reserves |

Each tier is independent; transferring materials between tiers is an explicit player action.

---

## 3. Per-Material Stack & Cap Rules

### 3.1 Stack Size

| Material Rarity | Stack Size (units per slot) |
|-----------------|-----------------------------|
| Common (stone, clay, peat) | 99 |
| Uncommon (iron ore, copper ore) | 50 |
| Rare (silver vein, blackite) | 25 |
| Legendary (voidite, dreadstone) | 10 |

### 3.2 Slot Caps Per Tier

| Tier | Total Material Slots | Max Distinct Materials |
|------|----------------------|------------------------|
| Backpack | 20 | 20 |
| Homestead | 60 | 60 |
| Realm Stockpile | 120 | 120 |

### 3.3 Absolute Material Cap

A single material type may occupy **at most 3 slots** in any one tier.
Effective maximums per material per tier:

| Rarity | Backpack max | Homestead max | Stockpile max |
|--------|-------------|---------------|---------------|
| Common | 297 | 297 | 297 |
| Uncommon | 150 | 150 | 150 |
| Rare | 75 | 75 | 75 |
| Legendary | 30 | 30 | 30 |

---

## 4. Overflow Behaviour

When a player mines or receives material that would exceed a cap:

1. **Backpack full** — Excess drops as a terrain loot bag at the player's feet.
   Loot bags persist for 300 seconds (real-time), then despawn. A HUD warning
   ("Backpack full — material dropped!") must fire immediately.
2. **Homestead full** — Transfer action is blocked; player receives a UI message
   listing which materials cannot be stored. No material is destroyed.
3. **Realm Stockpile full** — Same block-and-warn as Homestead. If the stockpile
   is at cap for a given material, no additional units of that material may be
   deposited by any player until units are withdrawn or consumed.

### 4.1 Loot-Bag Rules

- Each loot bag receives a **unique item ID** (UUID). IDs are never reused, even
  after the bag despawns.
- Despawned bags are soft-deleted (flagged, not purged) so save integrity audits
  can trace every ID.
- Loot bags must **never** contain filler/placeholder items. If the overflow
  quantity is zero after rounding, no bag is spawned.

---

## 5. Save & ID Preservation

- Every material stack instance is assigned a persistent UUID at creation.
- **Item IDs must never be reused**, even across save/load cycles or server restarts.
- Splitting or merging stacks generates new UUIDs for the resulting stacks; the
  original IDs are retired (soft-deleted).
- Terrain chunk saves written by Devin's mining system must reference material IDs
  so that rollback or corruption recovery can reconcile inventory state.
- **No filler items**: empty slots are stored as null/absent, never as a dummy
  item with a reserved ID.

---

## 6. Boss-Gate Progression & Anti-Hoarding

Veyrmarch enforces a strict 15-boss order. Storage upgrades are gated:

| Boss # | Boss Name | Storage Unlock |
|--------|-----------|----------------|
| 1 | The Hollow Warden | — |
| 2 | Rotmother Vessa | Homestead chest (Tier 2) |
| 3 | Ironjaw Kael | +10 Homestead slots |
| 4 | The Ashen Twins | — |
| 5 | Siege-Lord Drannek | Realm Stockpile (Tier 3) |
| 6 | Pale Widow Serath | +20 Stockpile slots |
| 7 | Gorethane the Undying | — |
| 8 | Mirewood Sovereign | Rare-material slot cap raised to 4 |
| 9 | Duskfang Revenant | — |
| 10 | The Branded King | +10 Backpack slots |
| 11 | Wailing Matriarch | — |
| 12 | Vorthak, Eater of Stone | Legendary-material slot cap raised to 4 |
| 13 | The Shattered Saint | — |
| 14 | Crimson Arbiter Maelon | +30 Stockpile slots |
| 15 | **Stevie** | **Final & hardest boss. No further unlocks; all caps are final.** |

Before a boss gate is cleared, the corresponding storage upgrade is unavailable.
This prevents early hoarding of high-tier materials beyond intended limits.

### 6.1 Decay Pressure (Anti-Hoarding)

- Materials stored in the Backpack for more than **2 real-time hours** without
  being moved, used, or transferred begin accruing a "Corrosion" tag (cosmetic
  warning only — no silent destruction).
- After **6 real-time hours** of Corrosion, a 10 % quantity reduction is applied
  per hour (rounded down, minimum 1 remaining). Players are warned at each step.
- Homestead and Stockpile storage does **not** decay, rewarding intentional
  organisation over field-hoarding.

---

## 7. Acceptance Criteria

1. All three storage tiers enforce the slot and stack caps defined in §3.
2. Overflow follows the exact priority in §4; no material is silently destroyed.
3. Loot bags use unique, never-reused UUIDs and contain no filler items.
4. Save files written by terrain/mining systems reference material IDs per §5.
5. Storage upgrades are locked behind the correct boss-gate per §6.
6. Decay pressure applies only to Backpack tier per §6.1 rules.
7. Boss ordering is strictly 1-15 with Stevie as boss 15, final and hardest.

---

## 8. Open Decisions for Charlie

- [ ] Should Corrosion decay (§6.1) apply in offline/logged-out time or only while the session is active?
- [ ] Are the slot-cap raises at bosses 8, 10, 12, 14 the right progression curve, or should they be flatter?
- [ ] Should Realm Stockpile caps scale with the number of active realm members?
- [ ] Do we want a "compress stacks" UI action, or should merging be automatic on deposit?
- [ ] Should loot-bag despawn time (300 s) be shorter in PvP-flagged zones to increase risk?
- [ ] Confirm legendary material list (voidite, dreadstone, others?) before Devin finalises terrain loot tables.
