# Veyrmarch AI toolkit pipeline

One pipeline for producing game assets: source → Blender refine → optimise →
validate → integrate → test in-game → record. All tools are £0. No runtime
dependency was added to `web/package.json`.

## 1. The pipeline (tools/asset-pipeline/)

| Step | Tool | Command |
| --- | --- | --- |
| Source | Poly Haven / ambientCG, CC0 only | Record the source page URL + author + date; verify the download MD5 against the API |
| Pack | glTF-Transform 4.5.1 (local `node_modules` of this folder) | `node pipeline.mjs` packs a split `.gltf` (external `.bin` + textures) into one `.glb` |
| Refine | Blender 5.3.0 headless + the **shared** script | `blender --background --python blender-pipeline.py -- <in.glb> <out.glb> [ratio]` |
| Optimise | glTF-Transform + KTX2 | `node optimize.mjs <in.glb> <out.glb> [--scale n] [--maxdim px]` |
| Validate | Khronos glTF Validator (npm `gltf-validator`, local to this folder) | `node validate.mjs <file.glb>` |
| Textures | KTX2 encode of a standalone PBR set | `node textures.mjs <in.jpg> <out.ktx2> [--colour\|--data]` |
| Impostor | Blender Cycles CPU + glTF-Transform | `node impostor.mjs <blender-stage.glb> <out-impostor.glb>` |
| Run it all | Runner (wraps the steps above) | `node pipeline.mjs specs/<name>.json [--stage <dir>] [--resume]` |

### The shared Blender script — do not fork it

`~/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/blender-pipeline.py`
is the one refine script, shared by the Meshy streams. It imports a GLB,
decimates every mesh to `ratio` (default 0.5), exports GLB, re-imports to
validate, and prints `IMPORT / DECIMATED / EXPORTED / REIMPORT` lines plus
`PIPELINE OK`. It never overwrites its source. This runner only **calls** it
(`BLENDER_PIPELINE` / `BLENDER_BIN` override the paths). If it needs changing,
propose the change to the coordinator first — four live streams depend on it.

Blender itself is installed by `tools/asset-pipeline/install-blender.sh`
(one command; standalone PR #50, also in this branch — same file, byte
identical). It downloads the official Blender 5.3.0 Linux build, verifies its
SHA-256 against Blender's published hash, extracts to
`$HOME/workspace/tools/blender` (override with `BLENDER_DIR`) and verifies
`blender --background --version` reports 5.3.0. Safe to re-run; fails loudly
on download/checksum/version failure. The official CDN returns 403 from some
egress networks (this VM included), so the script falls back to three public
mirrors of the same official release directory.

Decimation is approved by Charlie (12 Dec 2026 20:59) for **static** files,
with a per-asset visual + texture-slot check before shipping. Skinned/animated
and multi-mesh files still need their own proofs.

### Optimise step (what it does, and one deliberate difference)

Same pattern as `web/scripts/optimize-meshy19.mjs`: pivot to y = 0 (asset-gate
pivot rule), scale to metres, dedup / prune / quantize (14/10/12) / Meshopt,
`KHR_texture_basisu` required, `KHR_mesh_quantization` optional,
`EXT_meshopt_compression` required. Difference from meshy19: colour maps
(baseColor / emissive) are ETC1S sRGB, but normal / metallic-roughness /
occlusion maps are **UASTC linear** — sRGB on a normal map is wrong, and
meshy19's ETC1S-for-everything was a shortcut, not a rule.

### Validator allowlist (measured)

`gltf-validator` 2.0.0-dev.3.10 is a Dart-compiled JS library — no Java needed.
It does not know the extensions this project ships, so these are allowlisted
(verified against the shipped, gate-passing `over_tree_birch_a.glb`):

