# Objective Tracker Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are phrased as things to verify once the objective tracker is built.
> Game: *Veyrmarch* (browser action RPG — terrain/mining/boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

The objective tracker is the persistent HUD element that tells a player what to do next.
This checklist verifies that it remains **legible, spoiler-safe, and useful** across the
full range of Veyrmarch play contexts: solo quest steps, terrain mining objectives,
boss-order hints, and co-op party states.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 2.1 | **Quest-step text is readable at default UI scale** | Open the tracker with a multi-step quest active; read each line without zooming the browser. | Every line is fully legible at 1920×1080 and 1366×768 viewports. |
| 2.2 | **Long quest-step text wraps or truncates gracefully** | Trigger a quest step whose description exceeds the tracker's expected max width. | Text wraps to a second line or truncates with an ellipsis; no overflow outside the tracker panel. |
| 2.3 | **Terrain objective entries distinguish objective type** | Activate at least two different terrain objectives (e.g., mining node, excavation zone). | Each entry shows a distinguishable icon or label so the player can tell types apart at a glance. |
| 2.4 | **Boss-order hints appear without spoiling boss identity** | Progress to a point where the next boss encounter is hinted. | The tracker shows a vague directional or thematic hint (e.g., "a tremor to the north") — never the boss name or explicit mechanics. |
| 2.5 | **Boss-order hint updates after a boss is defeated** | Defeat the hinted boss and check the tracker. | The hint line is removed or replaced by the next hint within one game tick or screen transition. |
| 2.6 | **Text scales with browser zoom (100 %–200 %)** | Zoom the browser to 100 %, 125 %, 150 %, and 200 % while the tracker is visible. | Tracker text scales proportionally; no clipping, overlap, or loss of content at any tested level. |
| 2.7 | **Text scales with any in-game text-size setting (if provided)** | If a text-size or UI-scale option exists, cycle through every available value. | All tracker text respects the setting; line spacing and panel size adjust accordingly. |
| 2.8 | **Contrast meets WCAG AA for normal text** | Sample foreground/background colour pairs used by the tracker. | Contrast ratio ≥ 4.5 : 1 for body text, ≥ 3 : 1 for large text or icons. |
| 2.9 | **Tracker is legible over varied terrain backgrounds** | Walk through bright snow, dark cave, and high-saturation biome with the tracker open. | Text remains readable in every biome without manual adjustment. |
| 2.10 | **Co-op: each player sees their own objective state** | In a 2–4 player session, have players on different quest steps. | Each client's tracker reflects that player's personal progress, not another player's. |
| 2.11 | **Co-op: shared objectives show consistent progress** | Start a shared terrain objective in co-op. | All party members' trackers update to the same completion count/state within one second. |
| 2.12 | **Tracker entry ordering is deterministic** | Log out and back in; compare tracker order before and after. | Order is identical for the same set of active objectives. |
| 2.13 | **Empty-state display when no objectives are active** | Complete or abandon all objectives. | Tracker either hides cleanly or shows a brief "No active objectives" message — no broken/empty box. |
| 2.14 | **Maximum simultaneous entries** | Activate the maximum expected number of concurrent objectives. | All entries are reachable (scrollable or paginated); none are hidden without indication. |
| 2.15 | **Objective completion feedback** | Complete a quest step while watching the tracker. | The completed entry animates out or visually marks as done before removal; no abrupt pop. |

---

## 3 · Edge Cases to Verify

- **Minimum viewport**: verify tracker layout at 1024×600 (smallest supported target, if applicable).
- **Right-to-left / long-glyph locales**: if localisation is planned, check that tracker width and
  wrapping still hold with longer translated strings or RTL text direction.
- **Rapid objective churn**: complete several objectives in quick succession (e.g., chain-mining)
  and confirm the tracker does not flicker, duplicate, or drop entries.
- **Mid-session resolution change**: resize the browser window while the tracker is visible and
  confirm it reflows without requiring a reload.
- **Screen-reader announcement** (stretch): if accessibility narration is planned, verify that
  new tracker entries are announced to assistive technology in a non-disruptive way.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Adapt check IDs and pass criteria once the tracker's
   data model and UI component are defined.
2. Checks 2.4 and 2.5 depend on the boss-hint design; revisit wording once the spoiler-policy
   for boss encounters is finalised.
3. Co-op checks (2.10, 2.11) require a networked test harness with at least two clients.
4. Contrast check (2.8) should be run with an automated tool against the actual rendered colours,
   not just design-token values.
5. If a UI-scale setting is not planned, remove check 2.7 and note the decision.

---

*Last updated: 2026-12-21 — proposal draft, pre-implementation.*
