# Alchemy Station Interaction Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things *to verify* once the relevant UI is available for review.

---

## Purpose

Alchemy stations in Veyrmarch are shared interactive objects that up to four
co-op players may approach simultaneously. This checklist covers the legibility
of their interaction UI across four areas:

1. **Station identity readout** — can the player confirm *which* station they
   are interacting with?
2. **Brewing progress indication** — is progress communicated without relying
   on colour alone?
3. **Ingredient requirement readout** — are required and missing ingredients
   clearly presented?
4. **Co-op queue distinction** — when multiple players queue actions at the
   same station, can each player distinguish their own queue entry?

The checklist is intended for manual QA and for guiding automated accessibility
snapshots once the UI is testable in-browser.

---

## Checks

### A — Station Identity Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| A1 | Station name is exposed to screen readers | Focus or hover the station; inspect the accessible name via browser dev tools or screen reader output. | A non-empty, unique station name is announced (e.g. "Moonfire Alembic"). |
| A2 | Station name is visible in the interaction panel header | Open the interaction panel for each distinct station type. | Header text matches the station's intended name and is not truncated at the minimum supported viewport (1024 × 768). |
| A3 | Station tier or variant is distinguishable without colour alone | Compare two stations of different tiers side-by-side. | Difference is conveyed by label text, icon shape, or pattern — not solely by hue. |
| A4 | Focused station is identifiable when multiple stations are adjacent | Place two stations within one screen and tab or click between them. | The interaction panel clearly updates or indicates which station is active. |

### B — Brewing Progress Indication

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| B1 | Progress bar has a text or numeric percentage readout | Start a brew and observe the progress element. | A visible percentage or "X / Y seconds" label accompanies the bar. |
| B2 | Progress bar uses a non-colour differentiator | View the progress bar in a greyscale screenshot or with a colour-blindness simulator. | Fill region is distinguishable from the empty region by pattern, border, or luminance contrast (≥ 3 : 1). |
| B3 | Completion state is announced | Allow a brew to finish while the panel is open. | A visible status change (text such as "Complete") appears and is exposed as a live region or equivalent to assistive tech. |
| B4 | Interrupted or failed brew is distinguishable from in-progress | Trigger an interruption (e.g. player moves out of range). | Status text changes to indicate interruption; the bar does not simply freeze without explanation. |
| B5 | Progress is readable at minimum UI scale | Set the browser to 150 % zoom or use the smallest supported HUD scale. | Numeric readout and bar remain legible and unclipped. |

### C — Ingredient Requirement Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| C1 | Each ingredient row shows name, required quantity, and held quantity | Open a recipe that requires at least two ingredients. | All three data points are visible per row without tooltip-only disclosure. |
| C2 | Insufficient ingredients are flagged with icon or text, not colour alone | View the panel with one ingredient short while using a colour-blindness simulator. | A warning icon, strikethrough, or explicit "Missing" label is present in addition to any red highlight. |
| C3 | Ingredient names are readable by screen readers | Navigate the ingredient list with keyboard only. | Each ingredient's name, required count, and held count are announced in a logical order. |
| C4 | Long ingredient names do not overflow | Verify with the longest known ingredient string (or a test string ≥ 30 characters). | Text wraps or truncates with an accessible tooltip; no horizontal overflow or overlap. |
| C5 | Empty-inventory state is clear | Open the station with zero qualifying ingredients in inventory. | A message such as "No ingredients available" is shown rather than a blank list. |

### D — Co-op Queue Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| D1 | Local player's queue entry is visually distinct | In a 2+ player session, queue brews from two players at the same station. | The local player's entry has a highlight, "You" label, or equivalent marker. |
| D2 | Queue position is communicated as text | Inspect the queue list. | Each entry shows an ordinal position (e.g. "1st", "2nd") or the list order is explicitly labelled. |
| D3 | Other players' entries show a player identifier | Observe a remote player's queue entry. | The entry displays a player name or icon distinguishable from the local player's. |
| D4 | Queue updates are non-disruptive | While viewing the queue, have another player add or cancel an entry. | The list updates without focus loss or layout jump that hides the local player's entry. |
| D5 | Full-queue state is communicated | Attempt to queue when the station's queue is at capacity (if a cap exists). | A descriptive message is shown (e.g. "Queue full — try again shortly") rather than a silent rejection. |
| D6 | Queue distinction does not rely on colour alone | View the queue in greyscale. | Local vs. remote entries remain distinguishable by label, icon shape, or border style. |

---

## Edge Cases to Verify

- **Solo play**: Queue distinction UI should degrade gracefully — no empty
  "other players" section or confusing "1 of 1" display.
- **Four-player maximum**: With all four players queued, verify no entries are
  clipped or pushed off-screen.
- **Station accessed during boss encounter**: If interaction is blocked, the
  reason should be stated in text, not implied by a greyed-out icon alone.
- **Rapid sequential brews**: Starting a new brew immediately after completion
  should reset progress indication cleanly without residual "Complete" state.
- **Network latency in co-op**: Simulated high-latency (≥ 200 ms) should not
  cause queue entries to flicker or temporarily show incorrect ownership.

---

## Transfer Notes for Primary Lane

1. This checklist does **not** prescribe specific UI designs — it defines
   *what to verify* so the primary lane can choose implementations freely.
2. Checks reference WCAG 2.1 AA principles (non-colour indicators, text
   alternatives, reflow) as guiding intent, not as a formal compliance claim.
3. Any automated snapshot tests derived from this checklist should be tagged
   `alchemy-station-legibility` for traceability.
4. If station interaction UI is redesigned after this checklist is accepted,
   re-run all checks — especially the co-op queue section, which is most
   sensitive to layout changes.
5. File location follows the existing `Docs/aws-lane/` convention for
   terrain-held documentation artefacts.
