# Quest Journal Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the quest journal UI exists in Veyrmarch.

---

## 1 · Purpose

Ensure the quest journal in the Veyrmarch browser action RPG is readable,
navigable, and spoiler-safe across all supported viewport sizes and player
counts (solo through 4-player co-op). The journal should clearly separate
active quests, completed quests, terrain/mining objectives, and boss-order
progression while remaining legible at every text-scaling level the game
may support.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Active vs. completed distinction** | Open the journal with a mix of active and completed quests. | Active and completed quests should be visually distinct (e.g., colour, icon, or section header) without relying on colour alone. |
| 2.2 | **Tab / section separation** | Navigate between any "Active," "Completed," and "Terrain Objectives" sections (or equivalent). | Each section should be reachable in ≤ 2 interactions; current section should be unambiguously indicated. |
| 2.3 | **Boss-order progression display** | View the journal after defeating zero, some, and all bosses. | The journal should show which bosses have been defeated and indicate that further bosses exist, without revealing names, locations, or order of undefeated bosses. |
| 2.4 | **Spoiler safety — boss names** | Check journal entries at every stage of boss progression. | Names and descriptions of unencountered bosses should not appear anywhere in the journal. |
| 2.5 | **Spoiler safety — terrain hints** | Check terrain objective entries before the relevant terrain is visited. | Objectives for unvisited terrains should be hidden or shown only as a vague count (e.g., "??? — locked"). |
| 2.6 | **Terrain objective clarity** | Open the journal while standing in a terrain zone with active mining/collection objectives. | Each terrain objective should state the target, current progress, and location context in one readable line or card. |
| 2.7 | **Text scaling — smallest** | Set browser or in-game text scale to the smallest supported value. | All journal text should remain legible; no truncation that hides meaning; scroll or pagination should be available if content overflows. |
| 2.8 | **Text scaling — largest** | Set browser or in-game text scale to the largest supported value. | Layout should not break; text should not overlap interactive elements; the journal should remain fully navigable. |
| 2.9 | **Viewport — narrow (≤ 480 px)** | Resize the browser to 480 px wide (or use device emulation). | Journal content should reflow or scroll; no horizontal overflow that hides text. |
| 2.10 | **Viewport — wide (≥ 1920 px)** | View the journal at 1920 px or wider. | Content should remain centred or constrained; line lengths should stay comfortable (≤ ~80 ch for body text). |
| 2.11 | **Co-op quest sync indicator** | In a 2–4 player session, open the journal while another player completes a shared quest step. | The journal should update or flag that new progress is available without requiring a manual refresh. |
| 2.12 | **Co-op personal vs. shared quests** | In a co-op session, compare personal and shared quest entries. | Shared quests should be labelled distinctly from personal quests; party member progress should be visible if designed. |
| 2.13 | **Empty-state journal** | Open the journal before accepting any quests. | A clear empty-state message should appear (not a blank panel or error). |
| 2.14 | **Long quest name / description** | Create or trigger a quest with an unusually long title and description. | Text should wrap or truncate with an accessible overflow mechanism (tooltip, expand); no layout breakage. |
| 2.15 | **Keyboard / gamepad navigation** | Navigate the entire journal without a mouse. | Every section, quest entry, and collapse/expand control should be reachable and operable via keyboard or gamepad. |
| 2.16 | **Screen reader announcement** | Open the journal with a screen reader active. | Section changes, quest status, and progression info should be announced in a logical reading order. |

---

## 3 · Edge Cases

| Edge Case | What to Watch For |
|-----------|-------------------|
| **All bosses defeated** | Progression section should show a clear "complete" state, not an empty list. |
| **Quest accepted then terrain becomes inaccessible** | Journal should indicate the objective is currently unreachable (e.g., terrain locked by event). |
| **Player leaves co-op mid-quest** | Shared quest entries should degrade gracefully to solo status; no orphaned "waiting for party" states. |
| **Rapid quest completion** | Completing several quests in quick succession should not cause missed or duplicate journal updates. |
| **Mixed text directions (if localised)** | If RTL languages are planned, verify journal layout mirrors correctly. |
| **Browser zoom ≠ text scale** | Confirm that browser-level zoom (Ctrl +/−) and any in-game text-scale setting interact without compounding layout issues. |

---

## 4 · Transfer Notes for Primary Lane

1. **No implementation assumptions** — this checklist does not presume any specific UI framework, component library, or data model. Adapt check methods to whatever is actually built.
2. **Boss-order spoiler policy** — the primary lane should define the exact spoiler boundary (e.g., reveal defeated bosses only, or also reveal the *next* boss). Checks 2.3–2.4 depend on that decision.
3. **Text-scale range** — the primary lane should specify the minimum and maximum supported scale factors so checks 2.7–2.8 have concrete values.
4. **Co-op architecture** — checks 2.11–2.12 assume some form of real-time or near-real-time sync; if the journal is snapshot-based, adjust the pass criteria accordingly.
5. **Accessibility tier** — checks 2.15–2.16 target WCAG-adjacent goals; the primary lane should confirm the intended accessibility commitment level.

---

*Checklist version: proposal-draft · Last touched: 2026-12-21*
