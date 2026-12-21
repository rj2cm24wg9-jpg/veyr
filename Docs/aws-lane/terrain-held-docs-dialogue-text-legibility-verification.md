# Dialogue & Quest Text Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.
> Game: **Veyrmarch** (browser action RPG — terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Ensure that every piece of dialogue and quest text in Veyrmarch is readable,
correctly attributed, and controllable by the player across the full range of
supported browsers, viewport sizes, and co-op scenarios. This checklist covers:

- Line length and wrapping
- Text scaling and responsive sizing
- Speaker identification and portrait/label clarity
- Skip, fast-forward, and replay behaviour

---

## 2 · Verification Checks

### 2.1 Line Length & Wrapping

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| L-1 | Maximum line length feels comfortable to read | Open a dialogue with a long sentence at 1920 × 1080. Measure the text container width. | Text container should not exceed ~75 characters per line (verify intended cap). |
| L-2 | Text wraps without horizontal overflow | Resize the browser to the minimum supported width. Trigger every quest-giver dialogue. | No horizontal scrollbar appears; no text is clipped or hidden. |
| L-3 | Word-break behaviour on long tokens | Enter or trigger a dialogue containing a very long item name or player name. | The word breaks gracefully (hyphenation or wrap) without breaking the dialogue box layout. |
| L-4 | CJK / extended-Latin line breaks (if localised) | Switch to each supported locale and open the same dialogue. | Lines break at appropriate points for the language; no mid-character splits. |

### 2.2 Text Scaling & Responsive Sizing

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| S-1 | Browser zoom 50 %–200 % | Set browser zoom to 50 %, 100 %, 150 %, and 200 %. Open a dialogue. | Text remains inside its container, is not truncated, and stays legible at every level. |
| S-2 | OS / browser font-size override | Set the browser's minimum font size to 24 px. Open a quest log entry. | Layout adapts; no overlapping elements or cut-off text. |
| S-3 | Small-viewport scaling | Open the game at 360 × 640 (mobile-equivalent). Trigger a dialogue. | Font size should still be readable (verify minimum size target). Dialogue box should not cover critical gameplay UI. |
| S-4 | Ultra-wide viewport | Open at 3440 × 1440. Trigger a dialogue. | Dialogue box does not stretch to full width; line length remains comfortable. |

### 2.3 Speaker Identification

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| I-1 | Speaker name label is visible | Open dialogues with NPCs, bosses, and co-op players. | Every dialogue bubble or box clearly shows the speaker's name. |
| I-2 | Speaker portrait or icon (if present) | Same as above. | Portrait matches the speaking character and is not a placeholder. |
| I-3 | Co-op multi-speaker clarity | In a 4-player session, trigger a dialogue that involves callouts from multiple players or NPCs. | Each message is unambiguously attributed; colours or labels distinguish speakers. |
| I-4 | Narrator / system text distinction | Trigger a system hint or narrator line alongside NPC dialogue. | System text is visually distinct (style, colour, or placement) from character dialogue. |
| I-5 | Name overflow | Use the maximum-length player name in co-op. Trigger a dialogue where that name appears as speaker. | Name does not overflow the label area or overlap other UI. |

### 2.4 Skip & Replay Behaviour

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| R-1 | Skip single line | Press the expected skip input during a typewriter-style line. | The full line appears instantly without skipping to the next line. |
| R-2 | Skip entire dialogue | Press the expected skip-all input during a multi-line dialogue. | All remaining lines are skipped; any quest-state update still fires correctly. |
| R-3 | Replay last dialogue | After closing a dialogue, use the expected replay mechanism (quest log, NPC re-interact, etc.). | The same dialogue is viewable again with identical text and speaker info. |
| R-4 | Skip during boss intro | Trigger a boss intro cinematic dialogue and skip it. | Gameplay resumes correctly; boss health bar and arena boundaries are active. |
| R-5 | Co-op skip synchronisation | In a co-op session, have one player skip while another is still reading. | Verify intended behaviour — does skip apply per-player or require majority/all? Document finding. |
| R-6 | Auto-advance (if present) | Enable any auto-advance or "auto-play" text option. Let dialogue play through. | Lines advance at a readable pace; long lines get proportionally more time. |
| R-7 | Keyboard, mouse, and gamepad skip | Attempt skip with each supported input method. | Skip works identically regardless of input device. |

---

## 3 · Edge Cases to Investigate

- **Empty dialogue string**: What happens if a dialogue entry has no text body? Verify no empty box is shown or that a fallback is displayed.
- **Extremely short dialogue** (single word): Confirm the dialogue box does not collapse to an awkward size.
- **Rapid NPC re-interaction**: Close and immediately re-open the same NPC dialogue. Verify no duplicate or stale state.
- **Dialogue triggered during mining / boss phase**: If dialogue can fire while gameplay is active, verify text is still legible against terrain and particle effects (contrast, background scrim).
- **Network latency in co-op**: Simulate high latency (≥ 300 ms). Confirm dialogue sequencing and speaker labels remain correct for all connected players.

---

## 4 · Transfer Notes for Primary Lane

1. **No settings are assumed to exist.** If a text-size or auto-advance option is found, note its location and range for the primary lane's settings audit.
2. **Record actual character-per-line counts** at each tested resolution so the primary lane can set or confirm a design target.
3. **Screenshot every failure** with browser, viewport size, and zoom level annotated.
4. **Co-op skip policy** (per-player vs. group) should be escalated to design if not already documented.
5. Findings from this checklist feed into the primary lane's accessibility and localisation-readiness reviews.

---

*End of checklist.*
