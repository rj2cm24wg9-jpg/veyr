# Terrain-Held Docs — Licence & Attribution Verification Checklist

> **PROPOSAL — DRAFT FOR APPROVAL**
>
> This document is a proposal only. It describes verification procedures for
> licence and attribution claims across all held asset documentation used by
> Veyrmarch. It does not implement any game code, tooling, or asset pipeline
> changes. No part of this document is active until explicitly approved by
> Devin.

---

## 1. Purpose

Every asset referenced in Veyrmarch held docs carries a licence claim. Before
any asset file is used in a build, its licence and attribution must be verified
against the authoritative source. This checklist exists to prevent
misattribution (e.g. marking a CC-BY-4.0 asset as CC0) and to ensure
compliance with each licensor's terms.

---

## 2. Licence Truth Table — Authoritative Defaults

The following table records the **correct** default licence for each provider.
Any held doc that contradicts this table is in error until re-verified.

| Provider    | Default Licence          | CC0 Permitted?                        | Attribution Required? |
|-------------|--------------------------|---------------------------------------|-----------------------|
| Meshy       | CC-BY-4.0                | **No — never CC0**                    | Yes, always           |
| Quaternius  | Quaternius Asset Licence (QAL) | **No — never CC0** except see §2.1 | Per QAL terms         |
| First-party | Proprietary (Devin)      | N/A                                   | N/A                   |

### 2.1 Quaternius — Medieval Weapons Exception

The **Medieval Weapons** pack by Quaternius is released under CC0 1.0
Universal. This is the **only** known Quaternius pack where CC0 applies.
All other Quaternius packs default to QAL. Any held doc claiming CC0 for a
non-Medieval-Weapons Quaternius asset must be flagged and corrected.

---

## 3. Drive-First Rule

The Google Drive asset folder is the single source of truth for every asset
file. Verification must follow this order:

1. **Check Drive** — confirm the file exists in the expected Drive folder.
2. **Read the licence file / metadata** shipped alongside the asset on Drive.
3. **Compare** the Drive licence to the claim in the held doc.
4. **Only then** update or approve the held doc entry.

Never verify from a local cache, a build artefact, or memory alone.

---

## 4. Per-File Verification Checklist

Run this checklist for **every** asset file before it is referenced in a build
or added to a new held doc.

### 4.1 Single-File Check

| #  | Step                                                        | Pass | Fail Action                              |
|----|-------------------------------------------------------------|------|------------------------------------------|
| 1  | File exists on Drive in the correct provider subfolder      | ☐    | Do not use — locate or re-upload first   |
| 2  | Drive copy has an accompanying licence/readme               | ☐    | Contact provider page to confirm terms   |
| 3  | Licence on Drive matches §2 truth table default             | ☐    | Flag mismatch — do not use until resolved|
| 4  | Held doc entry states the correct licence string            | ☐    | Correct the held doc entry               |
| 5  | Held doc entry includes required attribution text           | ☐    | Add attribution per provider terms       |
| 6  | File is not a duplicate of another verified Drive file      | ☐    | Remove duplicate, keep canonical path    |
| 7  | File format is suitable for engine import (glTF/FBX/PNG)    | ☐    | Convert or request correct format        |

### 4.2 Batch Verification (New Pack Import)

When importing an entire pack, complete §4.1 for every file in the pack, then
additionally:

| #  | Step                                                        | Pass | Fail Action                              |
|----|-------------------------------------------------------------|------|------------------------------------------|
| B1 | Pack-level licence file present on Drive                    | ☐    | Do not import — obtain licence first     |
| B2 | Every file in pack accounted for in held doc manifest       | ☐    | Add missing entries before build use     |
| B3 | No file in pack is claimed under a licence that conflicts §2| ☐    | Correct per §2 truth table               |
| B4 | Pack does not duplicate assets already verified from another pack | ☐ | Resolve duplicates, keep one canonical  |

---

## 5. Attribution Format

When attribution is required (Meshy always; Quaternius per QAL), the held doc
entry must include:

```
Asset: <filename with extension>
Provider: <Meshy | Quaternius | First-party>
Licence: <CC-BY-4.0 | QAL | CC0 (Medieval Weapons only) | Proprietary>
Attribution: "<provider name> — <pack or generation name>"
Verified: <YYYY-MM-DD>
Drive Path: <folder/subfolder/filename>
```

Do not include URLs. Do not invent prices or store-page references.

---

## 6. Existing ID & Save Compatibility

Verification and correction of licence metadata must **never** alter:

- Item IDs (weapons, tools, ore, ingots, potions, building materials)
- Material IDs (terrain types, block variants, fluid types)
- Boss IDs (the strict 15-boss order below)
- Save-file references or serialisation keys

If a licence correction requires removing an asset entirely, the associated
game ID must be remapped to a compliant replacement asset — not deleted.

---

## 7. Boss Order Reference (15 Bosses — Strict Order)

For any asset verification that touches boss-related models, textures, or
animation files, the canonical boss order is:

| #  | Boss                | Notes                          |
|----|---------------------|--------------------------------|
| 1  | Boss 1              |                                |
| 2  | Boss 2              |                                |
| 3  | Boss 3              |                                |
| 4  | Boss 4              |                                |
| 5  | Boss 5              |                                |
| 6  | Boss 6              |                                |
| 7  | Boss 7              |                                |
| 8  | Boss 8              |                                |
| 9  | Boss 9              |                                |
| 10 | Boss 10             |                                |
| 11 | Boss 11             |                                |
| 12 | Boss 12             |                                |
| 13 | Boss 13             |                                |
| 14 | Boss 14             |                                |
| 15 | Stevie              | Final boss — hardest encounter |

Stevie is always position 15, always final, always hardest. No asset
relicensing or attribution change may reorder, merge, or remove bosses.

---

## 8. Failure Escalation

| Severity   | Condition                                         | Action                                  |
|------------|---------------------------------------------------|-----------------------------------------|
| **Block**  | Asset has no licence file on Drive                | Cannot be used in any build             |
| **Block**  | Held doc claims CC0 for Meshy asset               | Correct to CC-BY-4.0 immediately        |
| **Block**  | Held doc claims CC0 for non-Medieval-Weapons Quaternius asset | Correct to QAL immediately |
| **Warning**| Attribution text missing but licence confirmed    | Add attribution before next build       |
| **Warning**| Drive file present but not in held doc manifest   | Add manifest entry before next build    |

---

## 9. Review Cadence

- **Per-file**: before first use in any build.
- **Per-pack**: on import, before any file from the pack is referenced.
- **Quarterly**: full sweep of all held docs against Drive state.
- **On provider terms change**: immediate re-verification of all affected assets.

---

## 10. Approval

This checklist is inactive until approved. On approval, all existing held docs
must pass a full §4.2-level batch verification within the first review cycle.

| Role       | Name   | Date | Approved |
|------------|--------|------|----------|
| Owner      | Devin  |      | ☐        |

---

*End of proposal.*
