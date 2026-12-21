# Chest & Storage Screen Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.
> Intended for the Veyrmarch browser action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Storage screens (chests, crates, mining caches, boss-loot containers, personal inventory vaults) are opened frequently during terrain traversal and after boss encounters. Players need to:

- instantly identify *which* container they are looking at,
- read capacity and item-count information without squinting,
- distinguish shared co-op storage from personal storage at a glance,
- do all of the above on small or narrow browser viewports.

This checklist proposes the minimum legibility checks before the feature can be considered shippable.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Container name visible** | Open every container type (chest, crate, cache, vault). Read the title bar or header. | Name or icon uniquely identifies the container type without scrolling. |
| 2 | **Container location / owner label** | In co-op (2–4 players), open a shared chest and a personal chest side by side if possible. | Each header should show whether the container is shared or personal, plus the owning player name when personal. |
| 3 | **Capacity readout format** | Fill a container partially, then fully. Observe the capacity indicator. | A clear "X / Y" or equivalent ratio is displayed; full state should be visually distinct (colour or icon change). |
| 4 | **Item count per stack** | Place a stackable item (e.g., ore) in a slot. Vary quantities: 1, mid-range, max stack. | Count numeral is readable at every quantity length and does not overflow the slot boundary. |
| 5 | **Single-item (non-stackable) display** | Place a unique / non-stackable item (e.g., boss drop). | No count numeral is shown, or "1" is shown consistently — whichever convention is chosen. |
| 6 | **Empty-slot clarity** | Open a container with many empty slots. | Empty slots are visually distinct from occupied ones; they should not be confused with loading placeholders. |
| 7 | **Shared vs personal colour / badge** | In a 4-player co-op session, open shared storage and each player's personal storage. | A colour code, icon badge, or label differentiates shared from personal containers without relying on colour alone (accessibility). |
| 8 | **Small viewport — 360 px width** | Resize browser to 360 × 640. Open the largest container available. | All slot contents, counts, and capacity readout remain legible. Horizontal scrolling is not required. |
| 9 | **Small viewport — 768 px width** | Resize browser to 768 × 1024. Open storage. | Layout should not collapse into an unusable state; grid should reflow or scale gracefully. |
| 10 | **Landscape mobile viewport** | Resize to 640 × 360 (landscape). Open storage. | Header and at least one row of slots are visible without scrolling; capacity readout is not clipped. |
| 11 | **Font size minimum** | Inspect rendered font size of item counts and capacity text. | No text smaller than 12 px (or project-agreed minimum) after scaling. |
| 12 | **Contrast ratio** | Check item-count text against slot background, and capacity text against panel background. | Meets WCAG AA (4.5:1 for normal text, 3:1 for large text). |
| 13 | **Overflow item name** | Place an item whose name is very long (20+ characters). Hover or tap. | Name is truncated with ellipsis in the slot; full name appears in a tooltip or detail pane. |
| 14 | **Rapid open / close** | Open and close a container repeatedly (10× in quick succession). | No rendering artefacts, phantom counts, or layout shifts persist after closing. |
| 15 | **Boss-loot container timing** | Defeat a boss in co-op. Observe the loot container that spawns. | Container header identifies it as boss loot; shared/personal rules are clear before anyone transfers items. |

---

## 3 · Edge Cases to Verify

- **Full container transfer attempt** — try to move an item into an already-full container. Verify the capacity readout does not desync and an informative message appears.
- **Simultaneous co-op access** — two players open the same shared chest at the same time. Verify item counts update live and no phantom slots appear.
- **Zero-item container** — open a container that has been completely emptied. Verify it does not auto-close or show stale data.
- **Browser zoom 150 %+** — at 150 % and 200 % browser zoom on a 1920 × 1080 window, verify layout and text remain usable.
- **Screen reader pass** — tab through the storage screen with a screen reader active. Verify slot contents, counts, and capacity are announced in a logical order.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed alongside the inventory-management feature spec once one exists.
2. Any agreed-upon minimum font sizes or colour-coding conventions should be recorded in the project style guide before verification begins.
3. Co-op shared-vs-personal distinction may depend on network-layer ownership data — coordinate with the multiplayer sync lane.
4. Small-viewport thresholds (360 px, 768 px) are proposals; adjust to match the project's supported device matrix.
5. If container types beyond chest / crate / cache / vault are added later, re-run checks 1, 2, and 7 for each new type.

---

*End of checklist.*
