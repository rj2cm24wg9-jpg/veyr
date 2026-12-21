# Terrain / Storyline Support — Co-op Session Verification

**Status:** PROPOSAL — not yet reviewed or approved

| Field | Value |
|-------|-------|
| Lane | `aws-lane` |
| Date | 2026-12-21 |
| Type | Co-op Session — Verification Checklist |

---

## 1 Scope

This document defines **constraints and pass/fail verification criteria** for the
terrain, mining, and storyline-support systems in the dark-medieval action RPG.

- **No game code changes** are made by this document.
- It exists solely to give the main implementation lane a clear, testable
  checklist to verify against before merge.
- All criteria are binary pass/fail.

---

## 2 Guiding Constraints

| # | Constraint | Rationale |
|---|-----------|-----------|
| C-1 | The 15-boss progression order is **strictly preserved**. | Core design pillar; any reorder breaks narrative pacing. |
| C-2 | **Stevie remains boss 15** — the final and hardest encounter. | Climax of the storyline must not be displaced. |
| C-3 | All **existing entity/item/terrain IDs** remain unchanged. | Prevents save-file corruption and mod breakage. |
| C-4 | Existing save files **load without migration or error** after changes. | Player trust; no data loss. |
| C-5 | **No filler items** are introduced (cosmetic-only, stat-less, or lore-less entries). | Every item must serve a mechanical or narrative purpose. |
| C-6 | Terrain chunks must not exceed the established **memory-budget ceiling**. | Performance parity on min-spec hardware. |
| C-7 | Mining interactions must respect the **existing input-action map**. | No silent rebinding of player controls. |
| C-8 | Storyline triggers must fire in the **canonical quest-flag order**. | Out-of-order flags can soft-lock progression. |

---

## 3 Boss Order Reference (Canonical)

The following order is **immutable** for verification purposes.

| Slot | Boss | Notes |
|------|------|-------|
| 1 | Boss 1 | Tutorial gate |
| 2 | Boss 2 | |
| 3 | Boss 3 | |
| 4 | Boss 4 | First terrain-gated encounter |
| 5 | Boss 5 | |
| 6 | Boss 6 | Mid-game pivot |
| 7 | Boss 7 | |
| 8 | Boss 8 | Mining unlock prerequisite |
| 9 | Boss 9 | |
| 10 | Boss 10 | |
| 11 | Boss 11 | |
| 12 | Boss 12 | Late-game escalation |
| 13 | Boss 13 | |
| 14 | Boss 14 | Penultimate |
| 15 | **Stevie** | **Final & hardest** |

---

## 4 Verification Checklist

Each item must be marked **PASS** or **FAIL** before the implementation lane
may merge. A single FAIL blocks merge until resolved.

### 4.1 Boss Progression

| # | Check | Pass/Fail |
|---|-------|-----------|
| V-01 | All 15 bosses are present in the build. | ☐ |
| V-02 | Bosses are encountered in exact slot order (1-15) during a clean playthrough. | ☐ |
| V-03 | Stevie is slot 15, has the highest difficulty rating, and is flagged as final boss. | ☐ |
| V-04 | No boss can be reached out of order via terrain or mining shortcuts. | ☐ |

### 4.2 ID and Save Integrity

| # | Check | Pass/Fail |
|---|-------|-----------|
| V-05 | A diff of entity/item/terrain ID tables shows zero changed IDs. | ☐ |
| V-06 | A pre-patch save file loads on the post-patch build without errors. | ☐ |
| V-07 | Loaded save retains player position, inventory, and quest-flag state. | ☐ |
| V-08 | No deprecation warnings or migration prompts appear on load. | ☐ |

### 4.3 Item Quality

| # | Check | Pass/Fail |
|---|-------|-----------|
| V-09 | Every new item has at least one non-zero gameplay stat or a referenced lore entry. | ☐ |
| V-10 | No item exists whose only purpose is to fill an empty slot. | ☐ |
| V-11 | Item count delta is documented and justified in the PR description. | ☐ |

### 4.4 Terrain and Mining

| # | Check | Pass/Fail |
|---|-------|-----------|
| V-12 | Terrain chunk memory usage is at or below the budget ceiling on min-spec. | ☐ |
| V-13 | Mining interactions use only pre-existing input bindings. | ☐ |
| V-14 | Mined resources correspond to items that satisfy V-09. | ☐ |
| V-15 | Terrain transitions do not leave the player in a void or unloaded chunk. | ☐ |

### 4.5 Storyline Triggers

| # | Check | Pass/Fail |
|---|-------|-----------|
| V-16 | Quest flags fire in canonical order during a clean playthrough. | ☐ |
| V-17 | No storyline soft-lock is reachable via normal play. | ☐ |
| V-18 | Dialogue and cutscene references match the current boss/terrain state. | ☐ |

---

## 5 Process Notes

1. **Who runs the checklist** — Any contributor on the co-op session; results
   are committed to this file in a follow-up commit.
2. **When** — After the implementation lane opens its merge PR and before
   approval is granted.
3. **Disputes** — Any FAIL that is contested is escalated to the lane lead for
   `aws-lane` with reproduction steps.
4. **Re-verification** — If the implementation lane pushes fixes, the entire
   checklist is re-run from scratch.

---

## 6 Revision History

| Date | Author | Change |
|------|--------|--------|
| 2026-12-21 | aws-lane | Initial proposal created. |