- `UNSUPPORTED_EXTENSION` for `EXT_meshopt_compression`, `KHR_texture_basisu`
- `NON_REQUIRED_EXTENSION` for `KHR_mesh_quantization` (shipped optional by design)
- `VALUE_NOT_IN_LIST` for `image/ktx2` (the validator's list predates Basisu)

Any other error fails the asset. The gate and a three.js load check cover what
the validator cannot see.

### Resume

A run interrupted mid-way (tool timeout, killed Blender, VM restart) picks up
with `--stage <same-dir> --resume`: finished LODs are re-validated and staged
instead of rebuilt. Reports land in `tools/asset-pipeline/reports/<name>.json`.
Staging lives in `tools/asset-pipeline/.staging/` and downloaded sources in
`tools/asset-pipeline/sources/` — both in the workspace (gitignored), never in
`/tmp`, because `/tmp` is wiped on a VM/service restart (which cost a full
run on 12 Dec). Only scripts, specs and reports are committed.

### Spec file

`tools/asset-pipeline/specs/<name>.json`:

```json
{"name": "over_rock_boulder_namaqualand", "source": "../sources/namaqualand_boulder_02/namaqualand_boulder_02_1k.gltf",
 "sourceUrl": "https://polyhaven.com/a/namaqualand_boulder_02", "licence": "CC0-1.0",
 "author": "Greg Zaal (photography), Rico Cilliers (modeling) via Poly Haven",
 "scale": 1, "impostor": false,
 "lods": [{"suffix": "", "blenderRatio": 0.05, "maxDim": 1024},
          {"suffix": "_lod1", "blenderRatio": 0.025, "maxDim": 512},
          {"suffix": "_lod2", "blenderRatio": 0.0125, "maxDim": 256}]}
```

Blender ratios are fractions of the source triangles: pick them from the
source tri count and the gate class limit (rock 5,000; tree 10,000). Check the
result — Blender's decimate is approximate.

## 2. Producing a future asset (checklist)

1. Pick a CC0 source (Poly Haven model/texture or ambientCG material). Record
   source URL, author, date, licence in the spec and the register.
2. Download the 1k glTF set into `tools/asset-pipeline/sources/`; verify MD5s
   against the API (`tools/asset-pipeline/sources/dl-ph.sh <slug> <dest>`).
   Never ship a file whose licence you did not check.
3. Write a spec. Run the runner. It stages into `web/public/models/`.
4. Add one row per file to `Docs/art/ASSET_REGISTER.csv` (see §3).
5. Run `npm run check:assets` from `web/` — it must pass with no exceptions.
6. If the asset is placed in the world, wire it the way MESHY-19 did:
   `loadWorldProp` at an existing node in `Game.ts` init(), KTX2 routing in
   `engine/toolkit.ts`, and a wiring test. No new item ids, no new spawn points.
7. Run the relevant tests + `npm run build`, then the Low bench (§5).
8. Look at it in-game (bench screenshot or bot run) before claiming it shipped.

## 3. Integrated assets (this branch)

All CC0-1.0 (Poly Haven / ambientCG). Validator = Khronos glTF Validator via
`validate.mjs`: PASS means 1 allowlisted error (`KHR_mesh_quantization`
optional) + warnings/infos, no other errors. Gate = `npm run check:assets`
from `web/`: 304 files, 0 failures.

| Asset (shipped LOD0) | Source tris → shipped | Shipped bytes | LOD1 / LOD2 | Validator |
| --- | --- | --- | --- | --- |
| `over_rock_boulder_namaqualand.glb` (stone node 1) | 97,964 → **4,898** (rock limit 5,000) | 2,688,616 | 2,448 / 1,224 tris; 733,712 / 203,724 B | PASS (1/7/5) |
| `over_rock_boulder_namaqualand3.glb` (stone node 2) | 64,826 → **4,537** | 2,488,952 | 2,268 / 1,134 tris; 690,880 / 188,268 B | PASS (1/7/5) |
| `over_tree_deadwood_a.glb` (wood node 3, `far`) | 83,128 → **9,143** (tree limit 10,000) | 2,734,192 | 4,571 / 2,285 tris; 750,076 / 214,092 B; impostor 2 tris, 45,340 B, render visually checked | PASS (1/7/5; impostor 1/2/3) |

Wiring: `web/src/game/engine/toolkit.ts` (registry + KTX2 routing, same pattern
as `meshy19.ts`), `engine/models.ts` KTX2 set extended, `Game.ts` init() places
the three at existing nodes (stone[1], stone[2], wood[3]) via `loadWorldProp`.
Test: `src/game/engine/toolkit.wiring.test.ts` (in `npm test`).
Per-asset worst-case cost is one draw call + its LOD0 tris when in view
(4,898 + 4,537 + 9,143 = 18,578 tris, 3 calls, all three in view at once).
Low is already over budget (Hearthfen 254 calls / 779k tris vs ≤120 / ≤250k),
so this is +2.4% tris worst case, +3 calls worst case.

**Low bench before/after: NOT measured.** The headless bench
(`node scripts/bench.mjs --run cold --tier low`) was attempted 3 times on
12 Dec (full 12-view run, view 2 only at 1280×720, view 2 only at 960×540):
Chromium's target crashed during game load every time (OOM — the VM had
~1.3 GB free with other agents' test runs using the rest). The smoke script
(`web/scripts/e2e/smoke.mjs`) exists for the same check and is likewise
blocked by VM memory right now; run it when the VM is quieter. What was
verified instead: validator PASS on every shipped file, gate 0 failures,
wiring tests 9/9, full `npm test` + `npm run build` (see report), and Cycles
renders of all three assets from their own textures (rock renders checked
visually — realistic granite boulders and a bark-textured dead trunk).

**Not shipped:** `boulder_01` (Poly Haven) as `over_rock_boulder_lichen` —
its mesh floors Blender's Collapse decimate at **26,611 tris** for every ratio
(0.07, 0.035, 0.0175 and even 0.01 all give exactly 26,611), far over the
5,000 rock limit. Cause: UV-fragmented photogrammetry mesh — Collapse cannot
merge across UV seams. The staged files were deleted, no register rows were
added. Replacement `namaqualand_boulder_03` (same collection as the working
rock 1) decimates cleanly. Probe first with
`tools/asset-pipeline/.staging/probe-decimate.py` before committing to a full
run on any new source.

**Staged, not rendered:** AmbientCG Rock 064 KTX2 set in
`web/public/textures/` — colour 290,443 B (ETC1S sRGB), normal 748,874 B
(UASTC linear), roughness 628,576 B (UASTC linear), all 1024 px, full mips.
There is no standalone-texture loader path yet (G-10 splat terrain is the
follow-up consumer), and world materials have no normal/roughness map slots —
so these are registered and stored, not yet visible in-game.

## 4. Animation: Mixamo retarget workflow

Status: Mixamo is signed in (Charlie, 12 Dec 2026 ~20:39, Adobe account via
Google b20ckc@gmail.com, name Steve). A dedicated Mixamo chat owns the actual
animation set (downloads, conversion, retarget, integration) — this lane does
not duplicate it. What this lane owns: this workflow, and the clip-markers
example below.

### Licence (checked 12 Dec 2026)

Adobe's own Mixamo FAQ
(`https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html`, last updated
14 Sep 2021) and the Adobe community licensing FAQ
(`https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400`)
say: Mixamo is free with an Adobe ID (no Creative Cloud subscription);
characters and animations are royalty-free for personal, commercial and
non-profit projects **including video games** (and DLC/add-ons); no credit is
required. The limits: **do not distribute the raw character or animation
files** (no asset packs, templates, stock sites, or free redistribution — ship
them baked inside the finished game only), and **do not use Mixamo content to
train machine-learning models**. Not available for Enterprise/Federated Adobe
IDs or China country codes. This is a summary, not legal advice; re-check the
FAQ before a Mixamo animation ships, and record the check in the PR.
Confirmed again 12 Dec 2026 from Adobe (recorded in MEMORY.md): free, no
royalties, games allowed, no credit required; never share raw files and never
use Mixamo assets for AI training — ship clips only baked into the game model.

### The archer's 11 clips (measured from shared_player_archer_a.glb)

Since 24 Dec 2026 the archer is no longer the player's body, only what is drawn if the five people cannot be loaded. The people use no clips: `CHARACTER_PIPELINE.md`.

The Mixamo-rigged archer (8,088 tris, 1 skin, 24 joints, `mixamorig:*` names —
**not** the KayKit names in the pipeline doc §2) carries: Running 0.63 s,
Walking 1.03 s, Dead 2.97 s, Double_Combo_Attack 2.83 s,
Draw_and_Shoot_from_Back 7.83 s, Fall_Dead_from_Abdominal_Injury 3.50 s,
Idle_11 1.90 s, Idle_6 7.40 s, Left_Slash 3.17 s, Right_Hand_Sword_Slash 1.50 s,
dying_backwards 2.23 s.

### Retarget workflow (for the Mixamo chat / future work)

1. Download from Mixamo **with skin, in-place, 30 fps, FBX or GLB** — one
   animation per file, named after the clip.
2. **Check the skeleton the clip was downloaded against before it ships.**
   Mixamo bakes the animation to the character selected at download time.
   The 11 animations downloaded free on 12 Dec 2026 were downloaded against
   **X Bot's skeleton, not the archer's** — retarget accuracy onto the archer
   must be verified (played on the KayKit rig in-game, step 3) before any of
   them ships. The files themselves have not yet been located on this machine;
   locating them and doing the download/retarget work belongs to the dedicated
   Mixamo chat, not this lane — do not re-download or go hunting for them here.
3. Convert to GLB in Blender (FBX import or Mixamo GLB direct). The rig is
   `mixamorig:Hips / Spine / Spine1 / Spine2 / Neck / Head / LeftArm …`.
3. Retarget to the KayKit convention (`root, hips, spine, chest, head,
   upperarm.l … handslot.l/.r, upperleg.l … toes.r`, pipeline doc §2/§5):
   rename/retarget the 24 Mixamo joints onto the 41-joint KayKit skeleton.
   Mixamo has no `toes`/`handslot`/`chest` split the KayKit way — those need a
   mapping decision per clip, not a blind rename. Do not ship a retarget that
   was never played on the KayKit rig in-game.
4. Author markers in `<model>.clips.json` (`engine/anim/markers.ts` format):
   fractions of the clip — `windup_end`, `active`, `cancel_from`, `trail`,
   `step`, `sfx`, `speed`. Gameplay reads hit windows **only** from here.
5. `npm test` must include the clips-file test; the hit moment must not move
   unless the change is deliberate (see §4.1).

### Clip-markers example (shipped in this branch)

- `web/public/models/adv_knight.clips.json` — the shared KayKit rig's 18 clips.
  Markers for the four 1H/2H attacks, the cast, both unarmed punches and the
  two locomotion clips. The active windows are placed so the hit moment is
  **unchanged** from today's `hitAt` (light1 0.36, light2 0.36, light3 0.42,
  heavy 0.30, cast 0.30) — the window widens after it. `loadAdventurer`
  (`engine/models.ts`) now calls `loadClips("/models/adv_knight.clips.json")`;
  a missing/bad file is ignored and the fallback stays. Test:
  `src/game/engine/anim/clips-files.test.ts` (in `npm test`).
