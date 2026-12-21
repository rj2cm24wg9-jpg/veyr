# Loading Screen Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.

---

## 1 · Purpose

When a Veyrmarch player transitions between terrain zones, enters a realm,
matchmakes for co-op (up to 4 players), or triggers a boss encounter, a
loading screen may appear. This checklist exists to verify that every such
screen is **legible, informative without spoilers, and accessible** under
the conditions listed below.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Progress indicator is visible** | Trigger each loading transition (zone change, realm entry, co-op matchmaking, boss arena). Observe whether a progress bar, spinner, or percentage is rendered. | A clear progress element is present on every loading screen and updates at least once per second. |
| 2.2 | **Progress indicator communicates meaningful state** | Monitor network/asset logs while loading. Compare reported percentage to actual asset completion. | Displayed progress should correlate with real loading work, not be a fixed animation that loops indefinitely. |
| 2.3 | **Terrain context is shown** | Enter each distinct terrain type (e.g., cave, ridge, quarry). Check that the loading screen names or visually represents the destination terrain. | Destination terrain is identifiable before the transition completes. |
| 2.4 | **Realm context is shown** | Enter different realms. Verify the realm name or emblem appears on the loading screen. | Realm identity is unambiguous; no placeholder text such as "Loading…" alone. |
| 2.5 | **Tips are displayed** | Trigger at least 10 loading screens and record the tip text each time. | At least one gameplay tip is shown per screen; tips rotate or randomise across loads. |
| 2.6 | **Tips contain no spoilers** | Review the full pool of possible tip strings against a spoiler-criteria list (boss names beyond the current realm, late-game mechanics, story beats). | No tip reveals content the player has not yet unlocked or encountered. |
| 2.7 | **Tip text is legible over background art** | Screenshot every loading screen variant. Measure text-to-background contrast. | Contrast ratio meets WCAG 2.1 AA (≥ 4.5 : 1 for normal text, ≥ 3 : 1 for large text). |
| 2.8 | **Reduced-motion behaviour — spinner/animation** | Enable the OS or browser reduced-motion preference (`prefers-reduced-motion: reduce`). Trigger a loading screen. | Spinning, pulsing, or sliding animations are replaced by a static or very subtle alternative (e.g., a plain progress bar fill). |
| 2.9 | **Reduced-motion behaviour — background** | With reduced-motion enabled, verify any parallax, particle, or looping video background on the loading screen. | Background motion stops or is replaced by a static image. |
| 2.10 | **Screen-reader announcement** | Navigate the loading screen with a screen reader (NVDA, VoiceOver, or equivalent). | Progress updates are announced via `aria-live` or equivalent; terrain/realm context is read aloud. |
| 2.11 | **Minimum display time** | On a fast connection / local build, measure how briefly the loading screen can flash. | Screen is shown long enough for the player to read at least the terrain context (proposed minimum ≈ 1.5 s), or is skipped gracefully without a flash. |
| 2.12 | **Co-op waiting state** | In a co-op session, have one player load significantly slower. Observe the faster player's screen. | Faster player sees a clear "waiting for party" state with continued progress context, not a frozen bar. |
| 2.13 | **Colour-blind legibility** | View loading screens through deuteranopia, protanopia, and tritanopia simulation filters. | All meaningful colour distinctions (progress bar fill vs. track, tip text vs. background) remain distinguishable. |
| 2.14 | **Keyboard dismissal** | If any loading screen includes a "press to continue" gate, attempt to dismiss with keyboard only. | The gate is dismissible via Enter or Space without requiring a pointer. |

---

## 3 · Edge Cases

| Edge Case | What to Watch For |
|-----------|-------------------|
| **Extremely long load (> 30 s)** | Verify the progress indicator does not stall or loop misleadingly; consider whether a timeout or retry prompt should appear. |
| **Instant load (cached / local)** | Confirm the screen either displays long enough to avoid a distracting flash or is suppressed entirely. |
| **Player disconnects mid-load** | Check that an error state replaces the loading screen rather than leaving it stuck. |
| **Multiple rapid zone transitions** | Queue several transitions quickly (e.g., entering and immediately exiting a mine). Verify no overlapping or orphaned loading screens. |
| **Tip pool exhaustion** | If the player has seen every tip, verify behaviour — acceptable to repeat, but should not show a blank tip area. |
| **Mixed reduced-motion in co-op** | One player has reduced-motion on, another off. Confirm each client respects its own preference independently. |

---

## 4 · Transfer Notes for Primary Lane

1. **Asset inventory needed** — The primary lane should catalogue every
   loading-screen background, tip string, and animation asset so checks
   2.3–2.6 can be executed against a known list.
2. **Contrast tooling** — Recommend integrating an automated contrast
   check (e.g., axe-core or Lighthouse accessibility audit) into the CI
   pipeline to catch regressions on check 2.7.
3. **Reduced-motion toggle** — If Veyrmarch exposes its own in-game
   accessibility settings, verify those mirror the OS-level
   `prefers-reduced-motion` result and can override it.
4. **Spoiler-criteria list** — A shared definition of what constitutes a
   spoiler should be agreed upon before check 2.6 can be objectively
   evaluated.
5. **Co-op test harness** — Checks 2.12 and the mixed reduced-motion
   edge case require a way to simulate asymmetric load times; flag this
   as a test-infrastructure dependency.

---

*This document is a verification proposal. It should be reviewed,
amended, and approved by the primary lane before any pass/fail
judgements are recorded.*
