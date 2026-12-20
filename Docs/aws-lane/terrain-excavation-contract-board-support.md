# Excavation Contract Board

> **PROPOSAL** — design spec only, no implementation.
> Author context: supports Devin terrain/mining work and the master Veyrmarch storyline.

---

## 1  Purpose

The Excavation Contract Board is an in-world notice board found in hub settlements.
It offers **repeatable digging and mining contracts** that:

- give players structured reasons to engage with the terrain-excavation system,
- gate material rewards behind storyline chapter progression,
- support co-op contribution tracking without enabling boss-gate skipping,
- respect anti-farming caps so the economy stays intact across chapters.

---

## 2  Design Rules

### 2.1  Storyline Chapter Gating

| Chapter Range | Board Tier | Example Contract Theme |
|---|---|---|
| Ch 1 – 3 (Bosses 1-3) | Tier 1 — Shallow Digs | Surface soil, soft clay |
| Ch 4 – 6 (Bosses 4-6) | Tier 2 — Foundation Work | Packed earth, sandstone |
| Ch 7 – 9 (Bosses 7-9) | Tier 3 — Deep Excavation |Ite veins,ite-ite, granite |
| Ch 10 – 12 (Bosses 10-12) | Tier 4 — Abyssal Mining | Volcanic rock, cursed ore |
| Ch 13 – 15 (Bosses 13-15) | Tier 5 — Forbidden Depths | Void-stone, marrow-crystal |

- A tier **unlocks only after the first boss of that chapter range is defeated**.
- Boss order is strictly sequential: Boss 1 → Boss 2 → … → Boss 15 (Stevie).
- **Stevie (Boss 15) is always the final and hardest boss.** No contract, reward, or board tier may allow a player to bypass any boss in the 1-15 sequence.

### 2.2  Contract Structure

Each contract record contains:

| Field | Type | Notes |
|---|---|---|
| `contract_id` | uint32 | Globally unique, never reused even after expiry |
| `tier` | 1-5 | Matches chapter gate above |
| `objective_type` | enum | `VOLUME`, `MATERIAL`, `DEPTH`, `DISCOVERY` |
| `target_amount` | uint32 | e.g., 200 cubic units of granite |
| `reward_table_ref` | uint32 | Points to a reward entry (see §3) |
| `repeatable` | bool | Always `true` for board contracts |
| `cooldown_hours` | uint8 | Minimum real-time hours before re-accept |
| `weekly_cap` | uint8 | Max completions per 7-day rolling window |

### 2.3  Anti-Farming Caps

| Tier | Cooldown (hours) | Weekly Cap | Reward Scaling After Cap |
|---|---|---|---|
| 1 | 1 | 14 | 0 % (no reward) |
| 2 | 2 | 10 | 0 % |
| 3 | 4 | 7 | 0 % |
| 4 | 6 | 5 | 0 % |
| 5 | 8 | 3 | 0 % |

- Caps are **per-player**, tracked in the save file.
- Completing a contract beyond the weekly cap grants **zero** material/currency rewards but still counts for co-op contribution (see §4).

### 2.4  Save / ID Preservation

- Every `contract_id` is assigned from a monotonic counter stored in the world save header.
- **IDs are never reused**, even if a contract is abandoned or the board refreshes.
- Reward items use the project-wide unique-item-ID policy: no filler items, no placeholder IDs.
- On save-load, the board reconstructs its active list from persisted contract records; it does not regenerate IDs.

---

## 3  Rewards

| Tier | Currency (per completion) | Bonus Material Drops | Rare Drop Chance |
|---|---|---|---|
| 1 | 50 coin | 2 × tier-appropriate ore | 2 % |
| 2 | 120 coin | 3 × ore | 4 % |
| 3 | 250 coin | 4 × ore + 1 × gem shard | 6 % |
| 4 | 500 coin | 5 × ore + 2 × gem shard | 8 % |
| 5 | 1 000 coin | 6 × ore + 3 × gem shard | 12 % |

- Rare drops pull from a chapter-specific loot table; exact items TBD by Charlie.
- No reward may grant gear that trivialises an upcoming boss encounter.

---

## 4  Co-op Contribution Tracking

- In multiplayer sessions, excavation volume is attributed per-player via a `contribution_map` on the contract instance: `Map<player_id, uint32>`.
- Rewards are distributed **proportionally** to contribution, with a minimum 10 % share for any participant who contributed at all.
- The contract is marked complete for **all** party members once the group target is met, but each player's weekly cap decrements independently.
- A player who has hit their weekly cap still contributes volume for others but receives no personal reward (per §2.3).

---

## 5  Boss-Gate Integrity

- The board **reads** the host player's boss-kill flags; it never **writes** them.
- No contract completion may set a boss-kill flag or advance the boss sequence.
- If a client player joins a host whose chapter progression is higher, the client sees the host's available tiers but rewards are clamped to the **client's own** chapter progression.
- Tier 5 contracts referencing post-Boss-14 content remain locked until Boss 14 is defeated and Boss 15 (Stevie) is the active encounter.

---

## 6  Acceptance Criteria

1. Board displays only contracts for tiers the player has unlocked via boss kills.
2. Contracts are repeatable within the cooldown and weekly-cap limits.
3. `contract_id` values are unique, monotonic, and never recycled across save/load.
4. No item ID is reused or generated as filler.
5. Co-op contribution is tracked per-player and rewards scale proportionally.
6. No contract path allows skipping any boss in the 1-15 order.
7. Stevie (Boss 15) remains the final and hardest boss; no contract reward undermines that fight.
8. Caps reset on a 7-day rolling window, persisted in the save file.
9. Board state survives save, quit, and reload without data loss or ID collision.

---

## 7  Open Decisions for Charlie

- [ ] Exact rare-drop item list per tier.
- [ ] Whether Tier 5 contracts should remain available after Stevie is defeated, and if so, with what adjusted rewards.
- [ ] Visual/audio treatment of the board UI (parchment style, pin-board, etc.).
- [ ] Whether contract objectives can reference biome-specific terrain (e.g., swamp peat, frozen tundra) or stay material-generic.
- [ ] NPC quest-giver vs. purely passive board interaction.
- [ ] Whether the 10 % minimum co-op share is the right floor or needs tuning.
- [ ] Seasonal or event-limited contract slots on the board.
