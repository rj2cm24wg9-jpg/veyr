# Auto-Action Toggles — Verification Checklist

> **⚠️ PROPOSAL — Nothing described here is confirmed as implemented.**
> All items are things to verify once the feature is built. Treat every
> statement as a requirement to check, not a claim of current behaviour.

## 1 · Purpose

Veyrmarch includes terrain traversal, mining, and boss encounters played
solo or in co-op (up to 4 players) in a browser. Sustained or repeated
inputs (holding a mine key, sprinting across large terrain) can create
accessibility barriers — repetitive-strain risk, difficulty for players
using adaptive controllers, and general fatigue during long sessions.

This checklist covers three proposed toggle categories:

| Category | Intent |
|---|---|
| **Hold-to-mine vs toggle-mine** | Let the player choose between holding the input continuously or pressing once to start / once to stop mining. |
| **Auto-sprint** | Allow a single press to maintain sprint until cancelled, avoiding sustained hold on a movement modifier. |
| **Repeated-input reduction** | Collapse rapid repeated presses (e.g., successive interact prompts) into a single sustained action when an accessibility option is enabled. |

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|---|---|---|
| 1 | A settings entry exists for **mine-action mode** with at least "hold" and "toggle" options. | Open the settings or options UI; locate the control. | Both options are selectable and the choice persists after closing the menu. |
| 2 | In **hold mode**, mining begins on key-down and stops on key-up. | Hold the mine key on a valid terrain node; release mid-progress. | Progress bar advances while held, resets or pauses on release. |
| 3 | In **toggle mode**, mining begins on first press and continues hands-free. | Press the mine key once on a valid terrain node. | Progress bar advances without further input until the node is depleted or the player cancels. |
| 4 | Toggle-mine cancels cleanly on: second press, movement input, taking damage, or opening a menu. | Trigger each cancel condition during active toggle-mine. | Mining stops, no ghost animation or stuck state remains. |
| 5 | A settings entry exists for **auto-sprint**. | Open settings UI. | A toggle or checkbox is present and its state persists across sessions. |
| 6 | With auto-sprint **enabled**, a single sprint press keeps the character sprinting. | Press sprint once, then continue directional input. | Character remains at sprint speed without holding the sprint key. |
| 7 | Auto-sprint deactivates on: stop moving, sprint key pressed again, entering a boss arena transition, or stamina depletion (if applicable). | Trigger each condition while auto-sprinting. | Sprint state ends; character returns to walk speed. |
| 8 | A settings entry exists for **repeated-input reduction** (accessibility). | Open settings UI. | Option is present, clearly labelled as an accessibility feature. |
| 9 | With repeated-input reduction **enabled**, rapid presses of the interact key within a short window are collapsed into one sustained action. | Tap interact key rapidly on a multi-press prompt. | System registers a single sustained interaction, not multiple discrete ones. |
| 10 | Repeated-input reduction does **not** suppress intentionally distinct actions (e.g., combo attacks in boss fights). | Enable the option, then perform a multi-hit combo. | Each combo input registers separately; combat is unaffected. |
| 11 | All three settings default to the **non-toggled / standard** behaviour for new profiles. | Create a fresh player profile. | Hold-to-mine is default, auto-sprint is off, repeated-input reduction is off. |
| 12 | Settings sync correctly in **co-op** (up to 4 players). | Have two or more players join with different toggle preferences. | Each player's local settings apply independently; no cross-contamination. |
| 13 | Changing a toggle mid-session takes effect **immediately**. | Open settings during gameplay, flip a toggle, resume. | New behaviour applies on the very next relevant input. |
| 14 | Toggle states are included in **saved-game / profile data**. | Change toggles, close the browser, reopen. | Previous selections are restored. |
| 15 | Screen-reader or aria-live announcements fire when a toggle **activates or deactivates** an auto-action. | Enable a screen reader, trigger toggle-mine or auto-sprint. | An audible announcement or aria-live region update confirms the state change. |

---

## 3 · Edge Cases

- **Toggle-mine + boss interrupt:** If a boss phase begins while toggle-mine is active, verify mining cancels and the player can act immediately.
- **Auto-sprint + terrain change:** Transitioning from flat ground to a slope or hazard terrain while auto-sprinting should respect any movement-speed modifiers without leaving sprint visually stuck.
- **Repeated-input reduction + latency:** Under simulated high-latency co-op conditions, confirm the collapse window does not swallow inputs that arrive late but are intentionally distinct.
- **Multiple toggles active simultaneously:** Enable all three options at once and run a full mining-to-boss gameplay loop to check for state conflicts.
- **Gamepad / adaptive controller:** Repeat checks 2–10 using a gamepad and, if possible, an adaptive switch device to confirm input-method parity.
- **Browser focus loss:** If the browser tab loses focus while an auto-action is running, verify the action pauses or cancels rather than continuing invisibly.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is **proposal-only**. No settings keys, UI labels, or default values are prescribed — those should be defined during implementation.
2. The three categories may ship incrementally; each can be verified independently using the rows above.
3. Accessibility labelling (check 15) should be reviewed against the project's broader accessibility guidelines once those are established.
4. Co-op sync (check 12) depends on the session-authority model; confirm whether toggle state is client-authoritative before writing net-sync tests.
5. If a stamina system is not present at the time of implementation, ignore the stamina clause in check 7 and note it for future re-verification.
