# Screen-Shake Intensity Options — Verification Checklist

> **⚠️ PROPOSAL — This document describes checks to perform once screen-shake
> intensity options are implemented. Nothing described here should be read as
> an existing feature or confirmed design. All items are things to verify.**

## Game Context

Veyrmarch is a browser-based action RPG featuring terrain traversal, mining,
and boss encounters with co-op support for up to four players.

---

## 1 · Purpose

Screen shake is expected to appear during mining impacts, boss attacks, and
certain terrain events. This checklist covers verification of:

- per-category shake intensity scaling (mining, boss, terrain);
- a full disable option for motion-comfort accessibility;
- correct behaviour across solo and co-op (up to 4 players);
- persistence of user preference across sessions.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Settings entry exists** | Open the options/settings UI and look for a screen-shake or camera-shake section. | A clearly labelled control is present for adjusting shake intensity. |
| 2 | **Slider or stepped control** | Interact with the intensity control. | The control should allow at least three distinct levels (e.g., Off / Low / Medium / High), or a continuous slider from 0 to 100 %. |
| 3 | **Disable option (Off / 0 %)** | Set intensity to the lowest value. Trigger a mining hit, a boss attack, and a terrain event. | No camera displacement occurs for any shake source. |
| 4 | **Maximum intensity** | Set intensity to the highest value. Trigger the same events. | Shake is visibly stronger than at medium; camera stays within screen bounds. |
| 5 | **Mining shake scales** | At several intensity levels, perform a mining strike on terrain. | Shake amplitude changes proportionally with the setting. |
| 6 | **Boss shake scales** | At several intensity levels, receive or witness a boss slam/AoE attack. | Shake amplitude changes proportionally with the setting. |
| 7 | **Terrain event shake scales** | At several intensity levels, trigger a terrain collapse or similar event. | Shake amplitude changes proportionally with the setting. |
| 8 | **Categories independent (if applicable)** | If separate per-category controls are provided, set mining to max and boss to off (and vice versa). | Only the enabled category produces shake. |
| 9 | **Real-time preview** | Adjust the setting while shake is actively occurring (e.g., during a boss fight). | Change takes effect immediately without requiring a menu close or reload. |
| 10 | **Preference persists** | Set a non-default value, close the browser tab, and reopen the game. | The saved value is restored and applied on next session. |
| 11 | **Co-op: local preference only** | In a 2–4 player co-op session, have each player set a different intensity. | Each player sees only their own intensity; no cross-contamination. |
| 12 | **Co-op: join mid-session** | Player joins an in-progress session with shake set to Off. | Joining player experiences no shake; existing players are unaffected. |
| 13 | **Co-op: simultaneous shake sources** | Multiple shake events fire at once (e.g., two players mining near a boss). | Shakes should combine gracefully (clamped or blended), not stack to extreme values. |
| 14 | **Performance at max intensity** | Set intensity to max in a heavy scene (4-player co-op, boss + mining). | No frame-rate drop attributable to the shake system; no layout thrashing in the browser. |
| 15 | **Accessibility label / tooltip** | Inspect the control for assistive-technology markup. | Control has an accessible name describing its purpose (e.g., aria-label or equivalent). |
| 16 | **Motion-comfort description** | Read any helper text near the control. | Text should mention that disabling shake may improve comfort for motion-sensitive players. |
| 17 | **Keyboard / gamepad navigable** | Navigate to the control using only keyboard (Tab/Arrow) or gamepad. | Control is reachable and adjustable without a pointer device. |
| 18 | **Default value sensible** | Reset settings to defaults (or use a fresh profile). | Default intensity is a moderate, non-zero value that communicates impact without being excessive. |

---

## 3 · Edge Cases

| Edge Case | What to Watch For |
|-----------|-------------------|
| Rapid toggling | Quickly switching between Off and Max during active shake should not leave the camera in a displaced state. |
| Zero-duration shake | If a shake event has zero or near-zero duration, the system should not divide by zero or produce NaN camera offsets. |
| Browser tab hidden | If the tab loses visibility during a shake, the shake should resolve cleanly when the tab regains focus (no sudden jump). |
| Window resize mid-shake | Resizing the browser during shake should not push the viewport out of bounds. |
| Multiple settings writes | Spamming the slider should not cause excessive writes to storage or network. Debounce or throttle is expected. |
| Save/load conflict | If cloud-save and local-save disagree on the value, the most recent write should win, or the player should be prompted. |

---

## 4 · Transfer Notes for Primary Lane

1. **Treat this checklist as a starting point.** Actual control names, value
   ranges, and per-category granularity should be confirmed with design before
   testing begins.
2. **Co-op checks (rows 11–13)** require a multi-client test environment.
   Coordinate with the networking lane for session setup.
3. **Accessibility checks (rows 15–17)** may overlap with a broader
   accessibility audit; deduplicate if one is already scheduled.
4. **Performance check (row 14)** should be run on the minimum-spec target
   browser to surface worst-case behaviour.
5. Any shake-related analytics events (e.g., percentage of players who disable
   shake) should be verified in a separate telemetry checklist, not here.

---

*Document status: PROPOSAL — pending implementation and design confirmation.*
