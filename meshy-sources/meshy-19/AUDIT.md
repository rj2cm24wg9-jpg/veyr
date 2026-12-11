# Meshy-1500 audit — MESHY-19 selection, 11 Dec 2026 (prep only, no code changed)

Source: `~/workspace/goals/veyrmarch-game-keep-improving-it/meshy-1500/meshy-1500-manifest.json`
(updated 2026-12-10 01:22 UTC). Gate: `~/workspace/veyrmarch/Docs/art/ASSET_GATE.md`.
Companion prompt: `hidden_files/meshy-19-prompt.md`. This file extends the MESHY-18 audit
(`hidden_files/meshy-18-audit.md`, same manifest); it does not redo MESHY-18.

## Headline
- Manifest: 717 unique assets (718 .glb files on disk; the extra file is
  `26-food-cooking/browser-download-20261208T060453.008990529Z-1-Meshy_AI_Low_Poly_Pie_Model_20261013_texture.glb`,
  not in the manifest). 46 duplicates skipped, 0 invalid.
- Licence: ALL 717 read `licence unverified — check before shipping`,
  source `meshy-free-library`. Nothing in the Meshy library is shippable on
  licence alone — each asset needs verification before shipping.
- Tri counts: median 13,010. 144 assets ≤3,000 tris; 231 ≤5,000; 250 >35,000
  (unusable without major decimation); 174 >100,000.
- Skinned: 36 assets. Animated: 28 assets.
- Tri-gate pass: 172/503 mapped classes; in target categories 12, 13, 14, 16, 17, 18, 22, 24: 46/204.
  MESHY-18 took 8 of those 46. MESHY-19 takes 5 more from the target categories, plus 1 creature,
  1 hero and 1 boss: 8 files, 67,126 tris total, 37.7 MB raw.
- Gate-passing assets excluding MESHY-18's 8: 151. After MESHY-19: 143 remain.

## (a) Already in-game / duplicates — 0 by file hash (unchanged from MESHY-18)
- SHA-256 overlap Meshy-1500 vs `~/workspace/veyrmarch/web/public/models/`
  (33 files): 0. Vs `VEYRMARCH_ASSET_HANDOVER/` (262 .glb files on disk,
  330 SELECTED entries in MASTER_ASSET_MANIFEST.json): 0.
- In-game models are KayKit/Gobkit CC0; handover SELECTED are CC0 libraries
  (KayKit, Poly Haven/ambientCG, Kenney, Gobkit, OpenGameArt, 3dassets.dev).
  No Meshy file is already in the game. Subject overlap exists (e.g. Meshy
  skeletons/deer vs KayKit/Gobkit equivalents) but no file duplicates.
- None of the 8 MESHY-19 files is one of MESHY-18's 8, and none duplicates any in-game file.

## (b) Tri-count gate pass, by mapped class
Limits used: hero_prop ≤3,000; kit_piece ≤1,500; rock ≤5,000; tree ≤10,000;
creature/npc ≤12,000; hero_character ≤16,000; boss ≤35,000.
Remaining gate-passing counts after MESHY-18's 8 (audit's counts were 172/503 overall;
46/204 in target categories):