- `web/public/models/shared_player_archer_a.clips.json` — markers for the
  archer's attacks and locomotion (Left_Slash, Right_Hand_Sword_Slash,
  Double_Combo_Attack, Walking, Running). The archer GLB itself lives in the
  main checkout, not this worktree; this sidecar joins it at merge. Note
  `markers.ts` only applies a file to gameplay when its model is the shared
  rig (`adv_knight`) — the archer file is an example for the Mixamo chat, not
  live timing yet.
- **Estimates, not measurements.** Every `active`/`trail` fraction above is a
  hand-authored estimate from clip length and the existing `hitAt`. The
  pipeline doc's CT-02 rule still applies: if the visible contact falls
  outside the `active` window, the markers are wrong and must be fixed by
  watching the clip, not by widening the window silently. Two open gaps:
  `Double_Combo_Attack` has two hits but the format holds one `active` window
  (its window covers both swings; a split clip or multi-window support is the
  real fix), and `Draw_and_Shoot_from_Back` has no shoot marker convention yet.
  Locomotion `speed` is deliberately unset — Mixamo clips are in-place and the
  ground speed has to be measured in-game, not guessed.

## 5. Material Maker — installed, export blocked on this VM

Material Maker 1.8 (free, open source, MIT/Godot 4.7.2) is installed at
`~/workspace/tools/material-maker/material_maker_1_8_linux/` (99 MB tarball
from `github.com/RodZill4/material-maker/releases`, tag 1.8). The binary runs
(`--help` works) and its docs describe a headless export:
`material_maker --export-material --target Blender -o <out> <file.ptex>`
(Blender target = plain PNG maps, which is what Three.js PBR needs).

