# Network Status Indicator Legibility — Verification Checklist

> **PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify, not statements of existing behaviour.
> Game context: *Veyrmarch*, a browser-based action RPG (terrain traversal,
> mining, boss encounters) with co-op support for up to 4 players.

---

## 1 · Purpose

Players need to understand their connection state at a glance during
fast-paced terrain, mining, and boss gameplay without relying on colour
alone and without confusing host status with guest status. This checklist
covers four areas:

1. **Connection state readout** — is the current state obvious?
2. **Latency indication without colour alone** — is the signal accessible?
3. **Co-op host versus guest distinction** — can every player tell their role?
4. **Reconnect prompt clarity** — is the recovery path unambiguous?

Use this document to plan and execute a verification pass once the
relevant UI is ready for review.

---

## 2 · Verification Checks

### 2.1 Connection State Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | A visible indicator should show the current connection state (e.g. connected, degraded, disconnected). | Open a co-op session and observe the HUD. | Indicator is present and updates within 2 seconds of a real state change. |
| 2 | Each distinct state should be distinguishable without reading a tooltip. | View the indicator at default UI scale from a normal viewing distance. | States are separable by icon shape or label text, not only by colour. |
| 3 | The indicator should remain legible over every terrain biome background. | Move through each biome type while connected. | No biome causes the indicator to blend into the background. |
| 4 | Screen readers or DOM semantics should expose the state if accessibility markup is present. | Inspect the element or use a screen reader. | An appropriate aria-live region or equivalent conveys changes. |

### 2.2 Latency Indication Without Colour Alone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | Latency level should be conveyed by at least one non-colour channel (icon, label, pattern, or numeric value). | Simulate varied latency and observe the indicator. | A colour-blind user can distinguish at least three latency bands. |
| 6 | If bars or arcs are used, filled versus empty segments should differ in shape or pattern, not only hue. | Screenshot the indicator and convert to greyscale. | Bands remain distinguishable in greyscale. |
| 7 | Numeric ping or descriptive text (e.g. "Good", "Poor") should be available on demand. | Hover, tap, or expand the indicator. | A concrete value or word appears within one interaction. |
| 8 | Latency changes during a boss encounter should not obstruct gameplay-critical UI. | Trigger latency spikes during a boss fight. | Indicator updates without overlapping health, cooldown, or input prompts. |

### 2.3 Co-op Host Versus Guest Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 9 | The local player's role (host or guest) should be stated explicitly somewhere on screen. | Start a session as host, then as guest, and compare. | A text label or uniquely shaped badge identifies the role. |
| 10 | In the player list or party frame, host and guest entries should be visually distinct. | Open the party UI with 2–4 players. | Host entry carries a differentiator beyond colour (icon, prefix, or border style). |
| 11 | Role distinction should survive a host-migration event if such a feature exists. | Force a host migration (e.g. original host disconnects). | New host's indicator updates; former host reverts to guest or disconnected. |
| 12 | Role labels should be legible at minimum supported resolution. | Set the browser to the smallest supported viewport. | Labels are not truncated or overlapping. |

### 2.4 Reconnect Prompt Clarity

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 13 | On disconnect, a prompt should appear within a reasonable time. | Kill the network connection mid-session. | Prompt appears within 5 seconds of detected disconnect. |
| 14 | The prompt should state what happened and offer an explicit action (e.g. "Retry" button). | Read the prompt text after triggering a disconnect. | Message names the problem; at least one actionable button is present. |
| 15 | The prompt should not block the ability to return to a menu or quit. | Look for a secondary dismiss or menu option on the prompt. | Player can choose to abandon reconnection without force-closing the tab. |
| 16 | During reconnection attempts, progress or attempt count should be visible. | Watch the prompt while the network remains down. | A spinner, attempt counter, or elapsed timer is shown. |
| 17 | After successful reconnect, the prompt should dismiss and the game state should resume. | Restore the network and wait. | Prompt disappears; gameplay resumes without requiring manual navigation. |
| 18 | If reconnection fails permanently, the message should say so and offer a clear next step. | Leave the network down past any timeout. | Final message distinguishes itself from the "still trying" state. |

---

## 3 · Edge Cases to Verify

- **Solo play**: network indicator should either hide gracefully or show a
  benign "offline / local" state — it should not display an error.
- **Four-player session with mixed latency**: each player's latency
  representation should be independent; one player's poor connection must
  not visually contaminate another's indicator.
- **Tab backgrounding / focus loss**: verify the indicator refreshes
  correctly when the browser tab regains focus.
- **Mid-mining or mid-boss disconnect**: ensure the reconnect prompt does
  not consume keyboard or pointer input that would cause the character to
  act unexpectedly upon reconnection.
- **Rapid connect / disconnect toggling**: indicator should not flicker
  between states faster than a player can read; debounce or hold the
  worst state briefly.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check details once the
   actual indicator design is available.
2. Pass criteria assume reasonable defaults (e.g. "within 2 seconds");
   adjust thresholds to match agreed-upon requirements.
3. Checks 5–7 (colour independence) align with WCAG non-colour contrast
   guidance — reference the project's own accessibility targets for
   binding thresholds.
4. If host migration is not planned, mark check 11 as N/A rather than
   removing it, so the decision is recorded.
5. File any failures as issues tagged with both **network-ui** and
   **accessibility** so they surface in both lanes.

---

*End of checklist.*
