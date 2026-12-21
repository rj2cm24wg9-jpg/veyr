# Swimming Interaction Legibility — Verification Checklist

> **PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once swimming interactions reach a testable
> state in the Veyrmarch browser action RPG (terrain/mining/boss gameplay,
> co-op up to 4 players).

---

## 1 · Purpose

Swimming zones introduce legibility risks that do not exist on dry terrain:

- The player needs an unambiguous prompt before entering or exiting water so
  accidental transitions do not interrupt combat or mining.
- Breath and stamina must be readable by players who cannot rely on colour
  perception alone (colour-vision deficiency, high-glare screens).
- Depth should be communicated numerically or symbolically so the player can
  judge risk before diving.
- In co-op sessions (up to 4 players) each nearby swimmer must remain visually
  distinct even when overlapping in a small body of water.

This checklist is scoped to **legibility only** — it does not cover swimming
physics, damage models, or loot behaviour underwater.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Enter-water prompt appears** | Walk a character to a water boundary and stop at the edge. | A prompt (text, icon, or both) should appear before the character enters the water. No silent auto-transition. |
| 2.2 | **Enter-water prompt is dismissable** | Receive the prompt, then move away from the edge without confirming. | Character remains on dry land; prompt disappears within a reasonable time or on movement. |
| 2.3 | **Exit-water prompt appears** | Swim to a shoreline or climbable edge. | A prompt should appear offering to leave the water, symmetric with the enter prompt. |
| 2.4 | **Prompt legibility at all UI scales** | Resize the browser to the smallest supported viewport and trigger both prompts. | Prompt text/icon remains fully readable and does not overlap other HUD elements. |
| 2.5 | **Breath indicator uses a non-colour channel** | Observe the breath gauge while submerged. | Gauge communicates remaining breath via at least one channel besides hue (e.g., bar length, numeric %, pattern fill, icon change, or animation). |
| 2.6 | **Stamina indicator uses a non-colour channel** | Swim until stamina is partially depleted. | Same criterion as 2.5 applied to the stamina gauge. |
| 2.7 | **Critical-breath warning is multimodal** | Let breath drop below roughly 20 %. | Warning should include at least two of: visual flash/pulse, text alert, audio cue, or gamepad rumble. |
| 2.8 | **Depth readout is visible** | Dive to varying depths. | A numeric or symbolic depth indicator should be present on the HUD while the character is submerged. |
| 2.9 | **Depth readout updates in real time** | Ascend and descend continuously. | Readout value changes smoothly or in small discrete steps with no perceptible lag. |
| 2.10 | **Co-op: own character is distinguishable** | Start a 2–4 player co-op session; cluster all swimmers together. | The local player's character should have a persistent visual distinction (outline, nametag, marker) from other players. |
| 2.11 | **Co-op: other players are mutually distinguishable** | Same clustered scenario; observe the remote players. | Each remote player should be individually identifiable (unique colour **plus** shape/icon/label — not colour alone). |
| 2.12 | **Co-op: distinction persists at depth** | Repeat 2.10–2.11 while all players are fully submerged. | Distinction markers should not be hidden or washed out by underwater post-processing. |
| 2.13 | **Co-op: nametags readable over water tint** | Check nametag contrast against the underwater colour overlay. | Text contrast ratio should meet a minimum legibility standard against the darkest expected water tint. |
| 2.14 | **Keyboard-only prompt interaction** | Trigger enter/exit prompts using only keyboard input (no mouse/touch). | Prompts can be confirmed or dismissed via keyboard alone. |
| 2.15 | **Gamepad prompt interaction** | Repeat 2.14 with a gamepad. | Prompts can be confirmed or dismissed via gamepad alone. |
| 2.16 | **Screen-reader hint for prompts** | Trigger prompts with a screen reader active (or inspect ARIA attributes). | Prompt element should expose an accessible name and role so assistive technology can announce it. |

---

## 3 · Edge Cases to Explore

| Edge Case | Why It Matters |
|-----------|----------------|
| Rapid boundary crossing (running back and forth across shoreline) | Prompt spam could obscure the HUD or cause input-lock. Verify debounce or cooldown behaviour. |
| Entering water while in a mining or boss-fight animation | Transition prompt should not interrupt a locked animation; verify queuing or suppression. |
| Breath runs out exactly as exit prompt is confirmed | Race condition — character should not drown during the exit transition. |
| Two players occupy the same tile at maximum depth | Verify that depth readout and player distinction both remain legible simultaneously. |
| Browser tab loses focus while submerged | On regaining focus, breath/stamina gauges and depth readout should resync without a full reload. |
| Minimum-spec device / low-FPS scenario | Gauges and prompts should degrade gracefully (no invisible frames) when the render budget is tight. |
| Water volume with zero depth (puddle/cosmetic) | Should not trigger swimming prompts or breath gauge at all. |

---

## 4 · Transfer Notes for the Primary Lane

1. **This checklist is a proposal.** Adapt check criteria to match actual HUD
   designs once they are specified.
2. Checks 2.5–2.7 are accessibility-critical. If any fail, flag them as
   blockers before wider playtesting.
3. Co-op distinction checks (2.10–2.13) should be repeated every time the
   underwater post-processing shader changes.
4. Depth readout format (metric, abstract units, symbolic tiers) is a design
   decision — this checklist only verifies that *some* readout exists and
   updates correctly.
5. If swimming is gated behind a progression unlock, note the unlock
   prerequisite so testers can reach water content efficiently.
6. All pass criteria assume default settings. If a future accessibility or
   display settings menu is added, re-run relevant checks at each non-default
   combination.

---

*End of checklist.*