**It does not export on this VM.** Four attempts, zero files:

- `--headless --export-material … examples/wooden_floor.ptex` → exit 0, no output.
- `--headless --verbose -- --export-material …` → exit 0, no output.
- `--headless …` (second run) → segfault (139).
- `xvfb-run …` (twice, incl. `--rendering-driver opengl3 --rendering-method gl_compatibility`) → segfault (139); log: "video card drivers seem not to support the required Vulkan version, switching to OpenGL 3", then SIGSEGV.

Material Maker generates textures on the GPU; this VM has no GPU/EGL, and the
dummy/llvmpipe path crashes instead of rendering. So: **the existing
procedural route stays** — `web/scripts/build-textures.mjs` (KTX2 atlases from
model textures) plus PBR parameters in the material factory, and canvas-painted
albedo in `engine/textures.ts` → `engine/materials.ts`. Two hard constraints
found by audit, not assumed: (a) `build-textures.mjs` **throws** on any
non-colour map (`"add a UASTC path before converting it"`) — GLBs are
colour-only by enforcement today, so a Material Maker normal/roughness export
cannot go through it as-is; (b) world materials use **no** `normalMap` /
`roughnessMap` / `metalnessMap` / `aoMap` slots at all (water's `normalMap` is
the sole precedent), so those maps have no landing spot until a material
parameter is added or G-10 splat terrain lands. A Material Maker `.ptex`
export (PNG albedo/normal/roughness/AO) plugs into
`tools/asset-pipeline/textures.mjs` (`--colour` for albedo, `--data` for the
rest) the moment anyone runs it on a machine with a GPU — the conversion step
is already built and proven (see §6). Do not present Material Maker as a
working pipeline step until an export succeeds somewhere.

