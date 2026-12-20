# PROPOSAL — Readability, Plain Language & Localisation Readiness Verification

**Scope:** Veyrmarch held AWS terrain and storyline documentation
**Status:** PROPOSAL — not yet accepted
**Owner:** Devin (terrain work lead)
**Constraint:** All existing IDs and save references must be preserved exactly as-is

---

## 1. Purpose

This checklist verifies that every terrain-held doc in the Veyrmarch AWS lane meets
readability, plain-language, and localisation-readiness standards before merge. It is
designed to support Devin's terrain work without introducing filler or altering
canonical boss ordering.

---

## 2. Canonical Boss Order Reference

Any doc that references the boss sequence must use the strict 15-boss order below.
Stevie is always final. Deviations fail verification.

| Position | Boss Name |
|----------|------------------------|
| 1 | Gorrath the Unyielding |
| 2 | Mirewitch Thalena |
| 3 | Cinderjaw |
| 4 | The Hollow Twins |
| 5 | Bramblecurse |
| 6 | Vorthak Stonemantle |
| 7 | Seraphine of the Gale |
| 8 | Duskfang |
| 9 | The Corroded Sentinel |
| 10 | Rime Widow Yselda |
| 11 | Ashwalker Kol |
| 12 | Obelisk of Ruin |
| 13 | Thornmother Vasska |
| 14 | Eclipsar |
| 15 | Stevie |

---

## 3. Readability Checklist

| # | Check | Pass | Fail | Notes |
|---|-------|------|------|-------|
| R-1 | Every paragraph is ≤ 5 sentences | | | |
| R-2 | Average sentence length ≤ 20 words | | | |
| R-3 | No triple-nested bullet lists | | | |
| R-4 | Headings follow a single hierarchy (no skipped levels) | | | |
| R-5 | Passive voice used in < 15 % of sentences | | | |
| R-6 | Jargon terms defined on first use or in a glossary section | | | |
| R-7 | Terrain-specific callouts use consistent admonition format | | | |
| R-8 | Tables have a header row and ≤ 7 columns | | | |
| R-9 | No orphan acronyms (every acronym expanded at first occurrence) | | | |
| R-10 | Code-style backticks used only for IDs, file names, and save refs | | | |

---

## 4. Plain Language Checklist

| # | Check | Pass | Fail | Notes |
|---|-------|------|------|-------|
| P-1 | Instructions use imperative mood ("Set the flag", not "The flag should be set") | | | |
| P-2 | No Latin abbreviations (use "for example" not "e.g.") | | | |
| P-3 | Contractions permitted but consistent within each doc | | | |
| P-4 | Negative conditions stated directly ("Do not delete" not "Avoid deleting") | | | |
| P-5 | Each step in a procedure produces one observable outcome | | | |
| P-6 | Filler phrases removed ("it should be noted that", "in order to", "basically") | | | |
| P-7 | Terrain descriptions use concrete measurements or relative landmarks | | | |

---

## 5. Localisation Readiness Checklist

| # | Check | Pass | Fail | Notes |
|---|-------|------|------|-------|
| L-1 | No text embedded in images; all visual info duplicated in alt-text or caption | | | |
| L-2 | Date formats use ISO 8601 or are explicitly labelled | | | |
| L-3 | Number formatting avoids locale-ambiguous separators (use spaces for thousands) | | | |
| L-4 | Units of measure spelled out on first use | | | |
| L-5 | String-frozen IDs and save references left untranslated and marked with backticks | | | |
| L-6 | Culturally neutral examples (no idioms, slang, or region-specific metaphors) | | | |
| L-7 | Right-to-left safe: no meaning conveyed solely by left/right directional language | | | |
| L-8 | Character encoding declared or assumed UTF-8; no special-char workarounds | | | |
| L-9 | Placeholder tokens (if any) use named keys, not positional indices | | | |

---

## 6. ID and Save Preservation Gate

This gate is mandatory and blocks merge if failed.

| # | Check | Pass | Fail | Notes |
|---|-------|------|------|-------|
| S-1 | Diff shows zero modifications to existing ID strings | | | |
| S-2 | Diff shows zero modifications to existing save-reference strings | | | |
| S-3 | New IDs (if any) follow the established naming convention | | | |
| S-4 | Boss order references match Section 2 exactly, Stevie at position 15 | | | |

---

## 7. Acceptance Criteria

A doc passes this verification when **all** of the following are true:

1. Every row in Sections 3–6 is marked **Pass** or has an approved exemption noted.
2. No filler content has been introduced (P-6 re-confirmed at final review).
3. The canonical 15-boss order is intact wherever referenced (S-4).
4. All existing IDs and save references are byte-identical to the prior revision (S-1, S-2).
5. At least one reviewer other than the author has signed off.

---

## 8. Review Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Author (Devin) | | | |
| Readability Reviewer | | | |
| Localisation Reviewer | | | |
| Final Approver | | | |

---

*End of proposal. This document contains no executable code and no external links.*
