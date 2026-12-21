# Realm Join Flow — Legibility Verification Checklist

> **STATUS: PROPOSAL — nothing below is claimed as implemented.**
> This document describes checks to *verify* realm-join legibility once the
> feature is ready for review. Treat every item as an open question until
> confirmed by hands-on testing.

---

## 1 · Purpose

Veyrmarch supports cooperative play for up to 4 players (terrain traversal,
mining, boss encounters). Before a session begins, players must either
**receive an invite** or **enter a join code** to reach the host's realm.

This checklist covers the legibility and usability of that join flow:

- Can players read and act on every piece of information the UI presents?
- Are error states clear enough to self-correct without external help?
- Does the flow work equally well with keyboard/mouse and gamepad?

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Join-code font size & contrast** | Display the join code on the smallest supported resolution. Screenshot and measure contrast ratio. | Code text should meet WCAG AA contrast (≥ 4.5 : 1) and be legible without zooming. |
| 2 | **Join-code character disambiguation** | Generate codes that include easily confused glyphs (0/O, 1/I/l, 8/B). | The chosen typeface or character set should make every glyph visually distinct, or confusable characters should be excluded from the code alphabet. |
| 3 | **Code entry field — input feedback** | Type a code character by character. | Each character should appear immediately; the active field should have a visible cursor or highlight. |
| 4 | **Code entry — paste support** | Paste a full code from the clipboard (if browser context allows). | The field should accept the pasted value and advance to the confirm step. |
| 5 | **Invite link / deep-link arrival** | Open an invite reference while the game client is already running and while it is not. | In both cases the player should land on a confirmation screen that names the host's realm before joining. |
| 6 | **Player-count readout — visibility** | With 1, 2, 3, and 4 players connected, inspect the lobby or realm HUD. | Current player count and maximum (e.g., "2 / 4") should be visible without opening a submenu. |
| 7 | **Player-count readout — live update** | Have a player join and leave while observing the count. | The count should update within a reasonable frame window (verify no stale numbers persist). |
| 8 | **Realm-full feedback** | Attempt to join a realm that already has 4 players. | A clear message should explain the realm is full; the player should not be silently dropped. |
| 9 | **Invalid code error** | Enter a code that does not match any active realm. | An inline error message should appear near the input field, not only as a transient toast. |
| 10 | **Expired code error** | Enter a code whose TTL has elapsed (if codes expire). | The error should distinguish "expired" from "invalid" so the player knows to request a new code. |
| 11 | **Network timeout error** | Simulate high latency or disconnection during the join handshake. | A timeout message should appear with an option to retry; the UI should not freeze or hang. |
| 12 | **Host-disconnected error** | Have the host close the session while a player is mid-join. | The joining player should receive a message indicating the realm is no longer available. |
| 13 | **Controller navigation — code entry** | Using a gamepad, navigate to the code field, enter a code, and confirm. | Every step should be reachable without mouse/keyboard; focused element should have a visible highlight ring. |
| 14 | **Controller navigation — error dismissal** | Trigger an error state and dismiss or retry using only the gamepad. | The dismiss/retry button should receive focus automatically or be one d-pad press away. |
| 15 | **Keyboard-only navigation** | Tab through the entire join flow using only keyboard. | Focus order should be logical (code field → confirm → cancel). No focus traps. |
| 16 | **Screen-reader hint text** | Inspect ARIA labels or equivalent on the code field and status readouts. | Assistive technology should announce the field purpose, current player count, and any error messages. |
| 17 | **Locale / long-string resilience** | Switch to a locale with longer translated strings (if i18n is planned). | Labels and error messages should not overflow or clip their containers. |

---

## 3 · Edge Cases to Explore

- **Rapid re-join**: Player leaves and immediately re-enters the same code.
  Verify the count increments/decrements correctly and no ghost slot remains.
- **Duplicate join attempt**: Player submits the same code twice in quick
  succession. Verify no duplicate session or error loop is created.
- **Code entry mid-boss**: If the join UI can be opened during active
  gameplay, verify it pauses or overlays without disrupting the game state
  for the joining player.
- **Mixed input switching**: Player starts entering the code with a keyboard,
  then grabs a controller (or vice-versa). Verify focus and input mode
  transition cleanly.
- **Minimum and maximum code length**: If the code length is variable,
  verify the field enforces bounds and communicates them.

---

## 4 · Transfer Notes for Primary Lane

1. **This checklist is not a test plan.** Convert each row into concrete test
   cases with reproducible steps once the join-flow implementation is
   available.
2. **Resolution & device matrix**: Decide which browsers, screen sizes, and
   gamepad models are in scope before running these checks.
3. **Accessibility depth**: Row 16 is a starting point. A full accessibility
   audit may warrant its own document.
4. **Metrics**: Consider logging join-attempt outcomes (success, error type,
   retry count) to surface legibility problems from real sessions later.
5. **Owner**: Assign a single reviewer to sign off each row; mark date of
   verification and build/commit reference when complete.

---

*End of checklist.*
