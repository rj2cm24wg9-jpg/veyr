# Pause-Anywhere Verification Checklist — Veyrmarch

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify* once a pause-anywhere feature is built.
> Written for the browser action RPG Veyrmarch (terrain/mining/boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Ensure that a player can pause the game at any moment without losing progress,
corrupting state, or degrading the experience for co-op partners. The checklist
covers three contexts: **solo pause**, **co-op pause behaviour**, and
**boss/mining interruption safety**.

---

## 2 · Verification Checks

### 2.1 Solo Pause

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S-1 | Pause halts all game simulation | Trigger pause during active gameplay; observe enemy positions, projectiles, and timers | Nothing moves or ticks while paused |
| S-2 | Pause is available during terrain traversal | Walk across varied terrain types and press pause | Pause activates on every terrain type without delay |
| S-3 | Pause is available during mining | Begin a mining action, then pause mid-animation | Mining progress is frozen, not lost or duplicated |
| S-4 | Pause is available during a boss encounter | Engage any boss, pause at multiple phases | Boss HP, phase state, and player HP are identical before and after unpause |
| S-5 | Input is ignored while paused | Press movement/attack keys during pause | No queued actions execute on unpause beyond the unpause input itself |
| S-6 | Pause menu renders correctly | Open pause on several screen sizes / aspect ratios | UI is fully visible and interactive; no elements clipped |
| S-7 | Unpause resumes exactly | Unpause after 1 s, 30 s, and 5 min | Game state continues seamlessly with no visible hitch or fast-forward |

### 2.2 Co-op Pause Behaviour

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C-1 | Pausing player's intent is communicated | One player pauses in a 2–4 player session | All other players receive a clear on-screen indicator |
| C-2 | Non-pausing players are not force-frozen | Verify other players can still move/act | Gameplay continues for non-paused players (or an agreed alternative is enforced consistently) |
| C-3 | Paused player is invulnerable or safe | Enemies target the paused player while they are away | Paused player does not die or lose resources during pause |
| C-4 | Pause during co-op mining | One player pauses while both are mining the same node | Node state remains consistent; no double-yield or lost yield |
| C-5 | Pause during co-op boss fight | One player pauses mid-boss | Boss difficulty or phase does not glitch; remaining players can still fight |
| C-6 | Multiple simultaneous pauses | All 4 players pause at once | Game either fully pauses or handles each independently without deadlock |
| C-7 | Disconnect vs pause distinction | Player loses connection vs intentional pause | System differentiates the two; reconnect flow is unaffected by pause logic |

### 2.3 Boss / Mining Interruption Safety

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| B-1 | Boss HP not reset on unpause | Pause and unpause during boss damage phase | Boss HP matches pre-pause value exactly |
| B-2 | Boss phase timer integrity | Pause during a timed boss phase | Timer resumes (not restarts) on unpause |
| B-3 | Loot drop safety | Pause right as boss dies / mining completes | Loot is correctly awarded; no duplication or loss |
| B-4 | Mining progress persistence | Pause mid-mine, close browser tab, reopen | Mining progress is either preserved or cleanly reset — not corrupted |
| B-5 | Animation state continuity | Pause during any multi-frame animation | Animation resumes from correct frame; no T-pose or snap |
| B-6 | Cooldown / buff timers | Pause while abilities are on cooldown or buffs are active | Timers freeze during pause and resume accurately |
| B-7 | Terrain hazard interaction | Pause while standing in a hazard zone | Damage ticks stop during pause; resume correctly on unpause |

---

## 3 · Edge Cases to Explore

- **Rapid pause toggling** — mash pause/unpause quickly; verify no state desync.
- **Pause at frame-perfect moments** — e.g., exact frame of a killing blow or ore break.
- **Alt-tab / browser visibility change** — should this auto-pause in solo? Verify intended behaviour.
- **Low-bandwidth co-op** — pause signal arrives late; confirm no rollback issues.
- **Pause during scene transition** — e.g., entering a boss arena or mine shaft.
- **Save-on-pause** — if auto-save triggers on pause, confirm it does not cause a frame spike.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check IDs and pass criteria once the pause system design is finalised.
2. Co-op pause policy (full-freeze vs individual-freeze vs vote-to-pause) should be decided before checks C-1 through C-6 are locked.
3. Any server-authoritative state (boss HP, loot tables) may need dedicated server-side pause handling — flag for backend review.
4. Accessibility: verify pause can be triggered by keyboard, mouse, gamepad, and any planned assistive input.
5. Merge this checklist into the QA tracker once implementation begins; delete or archive the proposal version.

---

*Document generated as a verification proposal. No implementation details are asserted.*
