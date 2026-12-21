# Input Deadzone & Sensitivity — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things *to verify*, not existing behaviour.
> Veyrmarch: browser action RPG · terrain / mining / boss gameplay · co-op up to 4 players.

---

## 1 · Purpose

Gamepad and virtual-stick input in a browser context is prone to drift, inconsistent
sensitivity across devices, and frame-rate-dependent aim jitter. This checklist
exists so the team can systematically confirm that:

- Stick deadzones prevent unintended movement and camera drift.
- Look-sensitivity curves feel responsive without overshooting.
- Mining aim remains steady enough for precision resource hits.
- All of the above hold in both solo and 4-player co-op sessions.

---

## 2 · Verification Checks

### 2.1 Stick Deadzone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| D-1 | Inner deadzone eliminates drift at rest | Leave both sticks centred for 30 s; observe character and camera. | Zero movement or camera rotation detected. |
| D-2 | Inner deadzone threshold is not too large | Gently tilt stick just past the expected deadzone boundary. | Movement begins promptly; no perceptible "dead" region beyond the intended radius. |
| D-3 | Outer deadzone clamps to max input | Push stick fully into the gate in 8 cardinal + 4 diagonal directions. | Reported magnitude should read as a consistent maximum (e.g., 1.0) in all directions. |
| D-4 | Deadzone shape is circular, not square | Rotate stick slowly around the full rim. | Movement speed stays constant through diagonals (no ~1.41× speed boost). |
| D-5 | Per-stick independence | Apply deadzone test to left stick (move) and right stick (look) separately. | Each stick respects its own deadzone; adjusting one does not affect the other. |
| D-6 | Hot-plug controller retains deadzone | Disconnect and reconnect gamepad mid-session. | Deadzone settings re-apply without returning to a menu. |

### 2.2 Look Sensitivity Curves

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S-1 | Low-deflection precision | Tilt right stick ~20 % and track a slow-moving target. | Camera moves smoothly; no visible stepping or snapping. |
| S-2 | High-deflection speed | Slam right stick to max and perform a 180° turn. | Turn completes within a reasonable time window (to be defined by design). |
| S-3 | Curve continuity | Sweep stick from 0 → max deflection steadily. | Camera acceleration feels smooth with no sudden jumps in speed. |
| S-4 | Horizontal / vertical parity | Compare equal deflections on X vs Y axes. | Vertical speed may intentionally differ, but should not feel broken or inverted. |
| S-5 | Frame-rate independence | Run test at both 30 fps (throttled) and 60+ fps. | Camera rotation per real-time second is consistent across frame rates. |
| S-6 | Sensitivity setting range | If a sensitivity slider is exposed, set to min and max. | Min is still usable; max does not cause uncontrollable spinning. |

### 2.3 Mining Aim Steadiness

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| M-1 | Reticle stability at rest | Enter mining mode, hold stick centred. | Reticle (or aim indicator) shows zero wander. |
| M-2 | Fine aim on small ore nodes | Attempt to target the smallest minable node at mid-range. | Player can hold aim on the node for ≥ 2 s without fighting drift. |
| M-3 | Aim steadiness under network latency | In a 4-player co-op session, repeat M-2 with simulated 150 ms latency. | Aim feedback remains smooth; no rubber-banding of the reticle. |
| M-4 | Aim while character is moving | Walk slowly and attempt to mine a node. | If mining-while-moving is allowed, aim does not oscillate. |
| M-5 | Rapid target switching | Flick aim between two adjacent nodes repeatedly. | Aim settles on each node within a short, predictable time. |
| M-6 | Boss-phase aim transition | Exit a boss encounter and immediately enter mining. | Sensitivity / deadzone profile switches cleanly with no residual boss-fight curve. |

---

## 3 · Edge Cases

- **Multiple gamepads connected** — verify that each player's deadzone and
  sensitivity are independent in local co-op or shared-browser scenarios.
- **Mixed input (gamepad + keyboard/mouse mid-session)** — switching input
  method should not leave ghost deadzone filtering on mouse movement.
- **Battery-low / Bluetooth interference** — degraded signal can send noisy
  axis values; deadzone should still suppress drift.
- **Browser tab loses and regains focus** — confirm the Gamepad API
  re-initialises cleanly and deadzones are not reset to zero.
- **Non-standard axes** — some controllers report extra axes (e.g., rear
  paddles); verify these do not bypass deadzone logic.
- **Touch / virtual-stick on mobile browsers** — if supported, verify that
  virtual stick deadzone and sensitivity feel equivalent to physical gamepad.

---

## 4 · Transfer Notes for Primary Lane

1. **No values are prescribed here.** Deadzone radii, curve exponents, and
   sensitivity multipliers should be defined by design and then verified
   against this checklist.
2. Each check should be run on at least two browser engines (e.g., Chromium
   and Firefox) and two gamepad models before sign-off.
3. Results should be recorded in a companion test-results sheet (not this
   file) with tester name, date, browser, controller, and pass/fail per row.
4. Any check that fails should generate a tracked issue referencing the
   check ID (e.g., "D-4", "M-3") for traceability.
5. Re-run the full checklist after any change to input-handling code or
   physics timestep.

---

*End of proposal.*
