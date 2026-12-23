# AWS-6 Asset Gap Audit

## Scope, method and base commit

**Base commit:** `129b83da`

**Scope:** Cross-check the three asset-governance files — `CREDITS.md`, `AUDIO_ASSET_CREDITS.md` and `Docs/art/ASSET_REGISTER.csv` — against each other and against implemented asset references in `web/src/`, using only the verified evidence gathered by grep/python at the base commit. No claims are invented; every finding cites file-level evidence.

**Method:**

1. Compared the set of 412 shipped files in `web/public/` against the 412 rows in `ASSET_REGISTER.csv` — exact path match both ways.
2. Compared every filename named in `CREDITS.md` and `AUDIO_ASSET_CREDITS.md` against the register — all present.
3. Identified register rows absent from the two credits files and classified by licence.
4. Checked `web_delivery_ok`, `rights_evidence` and `licence` columns for gaps.
5. Checked source-code references (`web/src/`) for each shipped file, accounting for dynamic naming patterns.
6. Checked for provenance-string false positives.

---

## Headline verdict

The register is **complete against the shipped directory** (0 shipped-unregistered, 0 registered-unshipped). Every file named in the two credits files exists in the register. No licence breach was found. Seven gaps remain, ranked below by severity; all are documentation/auditability issues, not legal blockers for CC0 assets, but two (unknown-provenance art and unsupported Quaternius CC0 claims) need owner action before any external audit.

---

## What checks out

| Check | Result | Evidence |
|---|---|---|
| Shipped ↔ register parity | 412 files both ways, 0 delta | §1 |
| Credits → register coverage | Every filename in `CREDITS.md` and `AUDIO_ASSET_CREDITS.md` exists in the register | grep/python |
| CC-BY-4.0 rights evidence | All 106 CC-BY rows have a `rights_evidence` value | register |
| ElevenLabs rights evidence | All 122 ElevenLabs rows (ToS paid + Music Starter) have a `rights_evidence` value | register |
| Audio file ↔ register | 194 audio files = 97 stems × opus + m4a; all registered | grep/python |
| CI asset check | `npm run check:assets` exists (`web/package.json:12`) and runs in CI (`.github/workflows/ci.yml:47`); not re-run for this audit | grep |

---

## Verified gaps (ranked by severity)

### 1 · Unknown-provenance implemented art and icons — HIGH

Fifteen register rows have `provenance: ask owner` in every metadata column. These files **are implemented and served to users**.

| Path | Implemented at | Notes |
|---|---|---|
| `art/zone-castle.webp` | `web/src/App.tsx:740,786,1189,1547` (dynamic `url(/art/zone-${...}.webp)`) | Zone art |
| `art/zone-citadel.webp` | (same dynamic pattern) | Zone art |
| `art/zone-hunt.webp` | (same) | Zone art |
| `art/zone-keep.webp` | (same) | Zone art |
| `art/zone-kennel.webp` | (same) | Zone art |
| `art/zone-kingdom.webp` | (same) | Zone art |
| `art/zone-mire.webp` | (same) | Zone art |
| `art/zone-over.webp` | (same) | Zone art |
| `art/zone-waste.webp` | (same) | Zone art |
| `art/keyart.webp` | `web/src/styles.css:2857,2873` | Added commit `3cc6221`, no source |
| `art/keyart-sm.webp` | `web/src/styles.css:2855,2857,2874` | Added commit `3cc6221`, no source |
| `art/panel.webp` | `web/src/styles.css:1629,2943` | Added commit `3cc6221`, no source |
| `icon-180.png` | `web/index.html:15`, `web/public/manifest.webmanifest:12` | No source recorded |
| `icon-512.png` | `web/public/manifest.webmanifest:13` | No source recorded |
| `icon.svg` | `web/index.html:14`, `web/public/manifest.webmanifest:11` | No source recorded |

**Evidence:** §3 (register notes say "added in commit 3cc6221 with no source recorded" / "app icon; no source recorded"); §1 (`web_delivery_ok: unknown` for all 15).

