# W02 Destructible Chunks — Reviewer Acceptance Checklist

**Status:** PROPOSAL
**Sprint:** W02 — Terrain Destructible Chunks
**Role:** Support doc for Devin (primary implementer)
**Scope:** Reviewer checklist for the Devin W02 branch

---

## 1. Purpose

This document gives reviewers a concrete, pass/fail checklist to evaluate
Devin's W02 branch before merge. It covers the five critical areas for
destructible chunk terrain: visual seams, collision integrity, persistence,
straight-down digging, and performance on mobile and desktop. The goal is
to catch regressions early and keep the terrain-first queue on track.

---

## 2. Scope

### In Scope

- Reviewer-facing acceptance criteria for the W02 branch.
- Seam, collision, persistence, digging, and perf checks.
- Manual test steps any reviewer can follow in-browser.
- Performance measurement methodology (mobile and desktop).

### Out of Scope

- Core engine architecture or chunk meshing algorithm design.
- Art direction, lighting, or shader review.
- Networking, multiplayer sync, or server-side validation.
- Automated CI pipeline setup (separate task).

---

## 3. Acceptance Checklist

### 3.1 Visual Seams

| #   | Check | Pass |
|-----|-------|------|
| S-1 | Walk the player across 8+ chunk boundaries on flat terrain. No visible gaps or z-fighting between adjacent chunks. | ☐ |
| S-2 | Destroy a block on a chunk edge. Neighboring chunk face renders flush with no sub-pixel gap. | ☐ |
| S-3 | Destroy blocks on both sides of a chunk boundary simultaneously. Seam remains invisible. | ☐ |
| S-4 | Zoom camera to maximum close-up on a chunk border. No texture misalignment or UV offset. | ☐ |

### 3.2 Collision Integrity

| #   | Check | Pass |
|-----|-------|------|
| C-1 | Player cannot fall through terrain at chunk boundaries while walking. | ☐ |
| C-2 | After destroying a surface block, the collision mesh updates within the same frame (or next frame). Player stands on the newly exposed block. | ☐ |
| C-3 | Destroy a block beneath the player. Player falls exactly one block height and lands on the block below. | ☐ |
| C-4 | Rapid sequential destruction (5+ blocks in < 2 s). Collision stays consistent — no clipping through remaining blocks. | ☐ |
| C-5 | Player cannot walk into the interior of an intact chunk from any angle. | ☐ |

### 3.3 Persistence

| #   | Check | Pass |
|-----|-------|------|
| P-1 | Destroy 10+ blocks, reload the page. All destroyed blocks remain destroyed. | ☐ |
| P-2 | Destroy blocks across 3+ different chunks, reload. Each chunk restores its correct modified state. | ☐ |
| P-3 | Clear local storage / IndexedDB, reload. Terrain resets to pristine generated state with no errors in console. | ☐ |
| P-4 | Corrupt the persistence payload (manual edit). Game handles gracefully — falls back to regeneration or shows a clear error, no silent data loss. | ☐ |

### 3.4 Straight-Down Digging

| #   | Check | Pass |
|-----|-------|------|
| D-1 | Player can dig a 1×1 shaft straight down for at least 16 blocks without getting stuck. | ☐ |
| D-2 | Camera remains usable inside a narrow vertical shaft (no wild clipping). | ☐ |
| D-3 | Collision walls on all four sides of the shaft are solid — player cannot clip sideways into adjacent blocks. | ☐ |
| D-4 | Digging down across a chunk's vertical boundary works seamlessly — no pause, no missed block, no duplicate destruction. | ☐ |

### 3.5 Performance Measurement

| #   | Check | Pass |
|-----|-------|------|
| PF-1 | **Desktop (Chrome latest):** Maintain ≥ 55 FPS with 4 chunks loaded and no active destruction. Record avg/min FPS over 30 s. | ☐ |
| PF-2 | **Desktop:** During rapid destruction (10 blocks / 3 s), frame time spike stays below 33 ms (no drop below 30 FPS). | ☐ |
| PF-3 | **Mobile (Android Chrome, mid-tier device):** Maintain ≥ 30 FPS with 4 chunks loaded, idle. Record avg/min FPS over 30 s. | ☐ |
| PF-4 | **Mobile:** Single block destruction does not cause a frame time spike above 50 ms. | ☐ |
| PF-5 | No monotonic memory growth after 50+ destroy/reload cycles (check JS heap in DevTools). | ☐ |
| PF-6 | Reviewer records device, browser version, and FPS numbers in the PR comment. | ☐ |

---

## 4. How to Measure Performance

1. Open the game in Chrome DevTools → Performance tab.
2. Start recording, play for 30 s (idle), stop. Note average FPS.
3. Start recording, destroy 10 blocks rapidly, stop. Note min FPS and max frame time.
4. For memory: take a heap snapshot, destroy 50 blocks, take another snapshot. Compare retained size.
5. On mobile, use Chrome remote debugging via `chrome://inspect`.

---

## 5. Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Seam fixes regress performance (extra geometry stitching). | FPS drop on mobile. | Perf checks PF-3/PF-4 gate the merge. |
| Persistence format changes mid-sprint. | Saved worlds break on reload. | P-3/P-4 verify graceful fallback. |
| Collision update lag under rapid input. | Player clips through terrain. | C-4 specifically stress-tests this. |
| Mobile GPU variance. | Passes on one device, fails on another. | PF-6 requires device info; test on at least 2 devices if possible. |

---

## 6. Handoff Notes for Devin Session

- **Branch naming:** `w02/destructible-chunks` — all work lands here.
- **Self-check before PR:** Run through sections 3.1–3.5 yourself. Mark each box. Include a screenshot of any seam boundary and your FPS recording in the PR description.
- **Persistence key:** Document the storage key name and schema version in a short comment at the top of the persistence module so reviewers can find it.
- **Known gaps:** If any check cannot pass yet (e.g., mobile device unavailable), note it explicitly in the PR as a follow-up item — do not silently skip.
- **Merge criteria:** All ☐ boxes in sections 3.1–3.4 must be checked. Section 3.5 must have recorded numbers even if thresholds are narrowly missed — reviewer discretion applies for minor perf misses with a documented plan.

---

*End of checklist.*
