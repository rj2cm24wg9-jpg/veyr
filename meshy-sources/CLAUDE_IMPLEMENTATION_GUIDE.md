# Claude Implementation Guide — Veyrmarch Asset Handover

How to integrate the assets in this folder into the game. Read this with
`MASTER_ASSET_MANIFEST.json` (the source of truth for what is in the handover)
and `_repo_notes_raw.md` (repo research). Do not re-derive anything from
thumbnails or memory — the manifest is the record.

## The reuse architecture (do not reinvent it)

- **Loader:** reuse `web/src/game/engine/models.ts` — the single shared
  loader is `GLTFLoader` + `MeshoptDecoder`. **No Draco.** All in-game GLBs
  are Meshopt-compressed + quantised; convert new GLBs the same way before
  they go under `web/public/models/` (the register notes on the 14 in-game
  GLBs say "Converted to GLB with Meshopt compression").
- **Paths:** models live at `/models/<name>.glb` (i.e. `web/public/models/`).
  The 14 in-game GLBs (4.5 MB total) are already there; staged assets are
  NOT in the game yet — copy from this handover into `web/public/models/`
  per batch, never by dumping the whole folder in at once.
- **Materials:** `ModelActor` clones materials per actor
  (`MeshStandardMaterial`), with **roughness floored at 0.85**
  (`roughness = Math.max(roughness, 0.85)` in the `ModelActor` constructor).
  Keep that floor until the PBR factory lands.
- **No PBR / IBL / PMREM yet.** There is no PBR pipeline (GX-B01 open), no
  PMREM/IBL and no `scene.environment` assignment. Do **Batch 1 PBR factory
  first** (GX-B01 + GX-B03 IBL/physical sky + GX-B04 night retune, per the
  graphics plan) before judging how any new PBR-textured asset looks.
  Current lighting is Lambert + flat hemisphere fill.
- **KTX2 is behind a flag:** `veyrmarch.ff.ktx2`, **off by default**
  (`web/src/game/engine/ktx2.ts`, `ktx2-manifest.ts`). The KTX2 manifest
  covers only the 9 in-game humanoid/skeleton models. No staged asset has a
  KTX2 file — do not enable the flag for staged assets until their textures
  are converted.
- **Animations live inside the GLBs.** There are no separate animation files
  and no `.clips.json` exists in the repo snapshot; `<model>.clips.json` is an
  unused override path. The KayKit rig GLBs in this handover
  (`animations/kaykit_rig_medium_*`, `animations/rig_large_*`,
  `animations/rig_medium_combatranged`) are mannequin bodies carrying clips
  for the KayKit skeleton — load clips from them verbatim, as `loadAdventurer`
  already does with `adv_knight.glb` (18 clips, `ADV_ANIMS` in `models.ts`).
  `poseAdventurer` in `models.ts` maps gameplay actions to KayKit clip names
  + scrub windows; only KayKit-rigged bodies can use that mapping.

## Characters, rigs and armour grafting

- **KayKit bone names** (23-joint deforming rig, shared by all KayKit bodies):
  `root, hips, spine, chest, head, upperarm.l/r, lowerarm.l/r, wrist.l/r,
  hand.l/r, handslot.l/r, upperleg.l/r, lowerleg.l/r, foot.l/r, toes.l/r`.
  Weapon/held-item props attach via `handslot.r` / `handslot.l`.
  The head socket is `head`; there is no separate helmet socket — helmets are
  grafted meshes (below).
- **Armour grafting by mesh suffix.** KayKit character GLBs are built from
  swappable part meshes. Graft by suffix: `_ArmLeft`, `_ArmRight`,
  `_LegLeft`, `_LegRight`, `_Head`, plus head-slot extras `_Helmet`, `_Hat`,
  `_Cape`, `_Cloak`, `_Hood` (see `_character_armour_check.md` §5b for the
  per-character tables, e.g. `Knight_Helmet`, `Barbarian_BearHat`,
  `RogueHooded_Mask`). This is the live in-game mechanism (`dressAdventurer`).
  Grafting works KayKit-to-KayKit only — Quaternius, Gobkit and Meshy bodies
  have different skeletons and cannot take KayKit parts without re-skinning.
  There are **no standalone armour files** in this handover; do not go looking
  for a helmet GLB.
