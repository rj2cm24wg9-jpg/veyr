# Co-Op Stockpile Sharing — Shared Realm Material Stockpiles

> **PROPOSAL** — This document is a design proposal, not an approved specification.
> It requires review and sign-off from Charlie before any implementation begins.

---

## Purpose

This spec defines how 1–4 players in a Veyrmarch co-op realm share a single
material stockpile sourced from Devin's terrain/mining system. Goals:

1. Let any authorised player deposit or withdraw mined materials without
   duplicating items.
2. Preserve the integrity of save data and item identity across sessions.
3. Interact cleanly with per-player backpack overflow rules.
4. Support the master storyline's strict 15-boss progression (Stevie is always
   boss 15 — final and hardest).

---

## Design Rules

### DR-1 — One Stockpile Per Realm

Each co-op realm has exactly **one** shared stockpile. It is created when the
realm is first initialised and persists for the lifetime of that realm save.

### DR-2 — Globally Unique Item IDs

Every item instance receives a **UUID-v4** at creation time.
- Item IDs are **never reused**, even after an item is consumed, destroyed, or
  the save is rolled back.
- Filler / placeholder items are **forbidden**. Empty stockpile slots remain
  null; they are not padded.

### DR-3 — Permission Tiers

| Tier | Label | Deposit | Withdraw | Set Permissions | Delete Items |
|------|------------|---------|----------|-----------------|--------------|
| 0 | Owner | ✔ | ✔ | ✔ | ✔ |
| 1 | Trusted | ✔ | ✔ | ✘ | ✘ |
| 2 | Contributor | ✔ | ✘ | ✘ | ✘ |
| 3 | Viewer | ✘ | ✘ | ✘ | ✘ |

- The realm creator defaults to **Owner (0)**.
- Newly joined players default to **Contributor (2)**.
- Only an Owner may promote or demote other players.

### DR-4 — Anti-Duplication Protocol

1. **Deposit**: the item is atomically removed from the player's backpack and
   written to the stockpile in a single transaction. The item's UUID is
   unchanged; only its `location` field updates.
2. **Withdraw**: the inverse atomic move. If the player's backpack is full the
   transaction is rejected (see DR-5).
3. **Conflict resolution**: if two players attempt to withdraw the same item in
   the same server tick, the first transaction committed wins; the second
   receives a rejection event.
4. **Offline reconciliation**: on session rejoin the client must sync its local
   stockpile snapshot against the authoritative realm state. Any locally cached
   item whose UUID no longer exists in the stockpile is purged from the client
   cache — never re-materialised.

### DR-5 — Backpack Overflow Interaction

| Backpack State | Deposit Allowed | Withdraw Allowed | Overflow Behaviour |
|----------------|-----------------|------------------|--------------------|
| Has free slot | ✔ | ✔ | N/A |
| Full | ✔ (removes from pack) | ✘ — blocked | UI warning shown |
| Over-limit (edge case from quest reward) | ✔ | ✘ — blocked until ≤ limit | Player must deposit or discard first |

- Withdrawals never push a backpack beyond its slot limit.
- Deposits from an over-limit backpack are always permitted to help the player
  return to a legal state.

### DR-6 — Stockpile Capacity

| Realm Player Count | Base Slots | Max Slots (Upgraded) |
|--------------------|-----------|----------------------|
| 1 | 60 | 120 |
| 2 | 80 | 160 |
| 3 | 100 | 200 |
| 4 | 120 | 240 |

Upgrades are unlocked by spending specific mined materials at the realm anvil.
Exact material costs are deferred to the crafting-costs spec.

### DR-7 — Save / ID Preservation

- The stockpile is serialised as part of the **realm save**, not any individual
  player save.
- Each serialised entry stores: `item_uuid`, `item_type`, `quantity` (for
  stackables), `deposited_by` (player UUID), `deposited_at` (UTC timestamp).
- On save load, a UUID uniqueness check runs across the entire realm (stockpile
  + all connected backpacks). Any duplicate UUID triggers a load error and
  prevents play until resolved.

### DR-8 — Boss Progression Gate (Informational)

Certain rare materials are only obtainable from terrain nodes that unlock after
defeating specific bosses. The strict 15-boss order must be respected:

- Boss 1 → Boss 14 follow the master storyline sequence.
- **Boss 15 — Stevie** is always the final and hardest boss.
- No stockpile mechanic may allow a player to bypass boss-gated material
  availability. If a co-op partner deposits a boss-gated material, any player
  who has not yet defeated that boss can **view** but **not withdraw** the item.

---

## Acceptance Criteria

1. A newly created realm contains exactly one empty stockpile with capacity
   matching the player-count table (DR-6).
2. Depositing an item removes it from the backpack and adds it to the stockpile
   in one atomic operation; the item UUID is unchanged.
3. Withdrawing an item is blocked when the player's backpack is at or above its
   slot limit; a clear UI message is displayed.
4. Two simultaneous withdraw attempts on the same item result in exactly one
   success and one rejection — never two copies.
5. Permission tiers are enforced: a Contributor cannot withdraw; a Viewer
   cannot deposit or withdraw.
6. On session rejoin, the client stockpile state matches the authoritative
   realm state with no phantom items.
7. Save files contain no reused UUIDs and no filler/placeholder item entries.
8. Boss-gated materials are visible but non-withdrawable for players who have
   not reached the required boss kill.
9. Stevie (Boss 15) is referenced as the final and hardest boss wherever boss
   ordering appears.

---

## Open Decisions for Charlie

1. **Withdraw cooldown** — Should there be a per-player cooldown between
   withdrawals to discourage rapid loot-swapping during combat?
2. **Audit log visibility** — Should non-Owner players see the full
   deposit/withdraw history, or only their own transactions?
3. **Stockpile upgrade costs** — Exact material types and quantities for
   expanding stockpile capacity need sign-off from the economy design.
4. **Cross-realm transfer** — Should players ever be able to move stockpile
   contents between different realm saves, or is this permanently forbidden?
5. **Partial stack withdrawal** — When withdrawing stackable materials, must
   the player take the full stack or can they split? If splitting is allowed,
   does the split produce a new UUID for the new stack?
6. **Grief protection** — Beyond permission tiers, should there be a
   rate-limit on deposits (e.g., preventing a Trusted player from rapidly
   depositing junk to fill the stockpile)?
