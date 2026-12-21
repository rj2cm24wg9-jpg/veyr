# Fishing Interaction Legibility — Verification Checklist

> **⚠ PROPOSAL — nothing in this document describes implemented behaviour.**
> All items are things to verify once the fishing interaction is built.
> Veyrmarch: browser action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Fishing in Veyrmarch should be legible to every player regardless of vision
ability, input method, or network conditions. This checklist covers the
cast → bite → reel prompt sequence, timing feedback that does not rely on
colour alone, the post-catch readout, and the visual distinction between
nearby players' fishing states in co-op.

The checklist is intended to be executed manually in a browser build.
Automated equivalents may be added later.

---

## 2 · Verification Checks

### 2.1 Cast / Bite / Reel Prompt Sequence

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Cast prompt appears on interact | Approach a fishable water tile and press the interact key/button. | A clearly labelled "Cast" prompt should appear within 1 frame of reaching valid range. |
| 2 | Prompt disappears on cast | Execute the cast action. | The cast prompt should be replaced by a waiting state indicator (animation, text, or both). |
| 3 | Bite prompt is distinguishable from waiting state | Wait for a bite event to fire. | The bite prompt should differ from the waiting indicator by at least two channels (e.g. shape change **and** motion change, not colour alone). |
| 4 | Reel prompt follows bite | Observe the transition after the bite prompt. | A "Reel" prompt or equivalent should appear; it must not be skippable by accident (no auto-reel on bite). |
| 5 | Missed-bite feedback | Allow the bite window to expire without input. | A distinct "miss" indicator should appear and the sequence should reset to the waiting state or end gracefully. |
| 6 | Sequence restartable | After a miss or successful catch, re-interact with the water tile. | The full cast → bite → reel sequence should be available again without page reload. |

### 2.2 Timing Indication Without Colour Alone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 7 | Timing bar/ring uses a secondary channel | Inspect the timing indicator during the reel phase. | At least one non-colour cue (size change, icon swap, text label, or pattern fill) should convey remaining time. |
| 8 | Greyscale screenshot test | Take a screenshot during the bite window and convert to greyscale. | The active timing region should remain distinguishable from the inactive region. |
| 9 | Timing cue is readable at min supported resolution | Resize the browser to the smallest supported viewport. | The timing indicator should not be clipped or smaller than 24 × 24 CSS px. |
| 10 | Screen-reader announcement (if applicable) | Enable a screen reader and trigger a bite event. | An ARIA live region or equivalent should announce the bite and the reel prompt. |

### 2.3 Catch Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 11 | Catch result displayed | Complete a successful reel. | A readout should show at minimum: item name, item rarity or category, and quantity. |
| 12 | Readout persists until dismissed | Do not press any key after the readout appears. | The readout should remain visible for at least 3 seconds or until the player dismisses it — it must not auto-fade in under 2 seconds. |
| 13 | Readout legible over terrain | Trigger a catch in varied terrain (snow, sand, dark water). | Text contrast ratio against its background or container should meet WCAG AA (≥ 4.5 : 1). |
| 14 | Empty catch / junk feedback | If a "no catch" or junk outcome exists, trigger it. | The readout should clearly differentiate a junk/empty result from a valid catch (distinct label or icon). |

### 2.4 Co-op Nearby-Player Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 15 | Other player's cast is visible | In a 2-player session, have the other player cast. | The local client should show a fishing line or equivalent on the other player's character. |
| 16 | Own prompt vs. other's prompt | Both players fish side by side. | Each player should see only their own interactive prompts; the other player's prompts should be absent or visually muted. |
| 17 | Bite indicator is player-specific | Both players receive bites at different times. | Each bite indicator should be anchored to the correct character; no cross-player flicker. |
| 18 | Catch readout scoped to player | Both players catch at roughly the same time. | Each player should see their own catch readout; the other player's result should not overwrite it. |
| 19 | Four-player stress test | All four players fish at the same water tile. | Prompts, lines, and readouts should remain distinguishable; no z-fighting or overlapping text that hides information. |
| 20 | Player name labels during fishing | Verify name labels while all players are in the fishing state. | Name labels should remain visible and not be occluded by fishing UI elements. |

---

## 3 · Edge Cases to Verify

- **Disconnect during reel phase** — the sequence should cancel gracefully
  with no orphaned prompt on reconnect.
- **Tab-away / focus loss during bite window** — the bite timer should either
  pause or expire; it must not succeed without player input.
- **Rapid re-cast spam** — pressing interact repeatedly should not queue
  multiple casts or produce duplicate catch readouts.
- **Fishing during boss encounter trigger** — if a boss event starts while a
  player is mid-reel, the fishing UI should yield to the boss UI without
  softlocking either system.
- **Inventory full on catch** — the readout should indicate the item could not
  be stored, rather than silently discarding it.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed by the primary lane owner before fishing
   interaction work begins, so acceptance criteria can be embedded in task
   descriptions.
2. Checks 7–10 (colour-independence and accessibility) may require a
   dedicated accessibility pass; flag early if resources are limited.
3. Co-op checks (15–20) depend on multiplayer session tooling — confirm that
   a local multi-client test harness is available or planned.
4. Any timing values mentioned (e.g. "2 seconds", "3 seconds") are
   placeholder suggestions for verification, not design mandates.
5. Once implemented, convert the table rows into automated integration tests
   where feasible (prompt visibility assertions, contrast-ratio checks via
   canvas sampling, etc.).

---

*Document status: PROPOSAL — awaiting review.*
