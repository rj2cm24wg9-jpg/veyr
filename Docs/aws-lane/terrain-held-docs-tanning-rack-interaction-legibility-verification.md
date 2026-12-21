# Tanning Rack Interaction Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are phrased as things to verify once the tanning rack UI is available
> for testing in the Veyrmarch browser action RPG (terrain/mining/boss gameplay,
> co-op up to 4 players).

---

## 1 · Purpose

The tanning rack is a crafting station where players cure hides and raw
materials into usable leather or treated components. Because Veyrmarch supports
co-op sessions of up to four players sharing the same world stations, the
interaction panel must be legible under several constraints:

- The station must clearly identify itself so players do not confuse it with
  visually similar stations (e.g. drying rack, forge).
- Curing progress must be perceivable without relying on colour alone
  (accessibility).
- Hide and material requirements must be readable before committing resources.
- In co-op, each player's queued jobs must be visually distinct from other
  players' jobs.

This checklist covers those four areas and their edge cases.

---

## 2 · Verification Checks

### 2.1 Station Identity Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Station name label is present | Open the interaction panel and inspect the header area. | A text label reading the station name (e.g. "Tanning Rack") should be visible without hovering. |
| 2 | Label is not truncated at minimum supported resolution | Resize the browser to the smallest supported viewport and reopen the panel. | Full station name remains readable; no ellipsis or overflow clipping. |
| 3 | Screen-reader / assistive-text announcement | Activate the panel with a screen reader enabled. | The station type should be announced as part of the focus event. |
| 4 | Station icon or glyph differs from other stations | Place a tanning rack adjacent to every other craftable station and compare icons. | The tanning rack icon should be visually distinct in silhouette, not only in colour. |

### 2.2 Curing Progress Indication (Without Colour Alone)

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | Progress bar includes a non-colour indicator | Start a curing job and observe the progress element. | A numeric percentage, fill pattern, or tick marks should accompany any colour fill. |
| 6 | Greyscale legibility | Apply a CSS greyscale filter (or use OS colour-blind simulation) and watch a job progress. | The current progress amount should still be determinable. |
| 7 | Completion state is distinguishable | Let a job finish and compare the completed state to an in-progress state under greyscale. | Completed jobs should show a distinct icon, label change, or pattern — not just a colour swap. |
| 8 | Progress value is exposed to assistive tech | Inspect the progress element's ARIA attributes (e.g. `aria-valuenow`). | Value should update as curing advances. |

### 2.3 Hide / Material Requirement Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 9 | Requirements list appears before job start | Select a recipe but do not confirm; inspect the panel. | All required hides and materials should be listed with quantities. |
| 10 | Insufficient materials are flagged | Attempt to queue a job when inventory lacks a required material. | The deficient material should be marked (text label, icon, or both) — not colour alone. |
| 11 | Quantity text is readable at default font size | Read material counts without zooming. | Numbers should meet a minimum contrast ratio of 4.5 : 1 against their background. |
| 12 | Tooltip or detail expand for uncommon materials | Hover or focus on a material entry that has special properties. | A tooltip or inline expansion should describe the material; no information locked behind colour coding only. |

### 2.4 Co-op Queue Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 13 | Each player's jobs are labelled with a player identifier | In a 2–4 player session, queue jobs from multiple players and inspect the queue list. | Each entry should display the owning player's name or icon tag. |
| 14 | Player identifiers are distinguishable without colour | View the queue under greyscale simulation. | Player ownership should be determinable via name text, unique pattern, or positional grouping. |
| 15 | Own jobs vs. others' jobs are visually grouped or sorted | Queue several jobs from different players. | The local player's jobs should be easy to locate (e.g. sorted to top, or grouped under a heading). |
| 16 | Queue updates in real time for all clients | Have Player B add a job while Player A has the panel open. | Player A's panel should reflect the new entry within a reasonable refresh interval. |
| 17 | Cancel action is restricted to own jobs | Attempt to cancel another player's queued job. | The cancel control should be absent or disabled for jobs owned by other players. |

---

## 3 · Edge Cases to Verify

| Edge Case | What to Look For |
|-----------|-----------------|
| Panel opened while station is already full (max queue) | A clear message should indicate the queue is full; the player should not be able to silently fail to queue. |
| Two players open the same rack simultaneously | Both panels should reflect the shared queue; no ghost entries or desyncs after one player queues a job. |
| Job completes while panel is closed | On reopening, the completed job should appear in a "ready to collect" state, not vanish silently. |
| Very long material or hide name | Text should wrap or truncate with a tooltip — no layout breakage. |
| Rapid queue/cancel toggling | No duplicate entries or negative queue counts should result. |
| Single-player session | Co-op queue column or player-tag area should either hide gracefully or show only the solo player without visual clutter. |

---

## 4 · Transfer Notes for Primary Lane

1. **This document is a proposal.** Treat every check as "to be verified," not
   as a description of current behaviour.
2. Checks 5–8 (progress without colour alone) align with WCAG 1.4.1
   (Use of Colour) intent; confirm the project's target conformance level
   before marking pass/fail.
3. Co-op queue checks (13–17) assume a shared-station model; if the design
   changes to per-player stations, retire checks 15–17 and replace with
   per-station ownership verification.
4. Edge-case list is not exhaustive — extend as new station mechanics are
   introduced (e.g. fuel requirements, seasonal curing modifiers).
5. All checks should be re-run after any UI refactor that touches the
   crafting-station panel component.

---

*Checklist version: proposal-draft · Last updated: 2026-12-21*
