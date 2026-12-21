# Damage Direction Indicators — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of fact.
> Game: **Veyrmarch** (browser action RPG — terrain/mining/boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Players need clear, immediate feedback about the direction damage is coming from,
especially when the source is off-screen, during boss telegraph wind-ups, and
under colour-vision deficiency (CVD) conditions. This checklist covers the three
sub-topics and their intersections so QA can confirm each indicator behaves as
intended across solo and co-op sessions.

---

## 2 · Verification Checks

### 2.1 Off-Screen Attacker Cues

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Directional vignette appears when damage originates off-screen | Take damage from an enemy positioned outside the viewport in each cardinal and diagonal direction | A screen-edge vignette or wedge element appears on the side closest to the attacker |
| 2 | Indicator tracks attacker position in real time | Kite so the attacker circles the player while off-screen | The indicator smoothly follows the attacker's relative bearing |
| 3 | Multiple simultaneous off-screen sources are distinguishable | Aggro 3+ enemies from different off-screen directions | Each source produces its own indicator; indicators do not merge or overlap illegibly |
| 4 | Indicator fades after threat ends | Kill or de-aggro the off-screen attacker | Indicator fades within a reasonable window after the last damage tick |
| 5 | Co-op: indicators are per-client | In a 2–4 player session, confirm each client only sees indicators for damage to their own character | No cross-player indicator bleed |

### 2.2 Boss Telegraphs

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 6 | Wind-up telegraph is visible before every boss damaging attack | Observe each boss attack pattern and note whether a telegraph precedes it | Every damaging attack has a visible telegraph with enough lead time to react |
| 7 | Telegraph shape matches the actual hit zone | Stand at the boundary of the telegraph area | Damage is received inside the shape and not received outside it (within a small tolerance) |
| 8 | Telegraphs render correctly when boss is partially off-screen | Position camera so the boss is at the viewport edge during an attack | Telegraph extends correctly; no clipping or missing segments |
| 9 | Overlapping telegraphs remain readable | Trigger two or more boss attacks that overlap spatially | Each telegraph is independently distinguishable |
| 10 | Co-op telegraph sync | All 4 players observe the same boss telegraph timing | Telegraphs appear and resolve within acceptable sync tolerance across clients |

### 2.3 Colour-Vision Safe Alternatives

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 11 | Indicators use a secondary channel beyond hue alone | Inspect each indicator type for shape, pattern, animation, or icon differentiation | No indicator relies solely on colour to convey its meaning |
| 12 | Protanopia simulation pass | Enable a protanopia simulation filter and repeat checks 1–10 | All indicators remain distinguishable |
| 13 | Deuteranopia simulation pass | Enable a deuteranopia simulation filter and repeat checks 1–10 | All indicators remain distinguishable |
| 14 | Tritanopia simulation pass | Enable a tritanopia simulation filter and repeat checks 1–10 | All indicators remain distinguishable |
| 15 | High-contrast / monochrome pass | Force greyscale rendering and repeat checks 1–10 | All indicators remain distinguishable via shape, motion, or pattern |
| 16 | If a CVD-specific option exists, toggling it does not break default mode | Toggle any colour-vision option on then off | Default-mode indicators return to normal appearance with no artefacts |

---

## 3 · Edge Cases

- **Terrain occlusion**: Verify indicators still appear when the attacker is behind a tall terrain feature or inside a mine shaft wall.
- **Rapid source switching**: Damage from source A stops and source B starts on the opposite side within one frame — confirm the indicator repositions without ghosting.
- **Zoom / resolution extremes**: Test at minimum and maximum supported browser zoom levels and at both 720p and 4K resolution.
- **Low-framerate conditions**: Throttle to ≤20 FPS and confirm telegraph timing and directional cues remain accurate (not skipped).
- **Player invulnerability states**: If the player is in an invulnerable state (e.g., dodge roll), verify whether indicators are suppressed or still shown, and document which behaviour is intended.
- **Mining phase transitions**: Confirm that entering or exiting a mining interaction does not leave stale damage indicators on screen.
- **Browser tab visibility**: Backgrounding and restoring the tab mid-boss-fight should not duplicate or orphan indicators.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check numbers and pass criteria once the actual indicator implementation is available for review.
2. Checks 12–15 assume access to an OS-level or browser-level colour-vision simulation tool; document which tool and version is used.
3. Co-op checks (5, 10) require a minimum of two clients; ideally test at the full 4-player cap.
4. Any settings names referenced above (e.g., "colour-vision option") are hypothetical — replace with real setting identifiers once known.
5. File edge-case bugs under a shared tag so they can be triaged alongside the core indicator work.

---

*Checklist version: draft-1 · Last updated: 2026-12-21*