- **Quaternius humans** (own 32–44-joint rigs, 11–15 clips each) play their own
  clips verbatim via `ModelActor`, but 0/23 bone names match KayKit, so they
  cannot reuse `adv_knight` clips or `poseAdventurer` without a retargeting
  system or a re-rig. Do not force them onto the KayKit mapping.
- **Gobkit humanoids:** hash-named joints, no `head`/`handslot` sockets by
  name, own 7-clip sets only. **Scale is unverified** (most report ~0.13–0.16 m
  Y-extents) — verify in three.js before shipping any Gobkit model.
- **Meshy/Mixamo-rigged files:** `mixamorig:*` names, own 2–4 clips only, and
  the gate needs Mixamo rights evidence before any use.

## The asset gate (non-negotiable per batch)

Docs: `Docs/art/ASSET_GATE.md`; checker: `web/scripts/check-assets.mjs`
(`npm run check:assets`). Every file under `web/public` needs a row in
`Docs/art/ASSET_REGISTER.csv` (164 lines at last snapshot); every row needs
a file. Rules: `register`, `rights`, `budget`, `lod`, `ktx2`, `naming`, `pivot`.

- **Tri caps (LOD0):** hero character 16,000; npc/creature 12,000; boss 35,000;
  kit piece 1,500; hero prop 3,000; rock 5,000; tree 10,000. Impostor must be
  lighter than LOD2. No `budget` exceptions exist — decimate or do not ship.
  (One handover entry already exceeds a cap: BACKUP `Hoarder`, 20,450 tris.)
- **Textures:** any texture edge > 2,048 px fails (embedded or standalone).
- **LOD:** a `far` model without `_lod1`, `_lod2` AND `_impostor` beside it
  fails; a tree must be `far`; LODs are separate files, not LOD nodes inside
  one `.glb`. **No staged asset has LODs** — generate them per model
  (Blender decimation) as part of each batch.
- **KTX2:** a texture embedded in a `.glb` that is not `image/ktx2` fails; a
  `texture`-class file that is not KTX2 fails. No staged asset has KTX2 yet.
- **Naming:** `region_family_name_variant`, lower case. Region is a zone id
  (`over, castle, kingdom, hunt, kennel, mire, keep, waste, citadel`) or
  `shared`. LOD files add `_lod0/_lod1/_lod2/_impostor`. Handover filenames
  preserve upstream names (including 85 with uppercase) — rename to gate
  naming when placing files in `web/public/`.
- **Pivot (unskinned only):** lowest point > 0.05 m from y=0, or largest
  extent outside 0.05–100 m, fails. Export in metres, pivot at ground.
  Skinned models are not pivot/scale-checked.
- **Rights:** `web_delivery_ok` must be `yes` or `confirmed`. `yes` is
  accepted only with licence `CC0-1.0` (+ source URL), `project`, or
  `owned-commission`. Every other licence — including Fab/Megascans,
  MetaHuman, **Mixamo** and marketplace packs — needs `confirmed` + an
  existing `rights_evidence` file. **Quaternius (QAL v1.0) is in this bucket:**
  64 handover entries are QAL, free for commercial games but not CC0 and not
  redistributable as assets — each needs `confirmed` + rights evidence or a
  gate decision before shipping. **Game-icons (mixed CC-BY/CC0) needs a
  per-icon check** before use. The gate reads what the register says; it
  cannot tell whether a stated licence is true.
