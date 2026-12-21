# Boss Intro Card — Legibility Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things to verify, not things that are known to work.
> Treat every item as "needs checking" until proven otherwise.

---

## 1 · Purpose

When a boss encounter begins in Veyrmarch the player should see a short
**intro card** (the boss's name, optional encounter-order indicator, and any
flavour text). This checklist covers legibility, spoiler avoidance, skip
behaviour, text scaling, and reduced-motion considerations for that card —
solo and in co-op (up to 4 players).

---

## 2 · Verification Checks

| # | Check | How to verify | Pass criterion |
|---|-------|---------------|----------------|
| 2.1 | **Boss name is readable at default text size** | Trigger each boss intro card at 1080p with default settings. | Name text has sufficient contrast (WCAG AA against the card background) and is fully visible without clipping. |
| 2.2 | **Encounter-order indicator (if present) does not spoil total boss count** | Inspect the card for any "X of Y" or sequential numbering. | Card should not reveal how many bosses remain or exist in total. If an order indicator is shown it should be contextual only (e.g. "next challenge") rather than a numbered list position. |
| 2.3 | **Boss name itself is not a spoiler on first encounter** | Check whether the name is shown before the player has any in-game context for it. | Verify that the name reveal feels intentional — not leaking a story beat the player has not yet reached. |
| 2.4 | **Card is skippable** | Press the expected skip input (key / button / tap) during the card animation. | Card dismisses promptly (< 0.3 s fade or cut) and gameplay resumes without lost input. |
| 2.5 | **Skip input does not trigger an unintended action** | Skip the card and observe the first frame of gameplay after dismissal. | No attack, dodge, or menu action fires from the same input that dismissed the card. |
| 2.6 | **Card auto-dismisses if not skipped** | Let the card play without input. | Card disappears on its own within a reasonable window (verify the duration feels right but does not stall gameplay). |
| 2.7 | **Text scales with browser / OS text-size settings** | Increase browser zoom to 200 % and, separately, increase OS font-size scaling. | Boss name and any subtitle remain fully visible, are not truncated, and do not overflow the card bounds. |
| 2.8 | **Text scales with any in-game text-size option (if one exists)** | If an in-game text-size setting is found, set it to maximum. | Same criteria as 2.7. |
| 2.9 | **Reduced-motion: card respects `prefers-reduced-motion`** | Enable "Reduce motion" in OS accessibility settings and trigger a boss intro. | Card should appear without slide / zoom / shake animation. A simple fade or instant display is acceptable. |
| 2.10 | **Reduced-motion: any in-game toggle is respected** | If an in-game reduced-motion or "minimal effects" toggle exists, enable it. | Same criteria as 2.9. |
| 2.11 | **Card is legible at 720p** | Resize the browser window to 1280×720 and trigger a boss intro. | No text clipping, overlap, or illegibly small type. |
| 2.12 | **Card is legible at ultrawide (21:9)** | Resize to a 21:9 resolution (e.g. 2560×1080) and trigger a boss intro. | Card remains centred or appropriately anchored; text is not stretched. |
| 2.13 | **Co-op: card displays for all connected players** | Start a 2–4 player co-op session and trigger a boss encounter. | Every player sees the intro card on their own screen. |
| 2.14 | **Co-op: one player skipping does not dismiss others' cards** | In co-op, have one player skip while others wait. | Each client controls its own card dismissal independently. |
| 2.15 | **Co-op: late-join during card** | Have a player join the session while the card is on screen for others. | Late-joining player either sees the card for its remaining duration or enters gameplay cleanly without a stuck/blank card. |
| 2.16 | **Screen reader / assistive tech** | Activate a screen reader (e.g. NVDA, VoiceOver) and trigger the card. | Boss name and any subtitle are announced. Card dismissal is communicated. |
| 2.17 | **Colour-blind safety** | View the card under simulated protanopia, deuteranopia, and tritanopia filters. | Name text remains distinguishable from the background; no information is conveyed by colour alone. |
| 2.18 | **Localisation length stress** | If localisation is in scope, substitute a long boss name (≥ 40 characters). | Text wraps or scales gracefully; no overflow or overlap. |

---

## 3 · Edge Cases to Explore

- **Rapid re-trigger**: defeat conditions or wipe-and-retry that cause the
  intro card to fire twice in quick succession. Verify no visual stacking or
  input lock.
- **Pause during card**: if the game can be paused while the card is visible,
  verify the card timer also pauses and resumes correctly.
- **Alt-tab / focus loss**: minimise or switch tabs during the card and return.
  Card should still be visible (or have auto-dismissed) without graphical
  artefacts.
- **Gamepad disconnect during card**: unplug the active gamepad while the card
  is showing. Verify the card can still be dismissed via keyboard/mouse.

---

## 4 · Transfer Notes for Primary Lane

1. **This checklist is a proposal.** Integrate items into the primary lane's
   test plan only after team review.
2. Items 2.1–2.3 are design-judgement calls — flag for UX review, not just QA
   pass/fail.
3. Reduced-motion checks (2.9–2.10) depend on whether the game currently reads
   `prefers-reduced-motion` or exposes its own toggle — confirm with
   engineering first.
4. Co-op checks (2.13–2.15) require a networked test environment; estimate
   extra setup time.
5. If any check cannot be performed because the feature does not yet exist,
   record it as **"not yet verifiable"** rather than "pass" or "fail".

---

*Document generated as a verification proposal. No claims of current
implementation status are intended.*
