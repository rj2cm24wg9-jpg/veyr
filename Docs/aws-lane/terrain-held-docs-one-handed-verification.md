# One-Handed Play Verification Checklist — Veyrmarch

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> features. Nothing below should be read as confirmation that a one-handed
> control scheme currently exists in the game.**

---

## 1. Purpose

Veyrmarch is a browser-based action RPG featuring terrain traversal, mining,
boss encounters, and co-op for up to four players. Some players will need or
prefer to play with a single hand (left or right). This checklist defines what
to verify so that one-handed play is viable across all core gameplay loops.

---

## 2. Scope

- Single-hand keyboard-only control scheme (left-hand or right-hand cluster).
- Single-hand mouse-only control scheme.
- Hybrid one-hand schemes (e.g., mouse with thumb-buttons).
- Full key/button remapping to support the above.
- Viability in mining, combat, traversal, menus, and co-op interactions.

---

## 3. Verification Checks

### 3.1 Control Scheme & Remapping

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | A remapping or rebinding interface is reachable from the settings menu | Open settings; look for input/key-bind section | Player can reach rebinding UI without needing two hands |
| 2 | Every gameplay-critical action can be rebound to any single key or mouse button | Attempt to rebind move, mine, attack, dodge, interact, inventory, pause | No action is locked to a fixed key that cannot be changed |
| 3 | Modifier keys (Shift, Ctrl, Alt) can be used as primary bindings, not only as modifiers | Rebind "attack" to Left Shift alone | Binding is accepted and fires correctly |
| 4 | Mouse-only scheme is possible: movement, mining, combat, and menus | Bind all actions to left-click, right-click, scroll, and any extra mouse buttons | Player can complete the tutorial area without touching the keyboard |
| 5 | Left-hand keyboard cluster scheme is possible (e.g., QWERT / ASDFG / ZXCVB region) | Rebind all actions into that region | All actions are reachable without moving the hand |
| 6 | Right-hand keyboard cluster scheme is possible (e.g., YUIOP / HJKL / NM region) | Rebind all actions into that region | All actions are reachable without moving the hand |
| 7 | Conflicting bindings are flagged before saving | Bind two actions to the same key | UI warns of conflict; does not silently overwrite |
| 8 | Bindings persist across sessions | Rebind, close browser, reopen | Custom bindings are restored |

### 3.2 Mining Viability

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 9 | Mining can be performed with a single sustained or repeated input | Using one-hand scheme, mine a standard ore node | Node is fully mined without requiring simultaneous second-hand input |
| 10 | Directional mining (if applicable) does not require simultaneous move + mine | Attempt to aim a mining action one-handed | Player can select target and mine without a concurrent key |
| 11 | Mining under time pressure (e.g., collapsing terrain) is feasible one-handed | Trigger a timed mining event | Event is completable within the time limit using one-hand scheme |

### 3.3 Combat & Boss Viability

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 12 | Basic attack combo can be executed one-handed | Fight standard enemies using one-hand scheme | Enemies are defeated without unavoidable damage from input delay |
| 13 | Dodge / evade is accessible without lifting off movement keys | Bind dodge within the same hand cluster as movement | Player can dodge mid-movement fluidly |
| 14 | Boss encounters do not require simultaneous inputs beyond one hand's reach | Attempt each boss with one-hand scheme | Boss is defeatable (may be harder, but not input-blocked) |
| 15 | Ability / item use during combat is reachable | Bind at least two abilities plus an item slot in one cluster | Abilities and items fire correctly mid-combat |

### 3.4 Terrain Traversal

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 16 | All traversal actions (jump, climb, swim, glide if present) work one-handed | Navigate a terrain-heavy area | No traversal segment requires two-hand simultaneous input |
| 17 | Camera control (if separate from movement) is manageable | Pan camera while moving using one-hand scheme | Player can see the play area adequately |

### 3.5 Menus, Inventory & Co-op

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 18 | All menus and inventory screens are navigable one-handed | Open inventory, craft, trade, map | Every menu action is reachable with the active hand |
| 19 | Co-op interactions (invite, trade, revive, emote) work one-handed | In a co-op session, perform each interaction | No co-op action is blocked by input limitations |
| 20 | Text chat (if present) does not steal bindings unexpectedly | Open chat, type, close chat, resume play | Game bindings resume immediately after closing chat |

---

## 4. Edge Cases

- **Browser focus loss:** Verify that holding a key when the browser loses focus
  does not leave the character in a stuck state (e.g., walking forever).
- **Sticky keys / OS accessibility features:** Confirm the game does not
  conflict with OS-level sticky keys, filter keys, or mouse keys.
- **Touch-screen / on-screen keyboard:** If the game is playable on tablets,
  verify that virtual controls can be operated with one hand.
- **Latency of held inputs:** Ensure that hold-to-mine or hold-to-charge
  actions register correctly when the single hand must briefly release to press
  another key.
- **Rebinding edge: Escape key:** Verify that if Escape is rebound, there is
  still a way to open the pause/settings menu.
- **Co-op revive under pressure:** In a boss fight, verify a one-handed player
  can revive a teammate without being unable to dodge.

---

## 5. Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Integrate checks into the QA pass
   once a one-handed control scheme is scoped or prototyped.
2. Prioritize checks 1–8 (remapping) first — remapping is the foundation that
   makes all other checks possible.
3. Mining and boss combat checks (9–15) should be run against the latest
   encounter tuning to ensure timing windows are not impossible one-handed.
4. File any input-blocked scenarios as accessibility bugs, not feature requests.
5. If a dedicated one-handed preset is added to settings, add a check that the
   preset is discoverable and clearly labeled.
6. Re-run this checklist after any control scheme or encounter timing changes.

---

*Document status: PROPOSAL — awaiting implementation scope and QA scheduling.*
