# Haptic Feedback Verification Checklist — Veyrmarch

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> behaviour. Nothing below should be read as confirmation that a feature exists
> or works. All items are things to verify once haptic-feedback support is
> under development or in review.**

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG with terrain traversal, node-mining,
and boss encounters playable in co-op (up to 4 players). Controller haptic
feedback (rumble) should give players tactile cues for mining strikes, boss
attacks, terrain changes, and UI confirmations. This checklist covers:

- Rumble intensity scaling and limits
- The option to fully disable haptic feedback
- Mining-specific haptic cues
- Boss-encounter haptic cues
- Co-op and edge-case scenarios

---

## 2 · Verification Checks

### 2.1 Rumble Intensity

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| I-1 | Intensity range is bounded 0 – 100 % | Set intensity to min, mid, and max values via any proposed settings surface | Rumble should be imperceptible at 0 % and should not exceed hardware-safe output at 100 % |
| I-2 | Intensity changes take effect immediately | Adjust intensity while rumble is active (e.g., during a mining loop) | Player should feel the change within the same feedback event or the next one; no restart required |
| I-3 | Intensity persists across sessions | Set a non-default intensity, close and reopen the game | Stored value should be restored and applied |
| I-4 | Invalid intensity values are rejected | Attempt to set intensity below 0 or above 100 via console or config | Value should be clamped or rejected; no crash or undefined motor behaviour |

### 2.2 Disable Option

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| D-1 | A toggle exists to disable all haptic feedback | Look for a proposed accessibility or controller settings entry | Toggle should be discoverable without navigating more than two menu levels |
| D-2 | Disabling stops all rumble output | Disable haptics, then trigger mining, boss, and terrain events | Controller motors should remain completely still |
| D-3 | Re-enabling restores previous intensity | Toggle off then on again | Rumble should resume at the last-set intensity, not reset to default |
| D-4 | Disable state persists across sessions | Disable haptics, restart the game | Haptics should remain disabled on reload |

### 2.3 Mining Cues

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| M-1 | Each mining strike produces a rumble pulse | Mine a standard node and count pulses vs. strike animations | One distinct pulse per strike; no doubled or missing pulses |
| M-2 | Node-break event produces a distinct rumble | Deplete a node fully | Final-break rumble should be noticeably different (stronger or longer) than per-strike pulses |
| M-3 | Rare-resource discovery has a unique haptic pattern | Mine until a rare drop occurs (or force via debug) | Pattern should be distinguishable from normal strike and break cues |
| M-4 | Mining rumble scales with intensity setting | Mine at 25 %, 50 %, 75 %, 100 % intensity | Perceived strength should increase proportionally |
| M-5 | No rumble when mining is interrupted | Begin mining then move or take damage mid-strike | Pending rumble should cancel cleanly; no orphaned motor activation |

### 2.4 Boss Cues

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| B-1 | Boss telegraph attack triggers a warning rumble | Stand in telegraph zone before a boss swing | A short anticipatory rumble should fire before the damage frame |
| B-2 | Taking boss damage triggers an impact rumble | Allow a boss hit to land | Impact rumble should be stronger and longer than the telegraph cue |
| B-3 | Boss phase-transition has a unique haptic event | Progress boss to a phase change (or force via debug) | Rumble pattern should differ from normal attack/damage cues |
| B-4 | Boss defeat produces a final haptic flourish | Defeat a boss | A distinct completion rumble should play once; should not loop |
| B-5 | Simultaneous boss cues do not stack unsafely | Trigger overlapping telegraph + damage events | Motor output should be capped; no harsh or hardware-unsafe spike |

### 2.5 Terrain Cues

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| T-1 | Terrain-type change produces a subtle rumble | Walk from one terrain type to another | A brief, low-intensity pulse should signal the transition |
| T-2 | Hazardous terrain produces a repeating warning rumble | Stand on a proposed hazard surface | Periodic pulses should continue while on the surface and stop on exit |

---

## 3 · Edge Cases

| # | Scenario | Expected Outcome |
|---|----------|------------------|
| E-1 | Controller disconnected mid-rumble | Rumble command should fail silently; no error dialog or crash |
| E-2 | Controller reconnected after disconnect | Haptic state should resync; next cue should work normally |
| E-3 | Multiple controllers in co-op (up to 4) | Each player's controller should only receive that player's cues |
| E-4 | Browser tab loses focus during rumble | Rumble should stop promptly; should not continue in background |
| E-5 | Browser tab regains focus mid-event | Haptics should resume for any still-active event, not replay past cues |
| E-6 | Two haptic events fire on the same frame | Later-priority event should either blend or override; no crash |
| E-7 | Gamepad API unavailable or denied | Game should function normally with haptics silently disabled |

---

## 4 · Transfer Notes for Primary Lane

1. **API dependency** — Verify which Gamepad API haptic actuator interface
   the implementation targets; browser support varies.
2. **Accessibility** — The disable toggle (D-1) should be evaluated for
   inclusion in a broader accessibility settings pass.
3. **Performance** — Confirm that haptic scheduling does not block the main
   game loop, especially in 4-player co-op with overlapping cues.
4. **Persistence format** — Decide whether haptic preferences are stored in
   the same save/config structure as other settings or separately.
5. **QA hardware** — Testing should cover at least two controller types
   (e.g., Xbox-style and DualSense) to catch motor-strength differences.
6. **Scope** — This checklist does not cover audio or visual feedback that
   may accompany haptic cues; those belong in their respective checklists.

---

*Document status: PROPOSAL — pending implementation and review.*
