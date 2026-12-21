# Terrain Excavation & Mining UI — Controller/Gamepad Support Verification

**Status:** PROPOSAL
**Lane:** aws-lane / terrain-held-docs
**Author:** (awaiting sign-off)
**Date:** 2026-12-21

---

## 1. Scope

This document covers verification of controller and gamepad support for the
Veyrmarch terrain excavation and mining UI. Specifically it addresses:

- Input parity between keyboard/mouse and controller schemes.
- On-screen button prompts switching correctly per device.
- Remapping support for all excavation/mining actions.
- Analogue stick deadzone behaviour and configurability.

**Out of scope:** game code changes, balance tuning, network/multiplayer input
sync, keyboard-only accessibility review (separate doc).

**Constraints carried forward:**

- All existing entity IDs and save formats must be preserved.
- The strict 15-boss progression order is unchanged; Stevie remains the final
  and hardest boss. Nothing in this proposal alters that sequence.

---

## 2. Current-State Checks

The items below must be confirmed during verification. None are pre-verified;
each is labelled **[UNVERIFIED]** until a tester signs it off.

| # | Item | Status |
|---|------|--------|
| 2.1 | Terrain excavation actions (dig, reinforce, collapse) are bound to controller buttons in the default layout. | **[UNVERIFIED]** |
| 2.2 | Mining UI panels (inventory, ore grid, smelter queue) can be fully navigated with the D-pad or left stick. | **[UNVERIFIED]** |
| 2.3 | Cursor-driven selection in the ore grid has an analogue-stick equivalent with smooth traversal. | **[UNVERIFIED]** |
| 2.4 | On-screen prompts update within one frame of input-device switch (controller ↔ keyboard/mouse). | **[UNVERIFIED]** |
| 2.5 | All remappable actions listed in the settings menu include excavation and mining bindings. | **[UNVERIFIED]** |
| 2.6 | Deadzone settings are exposed in the options menu with a real-time preview indicator. | **[UNVERIFIED]** |
| 2.7 | Saving/loading a profile preserves custom controller bindings without corrupting existing save data. | **[UNVERIFIED]** |
| 2.8 | Haptic/rumble feedback fires on terrain-break events when the controller supports it. | **[UNVERIFIED]** |

---

## 3. Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Prompt icons fail to switch when both controller and mouse are active simultaneously. | Medium | Medium | Implement a cooldown/hysteresis (e.g. 0.3 s) before switching prompt set. |
| Custom remaps conflict with system-reserved buttons (e.g. PS button, Xbox guide). | Low | High | Blacklist platform-reserved inputs in the rebind flow. |
| Deadzone values too low on worn controllers cause phantom drift in the mining grid. | Medium | Medium | Ship a sensible default (e.g. 0.15) and clamp minimum to 0.05. |
| Save migration breaks if new binding fields are appended carelessly. | Low | Critical | Binding config must remain in a separate, versioned block; never alter the core save schema. |
| Stick-based cursor in ore grid feels sluggish compared to mouse. | Medium | Low | Provide a sensitivity multiplier independent of deadzone. |

---

## 4. Verification Checklist

Each item must be marked **PASS** or **FAIL** with tester initials and date.

| # | Test | Pass/Fail Criteria | Result | Tester | Date |
|---|------|--------------------|--------|--------|------|
| 4.1 | Perform a full excavation sequence (dig → reinforce → collapse) using only the controller. | All three actions execute identically to keyboard/mouse equivalents; no action is inaccessible. | | | |
| 4.2 | Open the mining UI, navigate every panel, and complete a smelt cycle with controller only. | Every interactive element is reachable; no soft-lock occurs. | | | |
| 4.3 | Mid-session, switch from controller to keyboard/mouse and back. | Prompts update correctly each time; no ghost inputs registered. | | | |
| 4.4 | Remap dig, reinforce, and collapse to non-default buttons; restart the client. | Remapped bindings persist across restart and function correctly. | | | |
| 4.5 | Set deadzone to minimum (0.05) and maximum (0.95); navigate the ore grid. | At minimum, small deliberate inputs register. At maximum, only full deflection registers. No drift at rest. | | | |
| 4.6 | Load a pre-existing save created before controller-binding support. | Save loads without error; default controller bindings are applied; no data loss in inventory or progression. | | | |
| 4.7 | Disconnect the controller while the mining UI is open. | UI remains functional via keyboard/mouse; no crash or frozen state. | | | |
| 4.8 | Connect a second controller while the first is active. | Game continues to read from the first controller or gracefully prompts for selection; no input duplication. | | | |
| 4.9 | Trigger a terrain-break event and verify haptic feedback. | Rumble fires on supported controllers; no rumble on controllers that lack motor support (graceful no-op). | | | |
| 4.10 | Complete the full 15-boss progression (Stevie last) on a controller-only run. | Boss encounters and interim terrain/mining sections are fully completable; no input-parity gaps. | | | |

---

## 5. Handover Notes for Devin / Main Lane

1. **No game code changes** are included or implied by this proposal. All
   items describe verification steps and expected behaviours only.
2. When merging back to the main lane, ensure the binding-config schema version
   is bumped if any new fields were added during implementation.
3. Devin should confirm that automated input-replay tests (if they exist) cover
   at least items 4.1–4.3 before marking the ticket as done.
4. Any FAIL results from Section 4 must be logged as blocking issues on the
   aws-lane board before handover.
5. Preserve all existing IDs and save structures — regression on save
   compatibility is a release-blocker.
6. The 15-boss order (Stevie final/hardest) must not be affected by any
   input-layer changes; include a spot-check in the smoke-test pass.

---

*End of proposal.*
