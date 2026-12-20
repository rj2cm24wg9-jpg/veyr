# Terrain Integration Readiness Checklist — AWS Held Docs Waves 16–30

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a supporting specification for the Veyrmarch terrain
> system. It covers integration-readiness gates that must be satisfied
> before each wave of held AWS terrain documentation (waves 16–30) is
> merged. No implementation or game code is prescribed here; Devin owns
> all implementation. This checklist is docs-only and requires sign-off
> before any PR in the range is un-frozen.

---

## 1. Sequencing Rules

| Rule | Detail |
|------|--------|
| **Merge gate** | No wave 16–30 PR may merge until PR 164 has merged to `main`. |
| **Sequential order** | Each wave PR merges strictly in numerical order (16, 17, 18 … 30). A later wave must not leapfrog an earlier one. |
| **PR freeze** | A wave PR stays in "Draft / Do Not Merge" state until every item on this checklist is ticked for that wave. |
| **One PR per wave** | Each wave is exactly one PR. Do not combine waves. |

---

## 2. De-duplication Checklist

Before a wave PR leaves draft:

- [ ] Run a full-repo grep for every new terrain-related key introduced in the wave.
- [ ] Confirm no item ID, material ID, or terrain enum duplicates any value already on `main`.
- [ ] Confirm no doc filename duplicates or shadows an existing file in `Docs/`.
- [ ] If a duplicate is found, the **older** canonical entry wins; the new wave must reference or extend it, not redefine it.
- [ ] Record de-dup results in the PR description under a `## De-dup Report` heading.

---

## 3. ID Preservation

All existing IDs must survive every merge unchanged. The following table
lists the ID namespaces that must be audited per wave:

| Namespace | Example format | Mutation allowed? |
|-----------|---------------|-------------------|
| Item IDs | `item_0001` … `item_9999` | **No** — append only |
| Material IDs | `mat_stone_granite`, `mat_ore_iron` | **No** — append only |
| Boss IDs | `boss_01` … `boss_15` | **No** — immutable |
| Terrain chunk IDs | `tc_<biome>_<index>` | **No** — append only |
| Save-slot schema version | integer, monotonically increasing | **Increment only** if schema changes |

### Boss-order integrity (15-boss canon)

Any wave that references boss encounters must preserve the strict 15-boss
ordering. Stevie is boss 15 — the final and hardest encounter. No wave
may reorder, insert before, or remove any boss from the sequence below:

| Slot | Boss | Terrain relevance |
|------|------|-------------------|
| 1 | Hollow Warden | Surface caves |
| 2 | Rotwood Sentinel | Swamp sinkholes |
| 3 | Ironvein Golem | Shallow mines |
| 4 | Blightmother | Fungal caverns |
| 5 | Ashen Revenant | Volcanic fissures |
| 6 | Tidecaller | Coastal erosion zones |
| 7 | Frostbarrow Lich | Permafrost layers |
| 8 | Sandgrave Wyrm | Desert bedrock |
| 9 | Deeproot Titan | Underground forest |
| 10 | Obsidian Tyrant | Magma channels |
| 11 | Stormcrag Drake | Mountain peaks |
| 12 | Voidseep Horror | Abyssal rift |
| 13 | Bonelord Sovereign | Catacombs |
| 14 | Ruinarch | Collapsed citadel |
| 15 | **Stevie** | **All terrain types — final, hardest** |

---

## 4. Licence and Attribution

- [ ] Every new asset reference includes a `licence:` field (`MIT`, `CC-BY-4.0`, `proprietary`, etc.).
- [ ] No third-party asset is added without an entry in `ATTRIBUTION.md` (or the repo-equivalent).
- [ ] Proprietary assets are flagged and confirmed cleared by the project lead before merge.
- [ ] No URLs are embedded in terrain docs; reference local paths or doc filenames only.

---

## 5. Test Requirements

Each wave PR must satisfy these test gates before leaving draft:

| Test category | Requirement | Owner |
|---------------|-------------|-------|
| **Schema validation** | All new YAML/JSON terrain files pass the repo's schema linter with zero errors. | PR author |
| **ID uniqueness** | Automated CI check confirms no duplicate IDs across the full repo. | CI pipeline |
| **Save compatibility** | Loading a save from the previous wave's schema version does not error or lose data. | Devin (implementation) |
| **Boss-order assertion** | Unit test asserts boss list length == 15, order unchanged, Stevie at slot 15. | PR author |
| **Destructible-terrain round-trip** | Any new terrain type can be serialised, deserialised, and diffed without loss. | Devin (implementation) |
| **Mining-yield consistency** | Documented yields match the values the test harness expects (no silent nerfs/buffs). | PR author |

- [ ] All CI checks green.
- [ ] Manual smoke-test sign-off recorded in PR comment by at least one reviewer.

---

## 6. PR Freeze and Un-freeze Protocol

1. Wave PR is opened as **Draft**.
2. Author works through sections 2–5 above, ticking each box.
3. Author posts a comment: `Checklist complete — requesting un-freeze review.`
4. A second maintainer verifies every box independently.
5. Maintainer converts PR from Draft to **Ready for Review**.
6. Standard code-review and approval process follows.
7. Merge only after approval **and** confirmation that the previous wave is already on `main`.

---

## 7. Transfer to Devin Owners

Once a wave PR merges:

- [ ] Devin team is notified in the project channel with the wave number and merge SHA.
- [ ] Devin team confirms receipt and opens their implementation tracking issue within 48 hours.
- [ ] Any implementation-blocking questions are filed back as issues tagged `terrain-wave-<N>`.
- [ ] Docs author remains available for clarification until the Devin implementation PR for that wave merges.

---

## 8. Live Verification

After Devin's implementation PR for a wave merges to `main`:

| Verification step | Pass criteria |
|-------------------|---------------|
| Load a fresh world | All new terrain types generate without errors. |
| Load a pre-wave save | Save loads; no data loss; old terrain intact. |
| Mine each new material | Correct yields, correct item IDs in inventory. |
| Trigger relevant boss (if any) | Boss spawns in correct terrain; ID and slot match canon. |
| Destroy and regenerate terrain | Chunk IDs stable across save/load cycle. |
| Performance baseline | No frame-time regression > 5 % vs. previous wave on reference hardware. |

- [ ] All verification steps passed.
- [ ] Results logged in the wave's tracking issue.
- [ ] Wave marked **DONE** in the project board.

---

## 9. Rollback Plan

If a merged wave causes a regression:

1. Revert the Devin implementation PR (docs stay on `main`).
2. File a blocking issue tagged `terrain-regression-wave-<N>`.
3. Subsequent wave PRs remain frozen until the regression is resolved.
4. Do **not** reorder waves to work around the regression.

---

*End of checklist. This document will be updated as waves progress, but
the core rules (sequential merge, ID preservation, 15-boss order with
Stevie final) are immutable once approved.*
