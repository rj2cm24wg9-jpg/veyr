# Camera Field-of-View Options — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things to *verify*, not things that exist today.
> Treat every item as an open question until proven in-engine.

---

## 1 · Purpose

Veyrmarch is a browser-based action RPG featuring terrain traversal, mining,
boss encounters, and co-op for up to 4 players. Camera field-of-view (FOV)
settings directly affect playability, comfort, and competitive fairness.

This checklist covers four concern areas:

1. **FOV range** — are the minimum and maximum values sensible for a browser game?
2. **First / third person consistency** — does the FOV setting behave predictably across camera modes?
3. **Motion-sickness mitigation** — do defaults and options reduce discomfort risk?
4. **Co-op fairness** — can one player's FOV choice create an unfair advantage?

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| **FOV Range** | | | |
| 1 | A user-facing FOV slider or numeric input should exist in the settings UI | Open settings menu; look for FOV control | Control is present and labelled clearly |
| 2 | Minimum FOV should be no lower than ~60° horizontal | Set slider to minimum; read displayed value | Value ≥ 60° |
| 3 | Maximum FOV should be no higher than ~120° horizontal | Set slider to maximum; read displayed value | Value ≤ 120° |
| 4 | Default FOV should sit in a comfortable mid-range (e.g., ~80°–90°) | Reset settings to default; read FOV value | Value is within 75°–95° |
| 5 | FOV value should persist across page reloads and sessions | Change FOV, reload browser, reopen game | Stored value matches what was set |
| 6 | FOV changes should apply in real time (no restart required) | Adjust slider while in-game | Viewport updates immediately |
| **First / Third Person Consistency** | | | |
| 7 | If both camera modes exist, the FOV setting should apply to each | Switch modes with same FOV value; compare feel | No jarring jump in visible area beyond expected mode difference |
| 8 | Switching camera mode should not reset FOV to default | Set non-default FOV, switch mode | FOV value unchanged in settings |
| 9 | HUD elements should remain usable at both FOV extremes in both modes | Set min and max FOV; check HUD overlap/clipping | All HUD elements fully visible and interactive |
| **Motion-Sickness Mitigation** | | | |
| 10 | Camera bob / shake during mining or movement should be toggleable | Look for "camera shake" or "screen effects" toggle | Toggle exists and disabling it removes bob |
| 11 | Rapid FOV transitions (e.g., sprint zoom) should be smooth, not instant | Trigger any sprint or ability that alters FOV | Transition duration ≥ 150 ms with easing |
| 12 | A "reduced motion" or equivalent accessibility option should be considered | Check accessibility / display settings | Option present or documented as planned |
| 13 | Default settings should favour comfort over spectacle | Verify defaults with a fresh profile | Defaults avoid extreme FOV, heavy bob, fast transitions |
| **Co-op Fairness** | | | |
| 14 | Higher FOV should not reveal hidden enemies or loot before intended range | In co-op, set one client to max FOV; compare enemy pop-in | Game-critical entities appear at same logical distance regardless of FOV |
| 15 | FOV should not affect hit-box or targeting calculations | Fire projectile at target edge-of-screen at min and max FOV | Hit registration is identical |
| 16 | If FOV is clamped for fairness, the clamp should be documented to players | Check tooltip or help text on FOV control | Clamp reason stated if range is restricted |
| 17 | All 4 co-op players can independently set FOV without desyncs | 4-player session, each with different FOV | No network errors, rubber-banding, or visual corruption |

---

## 3 · Edge Cases to Investigate

- **Ultra-wide / non-standard aspect ratios**: Verify FOV behaves correctly
  when the browser window is extremely wide or narrow. Horizontal FOV should
  scale; vertical FOV should not collapse to an unusable angle.
- **Browser zoom (Ctrl +/−)**: Confirm that browser-level zoom does not
  compound with in-game FOV, producing distortion or UI breakage.
- **Alt-tab / focus loss during FOV transition**: If the tab loses focus
  mid-transition, the FOV should settle to the target value, not freeze
  mid-lerp.
- **Mining close-up camera**: If mining triggers a special camera angle,
  returning to gameplay should restore the player's chosen FOV exactly.
- **Boss arenas with forced camera**: Any cinematic or arena camera override
  should revert cleanly to the player's FOV setting afterward.
- **Spectator mode (if any)**: Spectators may need an independent FOV;
  verify it does not leak into the active player's session.

---

## 4 · Transfer Notes for Primary Lane

1. **No implementation is assumed.** Every row in the table is a question to
   answer during or after implementation, not a requirement that has been met.
2. **Priority suggestion:** Start with checks 1–6 (basic range/persistence),
   then 14–15 (fairness), then comfort items.
3. **Metrics to capture:** If telemetry is available, record the distribution
   of chosen FOV values during playtests to inform default tuning.
4. **Coordinate with UI lane:** FOV control placement, labelling, and
   accessibility markup should be reviewed by the UI/UX track.
5. **Re-verify after engine or renderer changes** — FOV math can silently
   break when the projection matrix pipeline is modified.

---

*Document generated as a proposal for the Veyrmarch terrain-held-docs camera
lane. Not authoritative until reviewed and accepted by the primary lane owner.*
