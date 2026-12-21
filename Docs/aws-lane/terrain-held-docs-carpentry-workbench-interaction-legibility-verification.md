# Carpentry Workbench Interaction Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the carpentry workbench UI is available
> for testing in the Veyrmarch browser action RPG (terrain / mining / boss
> gameplay, co-op up to 4 players).

---

## 1 · Purpose

This checklist covers the legibility of the carpentry workbench interaction
panel. The goal is to ensure that every player — including those relying on
screen readers, high-contrast modes, or non-colour cues — can:

- confirm which station they have opened (station identity readout),
- track build progress without depending on colour alone,
- read timber and material requirements before committing resources,
- distinguish their own queue position from other players' in co-op.

All checks should be run in at least two browsers (one Chromium-based, one
Firefox) at 1× and 2× display scale.

---

## 2 · Verification Checks

### 2.1 Station Identity Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Panel title names the station | Open a carpentry workbench; read the panel header. | Header text explicitly contains "Carpentry Workbench" (or the station's placed name if renaming is supported). |
| 2 | Screen-reader announcement | Open the workbench with a screen reader active (NVDA or VoiceOver). | The station type and any unique label are announced on panel open without extra navigation. |
| 3 | Gamepad / keyboard focus | Open the workbench using keyboard or gamepad confirm. | Focus lands on the panel header or first interactive element; station name is reachable by reverse-tab. |
| 4 | Multiple stations in range | Place two workbenches adjacent; interact with each in turn. | Each panel shows the correct identity; no stale name from the previous station persists. |

### 2.2 Build Progress Indication Without Colour Alone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | Progress bar has a non-colour cue | Start a build; observe the progress indicator. | At least one additional cue exists beyond hue change (e.g., fill pattern, numeric percentage, or animated texture). |
| 6 | Greyscale legibility | Apply a CSS/OS greyscale filter; watch a build in progress. | Progress amount is still distinguishable at 0 %, ~50 %, and 100 %. |
| 7 | Textual percentage or fraction | Inspect the progress area. | A machine-readable and visible text value (e.g., "3 / 8 sec" or "42 %") accompanies the bar. |
| 8 | Completion state is distinct | Let a build finish. | The completed state differs from in-progress by more than colour (icon swap, label change, or sound cue). |
| 9 | Screen-reader progress updates | Run a build with a screen reader active. | Progress changes are exposed via `aria-valuenow` or equivalent live-region updates at reasonable intervals. |

### 2.3 Timber Requirement Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 10 | Requirements listed before build starts | Select a recipe but do not confirm. | All required timber types and quantities are visible in the panel. |
| 11 | Inventory comparison | View a recipe when inventory is partially sufficient. | Each line shows required amount vs. held amount (or a clear "have / need" indicator). |
| 12 | Insufficient stock signalling | View a recipe with zero of a required timber. | The shortfall is communicated by icon **and** text, not colour alone. |
| 13 | Tooltip or detail expand | Hover or focus a timber requirement line. | A tooltip (or inline expansion) names the timber type unambiguously (no icon-only identification). |
| 14 | Screen-reader requirement list | Navigate the requirement list with a screen reader. | Each requirement reads as e.g., "Oak Plank: 3 required, 1 held — insufficient". |

### 2.4 Co-op Queue Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 15 | Own queue entry is labelled | In a 2+ player session, queue a build; inspect the queue list. | The local player's entry carries a "You" tag or equivalent textual marker, not just a colour highlight. |
| 16 | Other players' entries are attributed | Read other entries in the queue. | Each entry shows the queuing player's name or alias. |
| 17 | Queue order is numbered or sequenced | View a queue with 3+ entries. | Entries display an explicit position number or ordered list markup. |
| 18 | Queue updates in real time | Have another player add or cancel a build. | The list updates within a reasonable frame window; no stale ghost entries remain. |
| 19 | Empty queue state | Cancel all builds so the queue is empty. | A clear "Queue empty" (or equivalent) message appears rather than a blank area. |
| 20 | Screen-reader queue navigation | Tab through the queue with a screen reader. | Each entry's position, owner, recipe name, and status are announced. |

---

## 3 · Edge Cases to Verify

- **Solo session**: Queue section should either hide gracefully or show only
  the local player's entries without co-op chrome.
- **Full 4-player queue**: Verify scrolling or pagination does not clip entry
  text or position numbers.
- **Rapid re-open**: Close and reopen the workbench mid-build; progress and
  queue should restore without visual glitch.
- **Network latency (co-op)**: Simulate high ping; confirm progress bar does
  not jump backwards or display negative values.
- **Recipe with zero timber cost**: If any recipe requires no timber, the
  requirement section should show a clear "No materials required" line rather
  than an empty container.
- **Browser zoom 200 %**: All text, bars, and queue entries should remain
  readable and not overlap at double zoom.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist is a **proposal only**. Attach it to the workbench UI task
   for QA to execute once a testable build is available.
2. Checks 2, 9, 14, and 20 require a screen reader — coordinate with
   accessibility QA or document self-test steps.
3. Any failures should be filed referencing the check number (e.g.,
   "CWIL-Check-12") for traceability.
4. After all checks pass, mark this document as **VERIFIED** with the build
   hash and date, then move it out of the proposal stage.
