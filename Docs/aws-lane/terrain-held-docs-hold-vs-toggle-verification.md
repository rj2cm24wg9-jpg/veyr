# Hold vs Toggle Inputs — Verification Checklist

> **⚠️ PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the relevant systems exist in Veyrmarch.

---

## Purpose

Veyrmarch features sustained player actions — sprinting across terrain, mining
resource nodes, and blocking during boss encounters — that may each require the
player to hold a key/button for an extended period. For accessibility and player
preference, each such action should support both a **hold** mode (action persists
only while the input is pressed) and a **toggle** mode (first press starts, second
press stops). This checklist defines what to verify, how, and what counts as a
pass for up to 4-player browser-based co-op.

---

## Definitions

| Term | Meaning (proposed) |
|---|---|
| **Hold mode** | Action is active only while the bound input is physically held down. |
| **Toggle mode** | First activation press starts the action; a second press (or an interrupt condition) ends it. |
| **Interrupt condition** | Any game event that forcibly ends a sustained action (e.g., stagger, stamina depletion, terrain change). |

---

## Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|---|---|---|
| 1 | A settings entry exists for each sustained action (sprint, mine, block) allowing the player to choose hold or toggle. | Open the settings/options UI and inspect input or accessibility section. | Each action lists a hold/toggle selector; default is clearly indicated. |
| 2 | Sprint — hold mode functions correctly. | Set sprint to hold, press and hold the sprint input while moving across open terrain. | Character sprints only while input is held; releasing stops sprint within one frame/tick. |
| 3 | Sprint — toggle mode functions correctly. | Set sprint to toggle, tap sprint input once, then move. Tap again to stop. | Sprint begins on first press, persists without holding, and ends on second press. |
| 4 | Mining — hold mode functions correctly. | Set mining to hold, approach a resource node, hold the mine input. | Mining animation/progress runs while held; releasing cancels the action and partial progress behaves as designed (resets or retains). |
| 5 | Mining — toggle mode functions correctly. | Set mining to toggle, tap mine input on a valid node. | Mining begins on press, continues hands-free, and stops on second press or node depletion. |
| 6 | Blocking — hold mode functions correctly. | Set block to hold during a boss encounter, hold block input. | Block stance is active while held; releasing drops guard within one frame/tick. |
| 7 | Blocking — toggle mode functions correctly. | Set block to toggle, tap block input during a boss encounter. | Block activates on first press, persists, and deactivates on second press. |
| 8 | Interrupt conditions override toggle state. | While any action is toggled on, trigger an interrupt (e.g., get staggered by a boss). | Action ends immediately; toggle state resets so the next press starts the action fresh. |
| 9 | Settings persist across sessions. | Change hold/toggle preferences, close and reopen the game (or refresh the browser tab). | Preferences are restored on reload. |
| 10 | Settings are per-player in local co-op (if applicable). | In a co-op session, have two players set different preferences for the same action. | Each player's choice is respected independently. |
| 11 | Networked co-op — toggle state is local only. | In a 2–4 player co-op session, verify that one player's toggle presses do not affect others. | No cross-player input bleed; server/host sees correct action states for each client. |
| 12 | Rebinding does not break hold/toggle behaviour. | Rebind sprint/mine/block to non-default keys or mouse buttons, then repeat checks 2–7. | Behaviour is identical regardless of which physical input is bound. |
| 13 | Gamepad support (if planned). | Repeat checks 2–7 using a gamepad. | Hold/toggle logic works with analog triggers and face buttons alike. |
| 14 | Visual/audio feedback reflects mode. | Observe UI indicators (e.g., a lock icon for toggle-active) during both modes. | Player can distinguish at a glance whether an action is hold-active vs toggle-locked. |
| 15 | No action conflicts. | Toggle sprint on, then begin mining. | Game resolves the conflict gracefully (e.g., sprint is suspended during mining) with no stuck states. |

---

## Edge Cases to Explore

- **Rapid double-tap in toggle mode** — verify the action does not flicker on/off
  and that a debounce or minimum-duration window prevents accidental cancellation.
- **Alt-tab / focus loss while holding** — if the browser tab loses focus during a
  hold-mode action, the action should end rather than persist with a stuck key.
- **Stamina depletion mid-toggle** — if sprint or block drains a resource to zero,
  the toggle should auto-cancel and require a fresh press once the resource recovers.
- **Mining completion** — when a node is fully mined in toggle mode, the action
  should end automatically without requiring a cancel press.
- **Multiple sustained actions** — verify the designed priority/exclusivity rules
  (e.g., can a player block and sprint simultaneously, or are they mutually exclusive).

---

## Transfer Notes for Primary Lane

1. **This document is a verification proposal only.** No settings, input modes, or
   accessibility features described here should be assumed to exist yet.
2. When implementation begins, link each check above to the relevant task or ticket.
3. Accessibility reviewers should evaluate whether hold/toggle alone is sufficient
   or whether additional alternatives (auto-repeat, sticky keys, adjustable timing)
   are needed.
4. Browser-specific quirks (key-repeat events, focus handling, pointer lock) may
   require platform-level test variants beyond this checklist.
5. Final pass criteria may need adjustment once stamina, mining, and blocking
   mechanics are fully designed.

---

*Last updated: 2026-12-21 — PROPOSAL status.*