| Category | Pass / total (incl. MESHY-18) | Remaining after MESHY-18 | MESHY-19 picks |
|---|---:|---:|---:|
| 12 melee-weapons (hero_prop ≤3k) | 6/55 | 5 | 1 (builder hammer, 1,228) |
| 13 ranged-shields (hero_prop ≤3k) | 2/16 | 1 | 1 (crossbow, 2,928) |
| 14 harvesting-tools (hero_prop ≤3k) | 4/23 | 3 | 0 |
| 16 trees-vegetation (tree ≤10k) | 4/15 | 3 | 1 (birch, 3,035) |
| 17 shrubs-crops-plants (hero_prop ≤3k) | 7/25 | 7 | 0 |
| 18 rocks-cliffs-crystals (rock ≤5k) | 12/39 | 10 | 1 (boulder, 2,180) |
| 22 furniture-interior (hero_prop ≤3k) | 6/53 | 5 | 0 |
| 24 containers-props (hero_prop ≤3k) | 5/31 | 4 | 1 (drum, 1,792) |
| 01 player-characters (hero ≤16k) | 21/28 | 21 | 1 (Mossmound Guardian, 15,872) |
| 02 friendly-npcs (creature ≤12k) | 8/18 | 8 | 0 |
| 03 humanoid-enemies (creature ≤12k) | 6/7 | 6 | 0 |
| 04 monsters-creatures (creature ≤12k) | 3/7 | 3 | 0 |
| 05 mammals-wildlife (creature ≤12k) | 29/39 | 29 | 1 (wolf, 9,857) |
| 06 birds-reptiles-fish (creature ≤12k) | 28/33 | 28 | 0 |
| 07 bosses-elites (boss ≤35k) | 18/27 | 18 | 1 (Orc Warlord, 30,234) |
| 20 buildings (hero_prop ≤3k) | 2/14 | 2 | 0 |
| 21 modular-building (kit_piece ≤1.5k) | 0/14 | 0 | 0 |
| 23 crafting-stations (hero_prop ≤3k) | 5/18 | 5 | 0 |
| 25 resources-materials (hero_prop ≤3k) | 2/19 | 2 | 0 |
| 26 food-cooking (hero_prop ≤3k) | 4/22 | 4 | 0 |
| 00-unsorted (hero_prop ≤3k, unclassified) | 36/106 | 36 | 0 |

Tri pass is NOT a ship pass: licence is unverified on all 717, and raw
file sizes are bloated (see batch table — 8.4 MB boulder for 2,180 tris).
Every shipped file needs texture downscale (≤2048 px), KTX2 conversion, and
Meshopt+quantise like the in-game GLBs (92–579 KB).

## (c) MESHY-19 batch — 8 files, 67,126 tris, 37.7 MB raw (source dir `meshy-1500/`)
| # | Source file | Cat / class | Tris | Size raw | Imgs | Skins / anims | Ship as |
|---|---|---|---|---|---|---|---|
| 1 | `12-melee-weapons/browser-download-20261208T055054.903540979Z-89-Meshy_AI_builder_hammer_prop_lowpoly_20261101_texture.glb` | 12 / hero_prop | 1,228 | 2.4 MB | 1 | 0 / 0 | `shared_tool_hammer_builder.glb` |
| 2 | `13-ranged-shields/browser-download-20261208T034148.539025432Z-28-Meshy_AI_Create_one_standalone_Crossbow_closely_20260908_texture.glb` | 13 / hero_prop | 2,928 | 5.4 MB | 3 | 0 / 0 | `shared_weapon_crossbow_a.glb` |
| 3 | `16-trees-vegetation/browser-download-20261208T221758.060647592Z-51-Meshy_AI_ps1_realistic_birch_tree_20261108_texture.glb` | 16 / tree | 3,035 | 4.1 MB | 1 | 0 / 0 | `over_tree_birch_a.glb` |
| 4 | `05-mammals-wildlife/browser-download-20261208T152302.212753110Z-14-Meshy_AI_Low_Poly_Wolf_Model_20261014_animate.glb` | 05 / creature | 9,857 | 6.3 MB | 1 | 1 / 1 | `npc_wolf_a.glb` |
| 5 | `01-player-characters/browser-download-20261208T131159.733179552Z-27-Meshy_AI_Mossmound_Guardian_20261113_texture.glb` | 01 / hero | 15,872 | 4.6 MB | 1 | 0 / 0 | `npc_guardian_mossmound.glb` |
| 6 | `07-bosses-elites/browser-download-20261208T104920.971370150Z-14-Meshy_AI_Ironclad_Orc_Warlord_20261117_animate.glb` | 07 / boss | 30,234 | 4.6 MB | 1 | 1 / 4 | `boss_orc_warlord_ironclad.glb` |
| 7 | `18-rocks-cliffs-crystals/browser-download-20261208T232256.819693864Z-20-Meshy_AI_Weathered_Stone_Boulder_20261014_texture.glb` | 18 / rock | 2,180 | 8.4 MB | 3 | 0 / 0 | `over_rock_boulder_weathered.glb` |
| 8 | `24-containers-props/browser-download-20261208T065549.674828205Z-40-Meshy_AI_Druml_20250617_texture.glb` | 24 / hero_prop | 1,792 | 1.9 MB | 1 | 0 / 0 | `shared_prop_drum_a.glb` |