**Risk:** These files are publicly served. Without provenance, an external audit cannot confirm the project holds the right to distribute them. If any is third-party or AI-generated, the licence and `ai_assisted` columns are wrong.

### 2 · Unsupported Quaternius animal CC0 claim — HIGH

Five register rows claim `CC0-1.0` for Quaternius animal models but provide **no in-repo evidence** to support the claim.

| Path | Register `source_url` | Register `rights_evidence` |
|---|---|---|
| `models/animal_deer.glb` | `https://quaternius.com` | *(empty)* |
| `models/animal_horse.glb` | `https://quaternius.com` | *(empty)* |
| `models/animal_husky.glb` | `https://quaternius.com` | *(empty)* |
| `models/animal_stag.glb` | `https://quaternius.com` | *(empty)* |
| `models/animal_wolf.glb` | `https://quaternius.com` | *(empty)* |

**Evidence:** register notes say "exact pack URL not recorded in the repository"; `rights_evidence` is empty. Implemented: `web/src/game/play/mobs.ts:852` (`animal_wolf` as blackwolf), `:855` (`animal_stag` + `animal_deer`).

By contrast, the Quaternius **Medieval Weapons Pack** rows cite the OpenGameArt pack URL, the Drive catalogue row and explicitly note "NOT QAL". The animal rows have none of this.

**Risk:** The CC0 claim is **unverified in-repo**. This audit does not assert the Quaternius Animated Animals licence from outside knowledge; the gap is that the repository contains no pack URL, no evidence file and no rights letter.

### 3 · CC-BY-4.0 derivative name missing from CREDITS.md — MEDIUM

One CC-BY-4.0 file is registered but absent by name from `CREDITS.md`:

| Path | Licence | Derived from |
|---|---|---|
| `models/shared_mob_wolf_a_lod1.glb` | CC-BY-4.0 | `shared_mob_wolf_a.glb` (credited in MESHY-19 section) |

**Evidence:** "CC-BY-4.0 exactly 1: `models/shared_mob_wolf_a_lod1.glb`". Implemented: `web/src/game/engine/lowTier.ts:5`, `Game.ts:593`.

The parent model is credited. CC-BY-4.0 requires attribution for derivatives. The LOD1 is a derivative (simplified mesh, same texture) and should be listed alongside its parent in the MESHY-19 section of `CREDITS.md`.

### 4 · Unknown Meshy source URLs — MEDIUM

Thirty-one register rows have `source_url` starting with `unknown` (Meshy library downloads with no recorded source page). All 31 have `rights_evidence` pointing to the owner's policy decision file, so the CC-BY-4.0 claim has a basis, but no per-file proof exists.

**Evidence:** "31 register rows source_url starts 'unknown'".

**Risk:** Acceptable under the owner's blanket policy decision, but any per-file challenge would have no URL to point to. The register notes already say "NOT per-file proof".

### 5 · Empty `rights_evidence` on 167 rows — LOW

| Licence | Count | Risk |
|---|---|---|
| CC0-1.0 | 145 | None (CC0 needs no evidence legally) |
| `provenance: ask owner` | 15 | Covered by gap §1 above |
| `project` | 7 | Own work; no external evidence needed |

**Evidence:** "167 rows empty rights_evidence (145 CC0, 15 unknown, 7 project); all 106 CC-BY + ElevenLabs rows have rights_evidence."

No action needed for CC0 or project rows. The 15 unknown rows are already flagged in §1.

### 6 · CC0 per-file credit absence — AUDITABILITY ONLY

298 register filenames are absent by name from `CREDITS.md` and `AUDIO_ASSET_CREDITS.md`. Breakdown:

- **Audio (194):** Covered generically by cue name in `AUDIO_ASSET_CREDITS.md` and dynamically in `web/src/audio/samples.ts`; not a per-file gap.
- **CC0 models/textures (79 of the 104 non-audio absences; the rest are 15 unknown-provenance, 7 project, 2 MIT licence texts, 1 CC-BY):** KayKit `adv_*`, `skeleton_*`, `shared_npc_druid|ranger|engineer` + 25 textures; Gobkit `shared_npc_footman|captain|vendor|militia|shepherd` + ~19 `shared_mob_*`; Quaternius `animal_*`; Poly Haven namaqualand rocks, deadwood trees; AmbientCG rock064 textures.
- **CC-BY-4.0 (1):** Covered in §3 above.

