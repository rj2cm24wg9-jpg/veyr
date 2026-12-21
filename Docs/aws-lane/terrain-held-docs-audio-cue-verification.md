# Terrain / Storyline Support - Audio Cue Verification

**Status:** PROPOSAL — not yet reviewed or approved

| Field | Value |
|-------|-------|
| Lane | `aws-lane` |
| Date | 2026-12-21 |
| Type | Verification & Constraints (no game-code changes) |

---

## 1 · Scope

This document defines **pass / fail criteria** for audio-cue integration
within the terrain, mining, and storyline-support systems of the
dark-medieval action RPG.

It is a **constraints-and-checklist companion** to the main implementation
lane. It does **not** contain or propose game-code changes.

---

## 2 · Hard Constraints

All items below are **mandatory**. A single violation fails the review.

### 2.1 Boss Ordering

| # | Boss | Notes |
|---|------|-------|
| 1 | Boss 1 | First encounter |
| 2 | Boss 2 | |
| 3 | Boss 3 | |
| 4 | Boss 4 | |
| 5 | Boss 5 | |
| 6 | Boss 6 | |
| 7 | Boss 7 | |
| 8 | Boss 8 | |
| 9 | Boss 9 | |
| 10 | Boss 10 | |
| 11 | Boss 11 | |
| 12 | Boss 12 | |
| 13 | Boss 13 | |
| 14 | Boss 14 | |
| 15 | **Stevie** | Final boss — hardest encounter |

- The strict 15-boss order **must** be preserved.
- Stevie is always boss 15, always final, always hardest.
- Audio cues must not reorder, skip, or duplicate any boss encounter.

### 2.2 ID & Save Integrity

- All existing entity / asset / event IDs **must** remain unchanged.
- Existing save files **must** load without error or data loss after
  audio-cue integration.
- No ID remapping, renumbering, or deprecation is permitted.

### 2.3 No Filler Items

- Audio-cue work **must not** introduce placeholder, stub, or filler
  items into any loot table, inventory, or reward pool.
- Every item referenced by an audio cue must already exist in the
  approved item registry.

---

## 3 · Audio-Cue Verification Checklist

Each row is an independent pass / fail gate.

| # | Check | Pass | Fail |
|---|-------|------|------|
| A1 | Every terrain-transition trigger fires exactly one audio cue | ☐ | ☐ |
| A2 | Mining-start and mining-complete each have a distinct cue | ☐ | ☐ |
| A3 | Storyline beat cues play in correct narrative order | ☐ | ☐ |
| A4 | Boss-entrance cue matches the correct boss (1-15, Stevie last) | ☐ | ☐ |
| A5 | Boss-defeat cue matches the correct boss | ☐ | ☐ |
| A6 | No audio cue plays during a loading screen or pause state | ☐ | ☐ |
| A7 | Overlapping cues respect priority and do not clip or stack | ☐ | ☐ |
| A8 | Volume and attenuation follow the project audio-mix profile | ☐ | ☐ |
| A9 | Cues degrade gracefully when audio hardware is unavailable | ☐ | ☐ |
| A10 | All cue asset files are present in the build and correctly referenced | ☐ | ☐ |

---

## 4 · Regression Gates

| # | Check | Pass | Fail |
|---|-------|------|------|
| R1 | Full 15-boss playthrough completes with no audio errors | ☐ | ☐ |
| R2 | Save created before audio-cue integration loads cleanly | ☐ | ☐ |
| R3 | Save created after integration loads on a build without the patch | ☐ | ☐ |
| R4 | No new items appear in any loot table or inventory | ☐ | ☐ |
| R5 | Entity and asset IDs unchanged (diff against baseline manifest) | ☐ | ☐ |
| R6 | Terrain traversal performance within ±2 % of baseline frame budget | ☐ | ☐ |

---

## 5 · Review & Sign-Off

| Role | Name | Date | Result |
|------|------|------|--------|
| Audio Lead | | | ☐ Pass / ☐ Fail |
| Gameplay Lead | | | ☐ Pass / ☐ Fail |
| QA Lead | | | ☐ Pass / ☐ Fail |
| Lane Owner (`aws-lane`) | | | ☐ Pass / ☐ Fail |

All four sign-offs required before merge to main integration branch.

---

## 6 · Revision History

| Date | Author | Change |
|------|--------|--------|
| 2026-12-21 | aws-lane | Initial proposal created |

---

*End of document.*
