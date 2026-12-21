# Aim Assist Verification Checklist — Veyrmarch

> **⚠️ PROPOSAL — This document describes checks to perform, not implemented
> behaviour. Nothing below should be read as confirming that a feature exists
> or works in any particular way. All items are phrased as things to verify.**

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG with terrain traversal, mining, and
boss encounters supporting up to 4-player co-op. Aim assist is expected to
cover three areas:

| Area | Intent to verify |
|---|---|
| **Strength options** | Player-facing setting that scales how aggressively the reticle or action target is adjusted. |
| **Mining target snapping** | When a player initiates a mining action near a valid node, the targeting system should snap to the nearest mineable surface. |
| **Boss weak-point targeting** | During boss encounters, aim assist should bias toward exposed weak points when they are within a reasonable cone of the player's aim. |

This checklist is meant to be executed once the relevant systems reach a
testable state. Results should be recorded per-check and fed back to the
primary development lane.

---

## 2 · Strength Options

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| S-1 | A strength setting should be exposed in the options or accessibility menu. | Open settings UI; look for an aim-assist or targeting-strength control. | Control is present and clearly labelled. |
| S-2 | At least three discrete strength levels (or a continuous slider) should be available. | Inspect the control's range. | Minimum, midpoint, and maximum values are selectable. |
| S-3 | Setting strength to its lowest value should produce no observable aim correction. | Set to minimum; aim freely at open terrain with no valid targets. | Reticle moves 1-to-1 with input; no magnetism detected. |
| S-4 | Setting strength to its highest value should produce noticeable but not disorienting correction. | Set to maximum; sweep the reticle past a valid target. | Reticle visibly slows or redirects toward the target without locking or teleporting. |
| S-5 | Changing the strength mid-session should take effect immediately. | Adjust the slider while in gameplay (not paused). | Behaviour change is observable on the next targeting action without requiring a reload. |
| S-6 | The chosen strength should persist across sessions. | Set a non-default value, close the browser tab, reopen. | Stored value is restored. |

---

## 3 · Mining Target Snapping

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| M-1 | Aiming near a mineable node should snap the action target to that node. | Approach a mining node; aim slightly off-centre and trigger the mining action. | The strike lands on the node, not on empty terrain. |
| M-2 | Snap should respect a maximum angular or distance threshold. | Aim well away from any node (> 45° off or designer-defined limit) and trigger mining. | No snap occurs; action targets the raw aim point. |
| M-3 | When multiple nodes are nearby, the closest valid node should be preferred. | Position between two nodes at similar angles; aim between them. | Snap selects the nearer node. |
| M-4 | Depleted or invalid nodes should be excluded from snapping. | Fully mine a node; aim near its husk. | No snap to the depleted node. |
| M-5 | Snapping should work at all aim-assist strength levels (scaled appropriately). | Repeat M-1 at minimum, mid, and maximum strength. | Snap cone or magnetism scales with the strength setting. |
| M-6 | In co-op, each player's snap should evaluate independently. | Two players aim at different nodes simultaneously. | Each player snaps to their own nearest node without interference. |

---

## 4 · Boss Weak-Point Targeting

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| B-1 | When a boss weak point is exposed, aim assist should bias toward it. | During a boss encounter, aim within a reasonable cone of an exposed weak point. | Reticle or targeting indicator drifts toward the weak point. |
| B-2 | When the weak point is hidden or armoured, no bias should occur toward it. | Aim at the same location while the weak point is covered. | No magnetism; reticle follows raw input. |
| B-3 | Bias should not override the player's ability to aim elsewhere. | With a weak point exposed, deliberately aim at a different body part. | Player can target non-weak-point areas without fighting the assist. |
| B-4 | Multiple simultaneous weak points should each attract independently. | Trigger a phase where two or more weak points are exposed; sweep across them. | Each weak point creates its own attraction zone; no single point monopolises. |
| B-5 | Weak-point bias should scale with the strength setting. | Repeat B-1 at minimum and maximum strength. | At minimum, bias is negligible; at maximum, bias is pronounced. |
| B-6 | In 4-player co-op, all clients should agree on which weak points are exposed. | All four players aim at the boss during a phase transition. | Every client shows the same weak-point state; assist activates or deactivates in sync. |

---

## 5 · Edge Cases

| # | Scenario | What to watch for |
|---|---|---|
| E-1 | Player rapidly toggles strength between min and max during combat. | No hitches, no stuck reticle, no desync in co-op. |
| E-2 | Mining node spawns directly behind a boss weak point (overlapping targets). | System should prioritise the contextually correct target (mining outside combat, weak point during boss phase) or let the player disambiguate. |
| E-3 | Player is the last alive in co-op and all weak points close simultaneously. | Aim assist releases cleanly; no phantom magnetism toward now-hidden points. |
| E-4 | Very high latency (≥ 300 ms) in co-op session. | Snap and weak-point bias should use locally predicted state; corrections on authoritative update should not cause violent reticle jumps. |
| E-5 | Browser tab loses and regains focus mid-boss fight. | Aim-assist state should reinitialise correctly; no stuck bias or missing snap. |
| E-6 | Gamepad and keyboard/mouse used alternately. | Aim-assist parameters appropriate to each input method should apply on switch without requiring a settings change. |

---

## 6 · Transfer Notes for Primary Lane

1. **Test environment** — Specify the minimum boss and mining scenario needed
   to execute this checklist so a reproducible test level or save state can be
   prepared.
2. **Metrics to capture** — Consider logging snap-angle, correction magnitude,
   and target-switch events so tuning can be data-driven.
3. **Accessibility review** — Aim assist is an accessibility feature; ensure
   any strength cap still allows comfortable play for motor-impaired users.
4. **Balance implications** — High-strength weak-point bias may trivialise
   boss encounters; flag for design review once tuneable.
5. **Scope boundary** — This checklist covers targeting assistance only, not
   auto-fire, lock-on toggles, or camera assist, which should be verified
   separately if planned.

---

*Document status: PROPOSAL — awaiting implementation milestone before first
execution pass.*
