# Held-Docs Error-Message Verification (Retry)

**Lane:** AWS / Terrain-support
**Primary lane:** Terrain engine (owns all game code changes)
**Source reviewed:** `web/src/game/data/mining.ts` (read-only reference)
**Scope:** Audit player-facing failure messages in terrain/mining support,
flag silent failures, and propose exact message rules.

---

## 1 Existing Defined Messages

### 1.1 Blocked Excavation — `veinRefusal()`

`veinRefusal()` (`web/src/game/data/mining.ts`) returns a non-null string
when the player's pick tier is too low to break a `Vein` wall.

Two branches exist today:

| Condition | Message |
|---|---|
| `pickTier <= 0` (no pick equipped) | `"The rock is packed tight with ore. It wants ${v.needs}, and you carry no pick at all."` |
| `0 < pickTier < v.tier` (pick too weak) | `"Your pick skates off it. This wall wants ${v.needs} or better."` |

Each `Vein` entry in `VEINS` carries a human-readable `needs` string
(e.g. `"a Stone Pick"`, `"the Fangbreaker Pickaxe"`), so the message is
always specific.

### 1.2 Seam Damage — `seamDamage()`

`seamDamage()` returns `0` when `pickTier < ORES[ore].tier`.
`seamDrops()` returns an empty array `[]` when damage is zero.

**No player-facing message is emitted in this path.**

### 1.3 Seam Respawn — `SEAM_RESPAWN_SECONDS` / `SeamState`

`SeamState.left` tracks remaining hits; `resetAt` marks the respawn
timestamp. No message is defined for attempting to mine a depleted seam.

**No player-facing message is emitted in this path.**

---

## 2 Silent-Failure Audit

| Scenario | Symbol / Constant | Message today | Risk |
|---|---|---|---|
| Pick tier too low for a **seam** | `seamDamage()` returns `0` | **SILENT** | Player swings repeatedly with no feedback |
| Seam already depleted (respawning) | `SeamState.left === 0` | **SILENT** | Player sees no reason the seam is inert |
| Backpack full when loot generated | `seamDrops()` / `Vein.loot` | **SILENT** | Drops may vanish without explanation |
| Protected anchor (terrain-held block) | — | **SILENT** | No symbol exists; needs definition |

All four cases lack a defined player-facing string in the reviewed source.

---

## 3 PROPOSAL — Exact Message Rules

> All items below are **PROPOSAL** for the primary lane to implement.

### 3.1 Weak Pick on Seam

When `seamDamage(ore, pickTier) === 0`, display:

```
"Your pick cannot scratch this ${ore} seam. You need ${pickFor(ORES[ore].tier)} or better."
```

Uses the existing `pickFor()` helper (`web/src/game/data/mining.ts`) to
name the lowest qualifying pick. If `pickFor()` returns `null`, fall back
to `"a stronger pick"`.

### 3.2 Depleted Seam

When `SeamState.left === 0` and `Date.now()/1000 < SeamState.resetAt`,
display:

```
"This seam is spent. It will replenish before long."
```

Reference: `SEAM_RESPAWN_SECONDS` (150 s). Do NOT expose the exact
countdown to the player.

### 3.3 Full Backpack

When the inventory cannot accept one or more items from `seamDrops()` or
`Vein.loot`, display **before** discarding anything:

```
"Your backpack is full. Make room before you swing again."
```

Mining action must be blocked, not silently dropped.

### 3.4 Protected Anchor

When the player attempts to excavate a terrain block flagged as a
protected anchor (e.g. mine-wall structural block), display:

```
"This rock is load-bearing. It cannot be broken."
```

No symbol for protected anchors exists in the current source; the primary
lane will need to define one.

---

## 4 Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| A1 | Weak-pick seam message fires | `seamDamage() === 0` ⇒ message shown; no silent swing |
| A2 | Message names correct pick | Output of `pickFor(ORES[ore].tier)` appears in string |
| A3 | Depleted-seam message fires | `SeamState.left === 0` ⇒ message shown; no hit registered |
| A4 | Full-backpack blocks mining | Inventory full ⇒ message shown; no items lost; no hits dealt |
| A5 | Vein refusal unchanged | `veinRefusal()` still returns existing strings for both branches |
| A6 | Protected-anchor message fires | Structural block targeted ⇒ message shown; block intact |
| A7 | No silent failures remain | Every zero-effect mining interaction produces a player-visible string |
| A8 | Message tone consistent | All new strings match the second-person, present-tense style of `veinRefusal()` |

---

## 5 Transfer Notes for Primary Lane

- This doc proposes **message text only**; it does not prescribe UI
  placement (toast, chat log, HUD flash). That is the primary lane's call.
- All cited symbols (`seamDamage`, `seamDrops`, `pickFor`, `SeamState`,
  `SEAM_RESPAWN_SECONDS`, `veinRefusal`, `VEINS`, `ORES`) live in
  `web/src/game/data/mining.ts`.
- No coordinates, ids, or APIs have been invented; every reference is
  grounded in the read-only source above.