Why these: all 8 pass the tri gate for their class; all are ≤35,000 tris; none is one of
MESHY-18's 8; raw sizes are the lowest-risk picks in their slots (1 image each except #2 and #7);
#4 wolf is the only animated creature near the 12k limit with a single image; #6 warlord is the
lowest-raw-size animated boss near the 35k limit (4.6 MB, 1 image); #5 guardian is the closest
hero to the 16k limit with a single image and the lowest raw size in that band. The batch keeps
MESHY-18's shape (held weapons/tools + tree + rock + props) and adds the three character slots
the session brief asked for (creature ~12k, hero ~16k, boss ~35k).

## (d) Licence verification — per file (checked 11 Dec 2026 on meshy.ai)
Licence to record for all 8, only after confirming the source: CC-BY-4.0 (never CC0 by default), per Charlie's decision of 11 Dec 11:43 that
CC BY 4.0 is ALLOWED with attribution. Attribution line for CREDITS.md:
"Model created with Meshy – CC BY 4.0 License".

Verification status for all 8: UNVERIFIED against the file's own Meshy page. The manifest
records NO texture dimensions, NO Meshy source URL, NO model ID and NO author for any asset
(fields: name, category, sha256, size_bytes, triangles, meshes, skins, animations, images,
materials, rigging, licence, source, download_path, staged_at; every licence field reads
`licence unverified — check before shipping`, source `meshy-free-library`). Title search
cannot uniquely identify a staged download: Meshy titles are heavily duplicated and the
staged files may be account generations rather than public posts.

What was checked on 11 Dec 2026:
- Meshy's own rule, from the FAQ on https://www.meshy.ai/free-3d-models ("Can I use these
  3D models commercially?"): "Community models are generated and published by users with
  Meshy and are provided under CC0 per our Terms of Service. ... For models you generate
  yourself: paid plan users own their generated models, as long as they are not published to
  the Community and no copyrighted materials of others were used. Free plan models are
  licensed under CC BY 4.0, which allows commercial use with credit to Meshy." CONFLICT:
  this says community (free-library) models are CC0, while Charlie's decision records
  CC-BY-4.0. The MESHY-19 session must resolve which governs each file from the Meshy
  account that downloaded it before shipping anything.
- One individual post page opened: https://www.meshy.ai/posts/low-poly-grayscale-howl-01a23205-9360-706d-bf29-fe00fde9745a
  ("Low-Poly Grayscale Howl", a wolf model — NOT one of the 8) displays a "CC0" licence badge,
  confirming post pages carry their own licence badge and that the badge can say CC0.