**Evidence:** §4, §5.

**Risk:** CC0 requires no attribution legally. `CREDITS.md` credits KayKit only for the Stevie rig (line 60) and Quaternius only for Medieval Weapons (line 62). The gap is auditability — a reader cannot confirm from the credits files alone that every CC0 pack was checked. This is **not a licence breach**.

### 7 · Shipped but not rendered — rock064 textures only — LOW

After accounting for dynamic naming, only three shipped assets have no implemented consumer:

| Files | Count | Notes |
|---|---|---|
| `textures/shared_texture_rock064_{color,normal,roughness}.ktx2` | 3 | AmbientCG CC0; register notes (rows 295–297) say "STAGED not rendered — no standalone-texture loader path yet"; no literal or dynamic reference in `web/src/` |
| `rights/patch-*-LICENSE.txt` | 2 | MIT licence texts; expected to have no code reference — not a gap |

**Ruled out on re-check:** the 12 `shared_atlas_{druid,ranger,engineer}_{a,b,c,d}.ktx2` textures and 5 Gobkit `shared_npc_{footman,captain,vendor,militia,shepherd}_a.glb` bodies have no literal filename in `web/src/` but **are implemented dynamically** in `web/src/game/engine/npcdress.ts:30` (`` `/models/shared_npc_${k}_a.glb` ``) and `:89` (`` `textures/shared_atlas_${body}_${"abcd"[i]}.ktx2` ``). They are absent from `ktx2-manifest.ts` because that manifest covers the older barbarian/knight/mage/rogue/skeleton atlases only.

---

## False positives ruled out

| Pattern | Why it is not a gap |
|---|---|
| **Dynamic audio naming** (`/audio/sfx/<name>_<n>`) | `web/src/audio/samples.ts` `sfxFiles()` builds paths from the `SFX` table (`/audio/sfx/${id}_${i + 1}`); `loopFile()` builds `/audio/amb/${id}`; literal filename grep returns false negatives, not missing files |
| **Dynamic zone-art naming** (`/art/zone-${zone}.webp`) | `web/src/App.tsx` builds paths from the `ZoneId` type; all nine zone images are served |
| **Meshy provenance strings in source** (~70 browser-download-style filenames) | These are provenance metadata strings in code comments or build scripts, not shipped asset paths |
| **`owl` / `crow` cues with 0 takes** | `web/src/audio/samples.ts` `SFX` table: `owl: 0`, `crow: 0`; synthesised fallback only; no files shipped or registered |

---

## Recommended fixes (priority order)

All fixes are documentation/register changes only. No code changes are proposed.

| Priority | Gap § | Action |
|---|---|---|
| **P0** | §1 | Owner to record the provenance of the 15 unknown files (12 art, 3 icons). Update `ASSET_REGISTER.csv` with `source_url`, `licence`, `author`, `ai_assisted` and set `web_delivery_ok` to `confirmed` or `yes`. If any are AI-generated, record the tool. |
| **P0** | §2 | Record the exact Quaternius pack URL actually downloaded from and its licence in `rights_evidence` for the five animal rows (verify the pack's licence first — do not assume CC0). Add a credit line to `CREDITS.md` (CC0 — not required, but consistent with the weapons entry). |
| **P1** | §3 | Add `shared_mob_wolf_a_lod1.glb` to the MESHY-19 section of `CREDITS.md` alongside its parent, as a derived LOD. |
| **P2** | grep/python | No action required unless per-file Meshy proof becomes available. The register already documents the limitation. |
| **P2** | §6 | Optionally add a "CC0 packs used" summary section to `CREDITS.md` listing KayKit Adventurers, KayKit Skeletons, Gobkit, Poly Haven and AmbientCG with pack URLs, for auditability. |
| **P3** | register | Either wire the staged rock064 textures into a loader or stop shipping them (remove from `web/public/` and the register together); ~1.7 MB currently served unrendered per register byte counts. |
