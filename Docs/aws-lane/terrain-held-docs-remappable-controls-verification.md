# Remappable Controls — Verification Checklist

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> features. Nothing below should be read as confirmation that a system exists
> in Veyrmarch today. All items are phrased as things to verify once an
> implementation is available.**

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG featuring terrain traversal, mining,
boss encounters, and co-op for up to four players. This checklist covers the
**remappable-controls** feature set:

- Full rebinding of every gameplay action to keyboard and mouse inputs.
- Conflict detection when two actions share the same binding.
- Persistence of custom bindings across save/load cycles.

The goal is to give QA and the primary lane a single reference for sign-off.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Default bindings load on first launch** | Clear all local/save data, open the controls screen | Every gameplay action should display a default binding with no blanks |
| 2 | **Every action is listed** | Compare the controls screen against the full action list (movement, mining, dodge, interact, inventory, co-op ping, menu, etc.) | No action is missing from the UI |
| 3 | **Single-key rebind** | Select an action, press a new key | The UI updates immediately to show the new key |
| 4 | **Mouse-button rebind** | Rebind an action to a mouse button (left, right, middle, extra) | Binding is accepted and the label reflects the mouse button |
| 5 | **Modifier combos** | Bind an action to Shift+Key, Ctrl+Key, or Alt+Key | Combo is stored and displayed correctly |
| 6 | **Conflict detection — warning shown** | Bind two different actions to the same key | A clear warning or prompt should appear before the change is committed |
| 7 | **Conflict resolution — swap** | Accept the conflict prompt's swap option (if offered) | The previously bound action receives the displaced key |
| 8 | **Conflict resolution — unbind** | Accept the conflict prompt's unbind option (if offered) | The previously bound action shows "Unbound" or equivalent |
| 9 | **Cancel rebind** | Start a rebind, then press Escape or click away | Original binding is preserved; no partial state |
| 10 | **Reset single action** | Use a per-action reset control | Only that action reverts to its default binding |
| 11 | **Reset all to defaults** | Use a global reset control | Every action reverts; custom bindings are removed |
| 12 | **Persistence — same session** | Rebind a key, leave the controls screen, return | Custom binding is still present |
| 13 | **Persistence — across saves** | Rebind a key, trigger a game save, reload the save | Custom binding survives the save/load round-trip |
| 14 | **Persistence — browser refresh** | Rebind a key, hard-refresh the browser tab | Custom binding is restored on reload |
| 15 | **Persistence — new save slot** | Start a new save with a different slot | New slot should use defaults, not bleed from another slot |
| 16 | **In-game response** | Rebind the mining action to a new key, enter gameplay | The new key triggers mining; the old key does not |
| 17 | **Co-op: local bindings independent** | In a 4-player co-op session, one player rebinds | Other players' bindings are unaffected |
| 18 | **Co-op: actions during rebind** | Open the rebind UI mid-session in co-op | Gameplay input for that player is suppressed while the rebind dialog is open |
| 19 | **Boss encounter stress test** | Use fully custom bindings during a boss fight | All rebound actions (dodge, attack, item use) respond correctly under load |
| 20 | **Terrain traversal with rebound keys** | Rebind movement keys, traverse varied terrain (slopes, water, ladders) | Movement behaves identically to default bindings |

---

## 3 · Edge Cases

| Edge Case | What to Watch For |
|-----------|-------------------|
| Binding to browser-reserved keys (F5, Ctrl+W, Ctrl+T) | The system should either block these or warn the player that browser behavior may interfere |
| Binding to keys unavailable on some layouts (e.g., non-QWERTY) | Verify physical-key vs. logical-key handling; display should match the player's layout |
| Rapid sequential rebinds | Rebinding many actions quickly should not corrupt the binding map |
| Saving during the rebind dialog | If an auto-save fires while the dialog is open, partial state should not be written |
| Very long play session (2 h+) | Bindings should not revert or drift over time |
| Multiple browser tabs | Opening the game in a second tab should not overwrite the first tab's unsaved bindings |
| Storage quota exceeded | If local storage is full, the game should surface an error rather than silently drop bindings |

---

## 4 · Transfer Notes for the Primary Lane

1. **No implementation is assumed.** This checklist should be revisited once
   the rebinding system is built; checks may need to be added or revised to
   match the actual UI and data model.
2. **Action list dependency.** Check #2 requires a canonical list of every
   gameplay action. That list should be maintained alongside this document.
3. **Save format.** Persistence checks (#12-#15) depend on knowing where
   bindings are stored (e.g., localStorage, IndexedDB, server-side). Update
   verification steps once the storage mechanism is decided.
4. **Co-op architecture.** Checks #17-#18 assume bindings are client-local.
   If the co-op model changes (e.g., shared-screen), these checks will need
   reworking.
5. **Accessibility.** Future passes should verify that the rebind UI is
   keyboard-navigable and screen-reader-friendly, but that is outside the
   scope of this checklist.

---

*Document status: PROPOSAL — awaiting implementation for first verification pass.*
