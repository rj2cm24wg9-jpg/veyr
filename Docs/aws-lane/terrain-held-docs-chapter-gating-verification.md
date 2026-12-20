# Terrain Held-Docs Chapter Gating Verification

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a proposal only. It describes a verification checklist and
> supporting tables for ensuring that AWS-held documentation in Veyrmarch
> respects chapter gating, boss-order progression, and quest prerequisites.
> No implementation details are prescribed. Devin owns all implementation;
> this spec exists solely as a docs-side reference. Do not act on this
> document until it has been formally approved.

---

## 1. Purpose

Held docs are AWS-hosted reference materials (lore entries, crafting schemas,
terrain-mining guides, material catalogues) that players unlock as they
progress through Veyrmarch's 15-boss storyline. This checklist ensures:

- No document is accessible before the player has defeated the gating boss.
- Quest-prerequisite flags are validated before any doc is served.
- Material and item IDs referenced in docs match the canonical save schema.
- Contradictions between doc content and the live boss-order are caught.

---

## 2. Canonical Boss Order (15 Bosses)

All gating references in held docs MUST use this order. Stevie is always
final and hardest.

| Order | Boss ID         | Chapter | Gate Label        |
|------:|-----------------|--------:|-------------------|
|     1 | BOSS_HOLLOW_KNG |       1 | Hollow King       |
|     2 | BOSS_ROTWOOD    |       2 | Rotwood Sentinel  |
|     3 | BOSS_IRONVEIL   |       3 | Ironveil Warden   |
|     4 | BOSS_ASHCALLER  |       4 | Ashcaller         |
|     5 | BOSS_DREDGEMAW  |       5 | Dredgemaw         |
|     6 | BOSS_PALE_SEER  |       6 | Pale Seer         |
|     7 | BOSS_GORETHANE  |       7 | Gorethane         |
|     8 | BOSS_CINDERLICH |       8 | Cinderlich        |
|     9 | BOSS_MURKVANE   |       9 | Murkvane          |
|    10 | BOSS_THORNWYRM  |      10 | Thornwyrm         |
|    11 | BOSS_DUSKFORGE  |      11 | Duskforge Tyrant  |
|    12 | BOSS_VOIDMANTL  |      12 | Voidmantle        |
|    13 | BOSS_RUINARCH   |      13 | Ruinarch          |
|    14 | BOSS_GRAVETIDR  |      14 | Gravetide Regent  |
|    15 | BOSS_STEVIE     |      15 | Stevie (Final)    |

---

## 3. Chapter-Gating Rules

1. A held doc tagged with `gate_chapter: N` MUST NOT be retrievable until
   the boss at order position N has a `defeated: true` flag in the player's
   save.
2. Docs with no `gate_chapter` tag default to Chapter 1 gating (post
   Hollow King).
3. A doc MUST NEVER reference materials, items, or terrain types whose own
   gate chapter is higher than the doc's gate chapter.

---

## 4. Quest-Prerequisite Flag Matrix

Some docs additionally require quest-completion flags. Verify each row
before marking a doc as accessible.

| Doc Category              | Gate Chapter | Required Quest Flag          |
|---------------------------|-------------:|------------------------------|
| Basic Mining Guide        |            1 | QUEST_FIRST_PICKAXE          |
| Ore Refinement Schema     |            3 | QUEST_IRONVEIL_FORGE_LIT     |
| Deep-Vein Terrain Map     |            5 | QUEST_DREDGEMAW_LAIR_FOUND   |
| Spectral Material Index   |            6 | QUEST_SEER_VISION_COMPLETE   |
| Advanced Demolition Guide |            8 | QUEST_CINDERLICH_PYRE_DOUSED |
| Void-Touched Ore Catalog  |           12 | QUEST_VOIDMANTLE_SEAL_BROKEN |
| Endgame Terrain Compendium|           15 | QUEST_STEVIE_DEFEATED        |

---

## 5. Verification Checklist

Run every item below when docs are added or updated. Mark pass (✓) or
fail (✗) and record the offending doc ID on failure.

### 5.1 Gate-Order Integrity

| #  | Check                                                        | P/F | Notes |
|----|--------------------------------------------------------------|-----|-------|
| G1 | Every held doc has a valid `gate_chapter` between 1 and 15.  |     |       |
| G2 | `gate_chapter` value maps to a boss in the canonical table.  |     |       |
| G3 | No doc is served when the gating boss is still undefeated.   |     |       |
| G4 | Docs gated to Chapter 15 are inaccessible until Stevie falls.|     |       |
| G5 | Removing a boss-defeated flag re-hides all gated docs above. |     |       |

### 5.2 Material / Item ID Preservation

| #  | Check                                                        | P/F | Notes |
|----|--------------------------------------------------------------|-----|-------|
| M1 | All item IDs in doc text exist in the canonical item table.   |     |       |
| M2 | All material IDs in doc text exist in the canonical mat table.|     |       |
| M3 | No doc references an item/material gated to a later chapter.  |     |       |
| M4 | Save-file item IDs are never renamed or aliased in doc text.  |     |       |

### 5.3 Save Compatibility

| #  | Check                                                        | P/F | Notes |
|----|--------------------------------------------------------------|-----|-------|
| S1 | Existing saves with partial boss progress see correct subset. |     |       |
| S2 | A fresh save (no bosses defeated) sees zero held docs.        |     |       |
| S3 | A completed save (all 15 bosses) sees the full doc set.       |     |       |
| S4 | Downgrading a save (boss flag reverted) hides the gated docs. |     |       |

### 5.4 Contradiction Detection

| #  | Check                                                        | P/F | Notes |
|----|--------------------------------------------------------------|-----|-------|
| C1 | No doc claims a boss is optional when it is a required gate.  |     |       |
| C2 | No doc lists bosses in an order different from the canonical. |     |       |
| C3 | No doc describes Stevie as anything other than final/hardest. |     |       |
| C4 | No doc references a chapter number that exceeds 15.           |     |       |
| C5 | No two docs for the same topic give conflicting gate chapters.|     |       |

---

## 6. Flagging & Resolution Process

1. **Flag**: Any checklist failure is logged with the doc ID, check number,
   and a short description of the violation.
2. **Triage**: Contradictions (C-series) are treated as blocking; gate and
   material issues (G/M-series) are high priority; save issues (S-series)
   are medium priority.
3. **Fix**: The docs author corrects the held doc. No game-code changes are
   made in this lane.
4. **Re-verify**: The full checklist is re-run after the fix. The doc is not
   published until all checks pass.

---

## 7. Example Violation Report

| Field         | Value                                              |
|---------------|----------------------------------------------------|
| Doc ID        | HDOC_VOID_ORE_042                                  |
| Check Failed  | M3                                                 |
| Description   | Doc references MAT_RUINITE (Chapter 13) but doc is gated to Chapter 12. |
| Resolution    | Raise doc gate to Chapter 13 or remove the MAT_RUINITE reference. |
| Status        | Open                                               |

---

## 8. Maintenance Notes

- When a new boss is inserted into the order (unlikely; the 15-boss roster
  is considered locked), every `gate_chapter` value at or above the insertion
  point must be re-evaluated.
- Stevie (BOSS_STEVIE, Chapter 15) must always remain the final and hardest
  boss. Any doc that implies otherwise is an automatic C3 failure.
- Item and material IDs must never be invented for documentation purposes.
  Only IDs present in the canonical game data are permitted.

---

*End of proposal.*
