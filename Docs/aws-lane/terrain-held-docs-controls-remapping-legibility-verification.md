# Controls Remapping Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is claimed to be implemented.**
> This document lists things to verify once the controls-remapping UI exists in Veyrmarch.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG (terrain traversal, mining, boss encounters, up to 4-player co-op). Players may use keyboard+mouse, gamepads, or a mix in the same session. This checklist covers the **legibility** of the remapping screen — whether a player can confidently read their current bindings, spot conflicts, reset safely, and distinguish input devices.

The checklist is scoped to **visual clarity and feedback correctness**, not to the underlying rebind logic itself.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Current binding is displayed next to every remappable action** | Open the remapping screen; compare every listed action against the internal bind map (debug print or config file). | Every action row should show the key/button glyph or label that matches the actual stored binding — no blank or placeholder entries. |
| 2.2 | **Glyph or label updates immediately after rebinding** | Rebind any action to a new key/button; observe the displayed value without leaving the screen. | The readout should refresh within the same frame or the next visible frame — no stale value shown. |
| 2.3 | **Conflict indication appears when two actions share a binding** | Bind two different actions to the same key (e.g., "Mine" and "Interact" both to E). | Both conflicting rows should display a visible warning (colour change, icon, or tooltip) identifying the clash. |
| 2.4 | **Conflict indication names the other action involved** | Trigger a conflict as above; read the warning text or tooltip. | The warning should state which other action holds the same binding, not just "conflict detected." |
| 2.5 | **Conflict indication clears when the conflict is resolved** | After triggering a conflict, rebind one of the two actions to a unique key. | Warning styling and text should disappear from both rows. |
| 2.6 | **Reset-to-default asks for confirmation before applying** | Click / activate the reset-to-default control. | A confirmation prompt (modal, inline, or equivalent) should appear before any bindings change. |
| 2.7 | **Reset-to-default confirmation shows what will change** | Read the confirmation prompt content. | The prompt should indicate that all custom bindings will revert (or list changed bindings), not just say "Are you sure?" |
| 2.8 | **After reset, displayed bindings match the documented defaults** | Confirm the reset; compare every row to the project's default-bindings reference. | All rows should show default values; no custom bindings should persist. |
| 2.9 | **Keyboard and controller bindings are visually distinct** | View any action that has both a keyboard and a controller binding. | Each device type should use a distinguishable glyph style, label prefix, or separate column — never the same visual treatment for both. |
| 2.10 | **Device column or section is labelled** | Look at column headers or section titles. | There should be an unambiguous label (e.g., "Keyboard / Mouse" vs "Gamepad") so the player knows which device a binding belongs to. |
| 2.11 | **Binding readout uses localised key names** | Switch the browser locale (e.g., to DE or FR) and open the remapping screen. | Key names should reflect the physical layout label where possible (e.g., "Z" on QWERTY vs "Y" on QWERTZ), or at minimum not display raw keycodes. |
| 2.12 | **Modifier combinations are legible** | Bind an action to a modifier combo (e.g., Shift+E). | The readout should show the full combination with a clear separator, not just the base key. |
| 2.13 | **Unbound actions are clearly marked** | Unbind an action (if the UI permits) or observe any action that has no default. | The row should show a distinct "Not bound" or equivalent label — not an empty cell. |
| 2.14 | **Text contrast meets minimum readability** | Inspect binding labels against their background in both light and dark UI states (if applicable). | Text-to-background contrast ratio should be at least 4.5 : 1 (WCAG AA). |
| 2.15 | **Remapping screen is usable with a controller alone** | Navigate the entire remapping screen using only a gamepad (no mouse/keyboard). | Every action should be reachable, rebindable, and confirmable via controller input. |
| 2.16 | **Co-op guest players see their own bindings** | In a 2–4 player co-op session, have a guest open the remapping screen. | The guest should see bindings for their own input device, not the host's. |

---

## 3 · Edge Cases to Verify

- **Rapid rebinding**: rebind the same action multiple times in quick succession — the displayed value should always settle on the last confirmed input.
- **Overlapping device input during rebind prompt**: press a keyboard key and a gamepad button simultaneously while the "press a key" listener is active — verify which one is captured and that the readout is unambiguous.
- **Very long key names**: some browser-reported key identifiers can be lengthy (e.g., "AudioVolumeDown"). Verify the label does not overflow or clip in the UI.
- **Disconnecting a controller while on the remapping screen**: the controller column/section should degrade gracefully (greyed out, informational message, or hidden) rather than showing stale data.
- **Multiple gamepads connected**: verify the UI indicates which gamepad index a binding applies to, or document that only one gamepad is supported at a time.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed and adjusted once the remapping UI wireframe is finalised.
2. Checks 2.11 (localisation) and 2.14 (contrast) may require separate tooling or manual spot-checks — flag if automated testing is preferred.
3. Co-op binding isolation (2.16) depends on how player profiles are managed; confirm architecture before writing test cases.
4. If Veyrmarch supports action categories (movement, combat, mining, UI), consider verifying that category headers remain legible and that conflict detection works **across** categories, not only within them.
5. Any default-bindings reference document should be linked here once it exists.

---

*Checklist prepared as a proposal for the Terrain-held docs controls-remapping legibility verification scope.*
