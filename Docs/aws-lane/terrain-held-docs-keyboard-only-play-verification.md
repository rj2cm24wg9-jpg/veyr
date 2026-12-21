# Keyboard-Only Play Verification Checklist — Veyrmarch

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> or verified facts. Nothing below should be read as confirmation that a
> feature exists or works. All items are things to verify.**

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG with terrain traversal, mining,
boss encounters, and co-op for up to four players. Some players will use
keyboard only (no mouse / no touch). This checklist ensures the full game
loop — from main menu through endgame — is completable without a pointing
device.

---

## 2 · Scope

- Single-player and co-op (up to 4) sessions.
- All core loops: navigation, mining, combat (including bosses), inventory
  management, menu access, and session end.
- Browser focus/tab behaviour that could trap or lose keyboard input.

---

## 3 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 3.1 | **Main menu navigation** | Tab / arrow-key through every menu item; press Enter / Space to activate. | Every menu option is reachable and activatable without mouse. |
| 3.2 | **Game start / lobby creation** | Create or join a co-op lobby using only keyboard. | Lobby is created/joined; player lands in-game. |
| 3.3 | **Character movement** | Use expected movement keys (e.g. WASD or arrows) across varied terrain. | Character moves in all directions; no terrain type silently blocks input. |
| 3.4 | **Camera or view control** | Verify any camera/view adjustment is possible via keyboard. | View can be rotated/zoomed (if applicable) without mouse. |
| 3.5 | **Mining initiation** | Approach a mineable node and activate mining with a key press. | Mining action starts; progress feedback is visible. |
| 3.6 | **Mining completion & loot** | Complete a full mining cycle; collect drops. | Resources are added to inventory; no mouse-only pickup step. |
| 3.7 | **Combat — basic attacks** | Engage a standard enemy using attack key(s). | Attacks fire in the aimed/faced direction; damage is dealt. |
| 3.8 | **Combat — abilities / skills** | Activate each available ability via hotkey. | Every ability triggers correctly; cooldown feedback shown. |
| 3.9 | **Combat — target selection** | Switch between multiple nearby enemies. | Target changes visibly; attacks land on the selected target. |
| 3.10 | **Boss encounter** | Enter a boss fight and complete it keyboard-only. | Boss mechanics (dodging, phases, DPS checks) are all executable. |
| 3.11 | **Inventory / equipment** | Open inventory; move, equip, drop, and use items. | All inventory actions work via keyboard; no drag-only operations. |
| 3.12 | **Pause / settings menu** | Open in-game pause or settings overlay. | Menu opens, settings are adjustable, menu closes — all via keyboard. |
| 3.13 | **Map / minimap interaction** | Open any full map view; pan and place markers if supported. | Map is fully usable without mouse. |
| 3.14 | **Chat / communication** | Open chat, type a message, send it during co-op. | Message appears for other players; chat closes cleanly. |
| 3.15 | **Co-op ready / unready** | Toggle ready state in lobby. | State toggles; game starts when all players ready. |
| 3.16 | **Session end / results** | Finish a session; navigate the results screen. | Results are readable; player can return to menu or replay. |
| 3.17 | **Key rebinding** | If a rebind UI exists, remap a key and confirm it works in-game. | New binding is saved and functional. |
| 3.18 | **Focus retention on tab-away** | Alt-Tab away from the browser and return. | Game recaptures keyboard input without requiring a mouse click. |
| 3.19 | **Modal dialogs** | Trigger any confirmation dialog (quit, discard, etc.). | Dialog buttons are focusable and activatable via keyboard. |
| 3.20 | **Accessibility hints** | Check whether on-screen prompts show keyboard glyphs (not just mouse icons). | Prompts reflect keyboard controls when no mouse activity is detected. |

---

## 4 · Edge Cases

| Edge Case | What to Watch For |
|-----------|-------------------|
| **Simultaneous key presses** | Verify no input is silently dropped when multiple movement + action keys are held (n-key rollover concern in browser). |
| **Rapid menu toggling** | Open/close menus quickly; confirm UI does not lock or lose focus. |
| **Browser shortcut collisions** | Keys like F5, Ctrl+W, or Space (scroll) must not conflict with game binds or cause unintended browser actions. |
| **Gamepad fallback** | If a gamepad is connected but unused, verify it does not steal focus from keyboard. |
| **Text input fields** | While typing in chat or naming a session, movement keys must not move the character. |
| **Death / respawn flow** | After dying, confirm the respawn or revive prompt is keyboard-accessible. |
| **Co-op disconnect** | If host disconnects, verify any reconnect or error dialog is keyboard-navigable. |
| **Long play session** | After extended play, confirm no focus drift or key-repeat issues emerge. |

---

## 5 · Transfer Notes for Primary Lane

1. **Treat every failing check as a blocking issue** for keyboard-only
   accessibility before the feature is considered shippable.
2. Checks 3.5–3.6 (mining) and 3.7–3.10 (combat/bosses) are the highest
   priority — these are the core loops most likely to assume mouse aiming.
3. If any mechanic currently requires mouse input, document it explicitly so
   the primary lane can decide whether to add keyboard support or flag it as
   a known limitation.
4. Re-run this checklist after any input-system refactor or new UI screen is
   added.
5. Co-op checks (3.2, 3.14, 3.15, 4-row "Co-op disconnect") should be
   verified with at least two concurrent keyboard-only players.

---

*Checklist version: proposal-draft · Last updated: 2026-12-21*
