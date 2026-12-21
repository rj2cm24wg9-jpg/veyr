# Health & Stamina HUD Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify or design*, not statements of current behaviour.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG (terrain traversal, mining, boss
encounters, co-op up to 4 players). The health and stamina HUD must remain
legible across a wide range of conditions:

- Bar-style versus numeric readout representations.
- Low-state warnings that do not rely on colour alone (accessibility).
- Distinguishing each party member's bars in co-op.
- Small or narrow browser viewports (mobile, split-screen, resized windows).

This checklist proposes the concrete checks, methods, and pass criteria that
should be satisfied before the feature is considered shippable.

---

## 2 · Verification Checks

### 2.1 Bar versus Numeric Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Numeric readout is present alongside or togglable with the bar | Inspect the HUD in default and any alternate mode | Player can determine exact HP/stamina value without guessing from bar length |
| 2 | Bar fill direction and scale are intuitive | Show HUD to a first-time tester; ask them which direction means "more" | ≥ 4/5 testers answer correctly without prompting |
| 3 | Bar and numeric readout agree | Script HP/stamina to known values (e.g. 37/120); compare displayed bar proportion and text | Values match; bar pixel-fill is within ±2 % of expected ratio |
| 4 | Readout updates in real time during rapid drain (boss hit, sprint) | Trigger fast HP/stamina changes while recording at 60 fps | No stale frame lasts longer than 2 display frames |

### 2.2 Low-State Warnings Without Colour Alone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | A non-colour cue fires at the low-HP threshold | Force HP below the proposed threshold; observe with a greyscale filter or simulated colour-blindness mode | At least one additional cue (icon change, animation, pattern, text label, or sound) is perceptible |
| 6 | A non-colour cue fires at the low-stamina threshold | Same method as above for stamina | Same criterion |
| 7 | Warning cues are distinguishable from each other | Trigger both low-HP and low-stamina simultaneously | A player can tell which resource is critical without colour information |
| 8 | Warnings do not trigger seizure-risk flash rates | Measure flash frequency of any pulsing/flashing cue | Fewer than 3 flashes per second (WCAG 2.3.1 guideline) |

### 2.3 Co-op Party Distinction (Up to 4 Players)

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 9 | Each party member's bars are visually distinct | Join a 4-player session; screenshot the HUD | Each player's bars differ by at least two channels: label/name, position, and/or shape — not colour alone |
| 10 | Player can identify their own bars instantly | Ask testers to point to "your health" within 1 second | ≥ 4/5 testers succeed on first attempt |
| 11 | Party bars remain legible when a member joins or leaves mid-session | Have a player disconnect and reconnect | Layout reflows without overlapping or clipping existing bars |
| 12 | Party bars show correct values per player | Set each player's HP to a unique known value; compare readouts | All four readouts match their respective server-side values |

### 2.4 Small Viewports

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 13 | HUD is usable at 360 × 640 viewport (portrait mobile) | Resize browser or use device emulation | All bars and readouts visible; no text truncation; no overlap with game controls |
| 14 | HUD is usable at 640 × 360 viewport (landscape mobile) | Same method | Same criterion |
| 15 | HUD scales between 1920 × 1080 and 360 × 640 without breaking | Continuously resize the window while HUD is active | No layout jump, overlap, or disappearance at any intermediate size |
| 16 | Numeric readout font size stays readable at smallest supported viewport | Measure rendered font size at 360 px width | Text is ≥ 10 px effective height (or project-agreed minimum) |
| 17 | Co-op party bars remain distinguishable at smallest viewport | 4-player session at 360 × 640 | Each player's bars are still separately identifiable |

---

## 3 · Edge Cases to Verify

- **Zero HP display**: Confirm the bar reads exactly 0 and any death state is
  visually unambiguous (not just an empty bar that could be mistaken for a
  loading state).
- **Maximum / overflow values**: If buffs can push HP above base max, verify
  the bar and readout handle the overshoot (e.g. 135/120) without clipping.
- **Stamina fully depleted during sprint or mining**: Verify the warning cue
  persists and the bar does not flicker between 0 and 1.
- **Rapid party composition change**: Four players join and leave repeatedly;
  HUD should never show a stale or phantom fifth bar.
- **Browser zoom 50 %–200 %**: HUD should remain functional across common
  browser zoom levels, not only at 100 %.
- **Screen reader / assistive tech**: Verify that current HP and stamina values
  are exposed to the accessibility tree (e.g. via ARIA live regions) so screen
  readers can announce critical states.

---

## 4 · Transfer Notes for the Primary Lane

1. **No implementation is assumed.** Every check above should be treated as an
   open question until verified against a running build.
2. **Threshold values** for "low HP" and "low stamina" warnings are not yet
   defined — they should be proposed and playtested before these checks are
   executed.
3. **Art and audio assets** for non-colour cues (icons, patterns, sounds) need
   to be created or selected; this checklist does not prescribe specific assets.
4. **Co-op HUD layout** (stacked, corner-anchored, radial, etc.) is a design
   decision that precedes checks 9–12 and 17.
5. Checks in §2.4 depend on agreeing on a **minimum supported viewport size**;
   360 × 640 is used here as a reasonable starting proposal.
6. Any automated regression tests derived from this checklist should be added
   to the project's CI pipeline once the HUD implementation stabilises.

---

*Document generated as a proposal for review. Not a record of implemented functionality.*