## 6. Textures staged: ambientCG Rock 064 (CC0)

Downloaded `https://ambientcg.com/get?file=Rock064_1K-JPG.zip` (CC0, no account).
Converted with `textures.mjs` to KTX2 (1024 px, full mip chains):

- Color → ETC1S sRGB, 1,674,986 → 290,443 bytes
- NormalGL → UASTC linear, 1,710,852 → 748,874 bytes
- Roughness → UASTC linear, 700,019 → 628,576 bytes

Staged as `shared_texture_rock064_{color,normal,roughness}.ktx2` under
`web/public/textures/` with register rows. **Staged, not rendered**: the game
has no standalone-texture loader path yet (terrain splat work, G-10, is the
follow-up that would consume them). Do not claim they appear in-game.

## 7. Physics — Rapier audit (audit only, no integration)

Read `world/collide.ts` (151 lines) and its callers. Verdict: **do not
integrate Rapier now.** The whole physics surface is a 2D XZ push-out resolver
(circles + oriented boxes, 8 m grid) plus a heightfield Y-snap (`groundAt`);
there is no jumping, gravity, falling, rigid bodies, ragdoll or stacking, and
nothing on the roadmap needs a rigid-body engine. Rapier would add ~1.4 MB
WASM (~2 MB / ~1.1–1.7 MB gzip as the compat build) against the 900 kB
Game-chunk budget, plus WASM init latency, to replace 151 lines that work and
are tested. If a feature ever needs it (jumping with ledges, throwable props,
ragdoll deaths): prototype in isolation behind a flag with the non-compat
`@dimforge/rapier3d` (separate `.wasm`, ~570 kB gzip), one test scene, player
only, `collide.ts` left in place. Full audit in the coordinator's report.

## 8. Post-processing — audit only, no code change

`engine/post.ts` already ships: GTAO (High, half-res), UnrealBloom (High full
chain, Medium quarter-res lite), colour grade + vignette + damage flash
(`GradeShader`, `ZONE_GRADES` for 9 zones), light shafts (fog-gated, High,
16-step march), ACES tone mapping, MSAA 4× on the scene target. Tiers: Low =
no composer at all (direct `renderer.render`), Medium = lite chain, High =
full chain; no Ultra tier exists. IBL/PMREM already exists (`engine/ibl.ts`,
`PMREMGenerator`, `scene.environment`, intensity 0.18) — but it is **one
static 1k HDR loaded once**, not the per-zone/per-hour regeneration the
pipeline doc §4.2 specifies, and the doc's §0 claim "IBL: None" is stale.
Gaps vs pipeline doc §4.2, all verified by grep: **depth of field** (no pass
exists — not even a row in §4.2), **SMAA** (MSAA only; Ultra-gated and Ultra
does not exist), **CSM shadows** (a single directional shadow map, 1024
Medium / 2048 High, no cascades), **PBR normal/ORM maps** on world materials
(not used — see §5), and **colour grade on Low** (the doc says grade is folded
into the output pass on Low; in fact Low disables the composer entirely, so
`ZONE_GRADES` never apply on Low). One safe follow-up, after LIGHTING-01 lands
(it is live work in the main checkout — this branch touches neither `post.ts`
nor lighting): a doc-only correction to the pipeline doc §0/§4.2 recording
what actually landed, then a High-only depth-of-field pass, measured against
the §4.3 budgets before it ships. Nothing here was changed.

## 9. Performance — Low-tier numbers

Low budget: ≤120 draw calls / ≤250k triangles (pipeline doc §4.3). Low is
already over budget on the baseline (Hearthfen 254 calls / 779k tris, Nov 2026).
Bench method: `node scripts/bench.mjs --run cold --tier low` (headless
SwiftShader counts, never frame time). Baseline and after-wiring numbers are in
the PR report. New assets add draw calls only where they are placed (one call
per placement; rocks are single-mesh); their LOD files are not loaded at
runtime today — there is no distance LOD swapping in the game yet (same status
as the shipped birch), so LOD1/LOD2/impostor are gate-complete staging for
G-12b, not live savings.