- Meshy site searches (https://www.meshy.ai/search/<title>?kind=model) for the batch titles:
  "Mossmound Guardian" — no exact match (fuzzy moss/guardian results only); "Ironclad Orc
  Warlord" — no results at all; "Druml" — drum-like results, no exact title; "Low Poly Wolf
  Model" — many wolf models, none titled exactly that. No own page was matched for any of
  the 8. The remaining titles were not searched individually — the same limitation applies.
- Paid-plan generations may carry Meshy's private licence and community downloads carry the
  author's licence, so nothing here is assumed: flag anything unclear instead of assuming.

Do NOT ship any of the 8 on an assumed licence. The MESHY-19 session must confirm each file's
source post (from the downloader's Meshy account/library, the only place the source can be
identified) and record its URL + licence + evidence in `Docs/art/ASSET_REGISTER.csv`; exclude
any file it cannot verify, ship the rest, and report exactly which one and why.

## (e) Texture flags — measure from the GLB, downscale to ≤2048 px
The manifest records no texture dimensions. MESHY-18's verification found an 8192 px axe and
a 4096 px amethyst, so every MESHY-19 file must have its embedded textures measured from
the GLB itself and downscaled to ≤2048 px. Risk ranking by raw size / image count:
- Highest: #7 boulder — 8.4 MB for 2,180 tris, 3 images (texture bloat almost certain).
- High: #2 crossbow — 5.4 MB, 3 images; #4 wolf — 6.3 MB, 1 image.
- Moderate: #5 guardian 4.6 MB, #6 warlord 4.6 MB, #3 birch 4.1 MB (1 image each).
- Lowest: #1 hammer 2.4 MB, #8 drum 1.9 MB (1 image each).

## (f) Needs work first
- All 717: licence verification; texture/KTX2 conversion; pivot/scale check (gate `pivot`
  rule — Meshy exports are often Y-centred / not in metres); trees need `far` placement +
  `_lod1`/`_lod2`/`_impostor` (#3 birch).
- 250 assets >35,000 tris: decimation required; 174 >100,000 tris are effectively raw Meshy
  sculpts, not game assets as-is.
- 00-unsorted (106): needs categorising before any of it ships.
- Characters/NPCs/bosses (01, 02, 07): tri-pass counts look good but rigs are Meshy, not
  KayKit — cannot use `poseAdventurer`/KayKit clips or KayKit armour grafting without
  re-skinning. MESHY-19 includes three of them (#4 wolf, #5 guardian, #6 warlord) because
  the brief asked for the creature/hero/boss slots: ship them as visuals on their own Meshy
  animations or as static/NPC placement, never as KayKit-rigged characters. #5 guardian is
  unrigged (skins=0) — statue/NPC placement only.
- Categories are unreliable: e.g. 01 contains a chestplate, 07 contains candle holders and
  armour pieces, 06 contains a "White Boulder". Each pick above was sanity-checked by name
  and manifest fields, but the MESHY-19 session must verify each file's actual content on open.
- This batch is 67,126 tris (about 6× MESHY-18's 11,658); the boss (30,234) and hero (15,872)
  dominate it. Keep boss/hero instances sparse and report per-file draw-call cost.

## (g) Passed over this round — alternates for MESHY-20
- 17 shrubs-crops-plants: mature pumpkin crop 2,074 tris / 3.2 MB / 1 img; mature grapevine crop 2,515 / 2.9 MB / 1 img; fresh carrot 404; raspberry 820.
- 22 furniture-interior: Rustic Wishing Well 362 / 2.2 MB / 1 img; Rustic Timber Gateway 1,846 / 8.7 MB / 3 imgs; Rustic Timber Bed 1,062 / 6.7 MB.
- 12 melee-weapons: Stonebound Hammer 1,822 / 7.6 MB / 3 imgs; Ironclad Battleaxe 2,872 / 8.0 MB / 3 imgs; voulge guisarme 1,322 / 5.4 MB.
- 14 harvesting-tools: Low Poly Anvil 440 / 4.4 MB; Low Poly Scythe 510 / 5.2 MB.
- 18 rocks-cliffs-crystals: Teal Crystal Cluster 3,999 / 6.1 MB; Crystal Studded Boulder 248 / 3.5 MB; yellow crystal gem 418 / 2.1 MB / 1 img.
- 16 trees-vegetation: Verdant Tree 9,315 / 33.5 MB / 4 imgs — passed over for texture bloat, not tris.
- 24 containers-props: Storage Crate 1,500 / 5.8 MB; Ancient Green Bottle 1,658 / 4.0 MB.
- 05 mammals-wildlife: Spotted Majestic Stag 9,600 / 6.8 MB; Low Poly Bear 10,188 / 6.7 MB.
- 07 bosses-elites: Bronze Sentinel 30,701 / 4.8 MB (skins=1, anims=2); Crimson Sentinel 30,814 / 5.3 MB; Molten Abyss 30,473 / 5.5 MB.
- Avoided for bloat despite passing tris: sheathed sword 2,572 / 25.6 MB; apple tree 3,073 / 28.6 MB; onion 2,934 / 27.3 MB; garlic 2,944 / 25.2 MB; female mountain goat 2,944 / 38.5 MB; stag rigging pose 2,987 / 39.9 MB; Weathered Wooden Crates 2,463 / 19.9 MB.

## (h) Unusable / rejected for now
- The 250 >35k-tri assets as-is; the 174 >100k-tri assets; anything in 00-unsorted until categorised; any asset whose licence cannot be verified as permissive for commercial web delivery.
- After MESHY-19, 143 gate-passing assets remain (151 minus this batch's 8).