- **Exceptions:** `Docs/art/ASSET_GATE_EXCEPTIONS.json` — one file, named
  rules, pinned SHA-256; a changed file is no longer covered. `rights`
  exceptions are frozen to 15 art files; **none for `budget` or `pivot`**.
- **Bundle:** `web/scripts/check-bundle.mjs` — Game-*.js chunk must stay
  < 900 kB minified; three.js is a separate cached vendor chunk; lazy chunks
  (music/boss/dungeon/boe/finlay/graveking) must exist; `dist/sw.js` PRECACHE
  must list built chunks. V6 download budgets: first download ≤ 15 MB Low;
  region pack ≤ 12 MB Low; GPU texture memory ≤ 96 MB Low per resident region.
- **LFS:** check Git LFS before any repo placement (`.glb` is plain git, not
  LFS-tracked, in the snapshot — re-check at implementation time; `git lfs`
  was not installed in the audit VM, so the LFS inventory is still open).

## Perf budgets — never make Low worse

- Low tier: **≤ 120 draw calls / ≤ 250,000 tris in Hearthfen.** Current
  baseline is already over budget: **254 calls / 779,425 tris** (261 / 787,581
  on phone landscape). Every batch must be measured against that baseline
  and must not make Low worse.
- Quality tiers as implemented (`Game.ts`): Low/Medium/High/Ultra exist, but
  Low is already over budget — prioritise call/tri reduction (kit batching,
  LODs, impostors) alongside any new asset.
- The 14 in-game GLBs are excepted from the gate's `lod` and `naming` rules
  (and `ktx2` for the nine humanoid/skeleton models). New files get no such
  exception by default.

## Batch order (visible improvements first)

1. **Batch 1 — PBR factory first** (GX-B01 + GX-B03 + GX-B04). No new art
   looks right before this.
2. **Environment/props that are already gate-shaped:** Poly Haven props
   (fix the 9 broken `textures/` paths first — move JPGs into `textures/` or
   edit the URIs; the glTFs in this handover are unedited), Quaternius
   cottages/sawmill/smithy (after the QAL rights decision), Kenney
   vegetation/props, ambientCG/Poly Haven PBR texture sets, Poly Haven HDRIs
   (skyboxes: farm field, mossy forest, moonlit night, sunset forest).
3. **Weapons that already pass:** seax, steel buckler, tower shield, Orc axe.
   Then decimate the BACKUP 3dassets swords (3.6–6.8k → ≤3k) in one batch.
4. **Mobs/NPCs on the KayKit rig** (skeletons, adv_rogue_hooded) — they reuse
   the existing clip/pose system with no new code. Quaternius/Gobkit humans
   only after the rig decision (see gaps doc §1) and Gobkit scale check.
5. **Wildlife:** the 5 in-game Quaternius animals are already in the game;
   add Gobkit animals only after the scale check. Re-download the Kenney
   animal pack first (the staged zip is a saved web page).
6. **UI icons last:** game-icons SVGs only after the per-icon licence check.

## Rules that apply to every batch

- **Preserve gameplay, multiplayer, controls, AI and physics.** This is an
  art-swap mission, not a refactor. Never sacrifice existing functionality
  for visuals.
- **Max TWO open feature branches.** Finish + validate one batch before
  opening the next. (Parallel sessions have already collided on the same
  files — duplicate work is a live problem.)
- **Tests + Vercel live verification per batch.** Run the gate
  (`npm run check:assets`) and the bundle check, run the test suite, then
  verify the live site serves the new commit — merges have landed on a
  separate "web" Vercel project before (PR #75), so check the live site and
  deploy to the veyrmarch project by hand if it does not serve the change.
- **Never edit `engine/textures.ts`** until PR #81 merges (it superseded
  PR #79, 7 Dec 13:10 — re-check merge state at implementation time).
- **Do not use the unaudited `browser_downloads/` GLBs** (see gaps doc) and
  do not use the unverified Meshy file or the null-licence file until their
  provenance is resolved.
