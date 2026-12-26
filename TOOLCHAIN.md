# Veyrmarch developer toolchain

The game is made in Godot for Xbox (`CLAUDE.md`), so Godot comes first here. The rest was written for the web game in
December 2026: the model and texture tools still serve the Godot game, the browser tools only the reference in `web/`.
Every entry says what was actually run and what passed or failed — nothing here is claimed from a README alone. All tools
are £0: no subscriptions, no paid services, no purchases. Devin access is **prepared in repo, verification pending Devin
session** — do not claim a tool works for Devin until Devin has run it.

Quick start for a fresh Linux environment:

```sh
export GODOT="$(native-godot/tools/engine.sh)" # Godot 4.8 stable, fetched once and checked against its SHA-512
native-godot/tests/run.sh                      # every test, no screen or graphics card
apt-get update && apt-get install -y --no-install-recommends mesa-vulkan-drivers   # to draw the game without a graphics card
bash tools/asset-pipeline/install-blender.sh   # Blender 5.3.0, verified headless
cd tools/asset-pipeline && npm ci              # glTF-Transform + validator, local
cd ../../web && npm ci                          # the web game's packages: the exporters in native-godot/tools read its source
```

## Godot 4.8 stable

The standard build, not .NET, commit `6b1d9928d`: the same one `xbox-native/engine/version.json` ports to the console. Another
version is another game: scenes and settings are written differently.

| What | How | Tested 25 Dec 2026 |
| --- | --- | --- |
| Tests | `native-godot/tests/run.sh` | Yes: 16 parts, 82 s on four cores; 1 min 44 s on GitHub with the export |
| Pictures without a graphics card | `xvfb-run -a "$GODOT" --path native-godot res://tests/shots.tscn -- /absolute/folder` | Yes: ten pictures in 53 s through lavapipe (`mesa-vulkan-drivers`), with the real Forward+ renderer. Its times mean nothing |
| The game's files | `"$GODOT" --headless --path native-godot --export-pack Xbox builds/Veyrmarch.pck` | Yes, on GitHub (`godot.yml`) |
| Console package | `.github/workflows/xbox-native.yml` only: it needs Windows and the engine port | On GitHub; not on this machine |

## Tool table

| Tool | Version | Installed? | Muse | Devin | Automatable? | Works with repo? | Tested? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Blender | 5.3.0 | Yes, `~/workspace/tools/blender/blender` | Yes | Prepared, pending | Yes (headless) | Yes | Yes — headless import/decimate/export + install script end-to-end 12 Dec |
| Mixamo | Web service | N/A (browser) | Yes, signed in as Steve | Prepared, pending | No (browser downloads) | Yes | Yes — sign-in verified; licence confirmed from Adobe |
| Poly Haven | Web | N/A | Yes | Prepared, pending | Yes (curl + MD5) | Yes | Yes — 3 models downloaded, MD5-verified, shipped |
| ambientCG | Web | N/A | Yes | Prepared, pending | Yes (curl) | Yes | Yes — Rock 064 set converted to KTX2 |
| Material Maker | 1.8 | Yes, `~/workspace/tools/material-maker/` | Partial | Prepared, pending | **No — headless export blocked** | No (no landing spot yet) | Yes — 4 export attempts, all failed (segfault, no GPU/EGL) |
| glTF-Transform | 4.5.1 | Yes, `tools/asset-pipeline/node_modules/` | Yes | Prepared, pending | Yes | Yes | Yes — all 3 assets optimised through it; rewire proven byte-identical |
| Khronos glTF Validator | 2.0.0-dev.3.10 (npm) | Yes, `tools/asset-pipeline/node_modules/` | Yes | Prepared, pending | Yes | Yes | Yes — every shipped file PASS |
| KTX-Software | 4.4.2 | Yes, `~/workspace/tools/ktx/` | Yes | Prepared, pending | Yes (CLI) | Yes | Yes — `ktx version: v4.4.2` |
| Rapier | — | **No** (audit only) | N/A | N/A | N/A | N/A | Audit done — do not integrate (see below) |
| Spector.js | — | **No** | No | No | In principle (Playwright injection) | Untested | **No — not tested on this VM** |
| RenderDoc | — | **No** | No | No | No (desktop GUI) | No | No — cannot run headless here (no GPU/EGL) |
| Playwright | Chromium 1234 | Browsers installed, no `.bin` CLI | Yes (import) | Prepared, pending | Yes | Yes | Partial — loads, but bench/smoke OOM-blocked on this VM 12 Dec |
| Git LFS | — | **No** | N/A | N/A | N/A | Repo does not use it | Yes — `git lfs` is not a command; do NOT convert the repo |
| Audacity | — | **No** | No | No | No (GUI app) | No | No — not installed; no headless use case (see below) |
| Sonniss GDC bundle | — | **No (unusable)** | No | No | No | No | Yes — 4 MP3s are 132-byte LFS pointers; licence excludes web distribution |
| Three.js post-processing | (repo) | Yes, `web/src/game/engine/post.ts` | Yes | Yes | N/A | Yes | Yes — present; **do NOT touch, LIGHTING-01 owns it** |

Environment: Node v24.22.1, npm 10.9.4 (verified 12 Dec 2026).

## 3D / animation

### Blender 5.3.0

- **Install:** `bash tools/asset-pipeline/install-blender.sh` (default
  `$HOME/workspace/tools/blender`; override with `BLENDER_DIR`). Downloads the
  official Linux build, verifies SHA-256 against Blender's published hash
  (`dacb8264…`, from `blender-5.3.0.sha256`), extracts, verifies
  `blender --background --version` reports 5.3.0. Safe to re-run; fails loudly
  on download/checksum/version failure.
- **Gotcha, verified 12 Dec:** the official CDN (`download.blender.org`, and
  `mirror.blender.org`) returns 403 "Your request was blocked" from this VM's
  egress. The script tries the official URL first, then three public mirrors
  of the same official release directory (NLUUG, OCF Berkeley, Clarkson) —
  every source serves the identical file, proven by the SHA-256 check.
- **Use:** headless asset work only — `blender --background --python
  <script> -- <in.glb> <out.glb> [ratio]`. No headless rendering on this VM
  (no libEGL) except Cycles CPU renders, which work (the tree impostor and
  both rock renders were produced this way). One Blender job at a time (RAM).
- **Test evidence (12 Dec):** clean-directory install — official URL 403 →
  NLUUG mirror download (388 MB) → SHA-256 verified → extract →
  `Blender 5.3.0 (hash 02f0899d78e3 built 2026-11-10)` headless check passed;
  re-run skips as already installed. (First attempt in `/tmp` failed only
  because `/tmp` is a 512 MB tmpfs — install somewhere disk-backed.)

### Mixamo (web service — not a local install)

- Signed in as Steve (Adobe account via Google `b20ckc@gmail.com`), 12 Dec
  2026. Do not start a second sign-in; downloads go through the signed-in
  browser session. A dedicated Mixamo chat owns the actual animation set
  (audit, downloads, conversion, retarget, integration).
- **Licence (confirmed from Adobe's Mixamo FAQ, 12 Dec 2026):** free, no
  royalties, games allowed, no credit required; **never share raw files and
  never use Mixamo assets for AI training** — ship clips only baked into the
  game model. Re-check the FAQ before any Mixamo animation ships.
- **Required check before any downloaded clip ships:** verify which skeleton
  it was downloaded against. The 11 animations downloaded free on 12 Dec were
  downloaded against **X Bot's skeleton, not the archer's** — retarget
  accuracy onto the archer must be verified in-game first. Locating those
  files belongs to the dedicated Mixamo chat.
- Workflow + clip-markers example: `Docs/art/TOOLKIT_PIPELINE.md` §4.

### Poly Haven / ambientCG (web, CC0, no account)

- Models: `https://api.polyhaven.com/files/<slug>` (1k glTF set: `.gltf` +
  `.bin` + textures). Verify MD5s against the API response
  (`tools/asset-pipeline/sources/dl-ph.sh <slug> <dest>`). Textures:
  `https://ambientcg.com/get?file=<Asset>_1K-JPG.zip`, asset page
  `https://ambientcg.com/view?id=<Asset>`.
- **CC0 only.** Record source URL + author + date + licence in the spec and
  in `Docs/art/ASSET_REGISTER.csv`. Never ship a file whose licence was not
  checked. (Meshy files are the exception: CC-BY-4.0 with attribution, per
  Charlie's 11 Dec decision — see the register.)

### Material Maker 1.8

- Installed: `~/workspace/tools/material-maker/material_maker_1_8_linux/`
  (free, open source, MIT, Godot 4.7.2). Binary runs (`--help` works).
- **Headless export BLOCKED on this VM:** 4 attempts, zero files —
  `--headless --export-material` exits 0 with no output; under `xvfb-run` it
  segfaults (139) after "video card drivers seem not to support the required
  Vulkan version". It generates textures on the GPU; this VM has no GPU/EGL.
- The existing procedural route stays (`web/scripts/build-textures.mjs` +
  canvas-painted textures in `engine/textures.ts`). A `.ptex` export plugs
  into `tools/asset-pipeline/textures.mjs` on a machine with a GPU. Do not
  present Material Maker as a working pipeline step until an export succeeds
  somewhere. Two hard constraints found by audit: `build-textures.mjs`
  **throws** on non-colour maps (no UASTC path yet), and world materials use
  no `normalMap`/`roughnessMap`/`metalnessMap` slots — so normal/roughness
  exports have no landing spot until G-10 splat terrain or a material
  parameter lands.

## Optimisation / validation

### glTF-Transform 4.5.1

- **Installed properly:** `tools/asset-pipeline/package.json` declares
  `@gltf-transform/core`, `extensions`, `functions` (4.5.1) plus `sharp`
  0.35.6, `ktx2-encoder` 0.6.0, `meshoptimizer` 1.3.0; `npm ci` in
  `tools/asset-pipeline/` installs them locally. (The VM audit found no local
  install and a failing registry; the registry resolved again on 12 Dec and
  the install added 25 packages in 19 s.)
- The pipeline previously imported these via absolute paths into
  `~/workspace/tools/meshy-opt/node_modules/` — that copy still exists and
  works, but the pipeline no longer depends on it (rewired 12 Dec; re-running
  `optimize.mjs` on the rock-1 stage file produced a byte-identical
  2,688,616-byte output, 4,898 tris, validator PASS).
- **Use:** `node tools/asset-pipeline/optimize.mjs <in.glb> <out.glb>
  [--scale n] [--maxdim px]` — pivot to y=0, scale to metres, dedup/prune/
  quantize (14/10/12)/Meshopt, KTX2 (ETC1S sRGB colour, UASTC linear data).

### Khronos glTF Validator

- **Installed:** npm `gltf-validator` 2.0.0-dev.3.10, local to
  `tools/asset-pipeline/` (Dart-compiled JS library — **no Java needed**).
  There is no standalone binary and nothing in `web/node_modules/.bin`;
  that is expected — the pipeline copy is the install.
- **Use:** `node tools/asset-pipeline/validate.mjs <file.glb> [--json]`,
  exit 0/1. Allowlist (measured against shipped gate-passing files):
  `UNSUPPORTED_EXTENSION` for `EXT_meshopt_compression` /
  `KHR_texture_basisu`; `NON_REQUIRED_EXTENSION` for `KHR_mesh_quantization`;
  `VALUE_NOT_IN_LIST` for `image/ktx2`. Any other error fails the asset.

### KTX-Software 4.4.2

- `~/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/bin/ktx`
  (`ktx version: v4.4.2`, verified 12 Dec). Used by
  `web/scripts/build-textures.mjs` (model-atlas → KTX2). The asset pipeline
  encodes KTX2 with the npm `ktx2-encoder` instead; both produce the same
  Basis Universal format.

### The asset pipeline (all of the above, wired together)

`tools/asset-pipeline/` — `pipeline.mjs` (runner: source → pack → shared
Blender script → optimise → validate → stage → JSON report),
`optimize.mjs`, `validate.mjs`, `textures.mjs`, `impostor.mjs`,
`install-blender.sh`, `specs/*.json`, `reports/*.json`. Full process in
`Docs/art/TOOLKIT_PIPELINE.md`. Rules: generalise the shared
`blender-pipeline.py`, never fork it (four Meshy streams depend on it —
propose changes to the coordinator first); stage in `.staging/`, sources in
`sources/` (both workspace-local, gitignored — `/tmp` is wiped on VM
restart); only scripts, specs and reports are committed.

## Physics

### Rapier — audit only, do NOT integrate

`web/src/game/world/collide.ts` (151 lines) is a 2D XZ push-out resolver
(circles + oriented boxes, 8 m spatial-hash grid) plus heightfield Y-snap;
no gravity, jumping, rigid bodies, ragdoll or stacking. It has 242
registration sites, 19 `resolve()` call sites, 12 `hit()` sites, and a test.
Rapier would add ~1.4 MB WASM (~2 MB / ~1.1–1.7 MB gzip compat build) against
the 900 kB Game-chunk budget, for problems the game does not have. Licence
(Apache-2.0) is fine; the blocker is cost/benefit. **Do not rewrite
`collide.ts` without a measurable win.** If a feature ever needs it (jumping
with ledges, throwable props, ragdoll deaths): prototype in isolation behind
a flag with non-compat `@dimforge/rapier3d`, one test scene, player only,
`collide.ts` left in place.

## Graphics debugging

### Spector.js — not installed, not tested

Not in the repo or `package.json`. In principle it injects into a page via
Playwright and captures WebGL frames — that path has **not been run** on this
VM. Do not claim it works until a capture has actually been produced here.

### RenderDoc — not installed, not usable headless here

Desktop GUI capture/debugger. No binary on this VM, and it cannot run
headless without a GPU/EGL. Do not claim it works here. (If a machine with a
GPU ever needs it: `renderdoccmd` CLI capture is the headless route, not the
GUI.)

### Three.js post-processing — present, do NOT touch

`web/src/game/engine/post.ts` already ships GTAO (High), UnrealBloom, colour
grade + vignette + damage flash, light shafts, ACES tone mapping, MSAA 4×;
IBL/PMREM in `engine/ibl.ts`. Tiers: Low = no composer, Medium = lite chain,
High = full chain; no Ultra tier. Gaps vs the pipeline doc §4.2: no depth of
field, no SMAA, no CSM shadows, no PBR normal/ORM maps on world materials,
no colour grade on Low. The LIGHTING-01 workstream owns this file — this
lane changes nothing in it.

## Automated gameplay testing

### Playwright

- Packages in `web/node_modules/` (`@playwright/playwright`,
  `playwright-core`); browser binaries in `~/.cache/ms-playwright/`
  (`chromium-1234`, `chromium_headless_shell-1234`, `ffmpeg-1011`).
- **No `.bin` CLI link** — `npx playwright` cannot resolve it. Scripts
  import it directly (`import("playwright")` — verified to load).
  The shared harness is `web/scripts/lib/harness.mjs` (`open()` launches
  Chromium with the SwiftShader flags this VM needs, including
  `--disable-dev-shm-usage` because `/dev/shm` is 800 MB).
- **Scripts:** `web/scripts/bench.mjs` (12 frozen views, renderer counts +
  screenshots — see `Docs/perf/README.md` §3–§8; headless counts only, never
  frame time), `web/scripts/e2e/bot.mjs` (plays the campaign), and the new
  `web/scripts/e2e/smoke.mjs` (title → single-player → play, no page errors,
  records which TOOLKIT-01 models the game actually requests).
- **Test evidence / blocker (12 Dec):** the bench was attempted 3 times
  (full 12-view run, view 2 at 1280×720, view 2 at 960×540) — Chromium's
  target crashed during game load every time (OOM; the VM had ~1.3 GB free
  with other agents' test runs using the rest). The smoke script is likewise
  blocked by VM memory right now. Run either when the VM is quieter; do not
  report a pass you did not see. Start the preview server first:
  `npm run preview` (port 4173).

### Performance benchmark

`node web/scripts/bench.mjs --run cold|warm|traversal|disposal --tier
low|medium|high --views 1-12 --viewport WxH [--out dir]`. Low budget:
≤120 draw calls / ≤250k triangles — Low is **already over budget**
(Hearthfen 254 calls / 779k tris, Nov 2026 baseline), so every asset must
report its worst-case delta honestly: TOOLKIT-01 adds at most +3 calls /
+18,578 tris when all three placements are in view. The bench needs a quiet
VM (see Playwright blocker above).

## Asset version management

### Git LFS — not installed, repo does not use it

`git lfs` is not a git command on this VM. The repo stores models as regular
files. **Do NOT convert the repo to LFS.** Recorded consequence: the 4
Sonniss MP3s in `Docs/audio/source/` are 132-byte LFS pointers whose bytes
were never recovered — see Audio below.

## Audio

### Audacity — not installed (deliberate)

No binary on this VM. It is a GUI editor with no headless use case for this
game (the audio pipeline is ElevenLabs SFX + CC0 libraries, not desktop
editing); `sudo` is available and it is apt-installable, but installing it
would add nothing verifiable. Not installed, not needed.

### Sonniss GDC bundle — NOT usable, do not claim it is available

The 4 source MP3s in `Docs/audio/source/` are 132-byte Git LFS pointers
(`version https://git-lfs.github.com/spec/v1`) — the audio bytes were never
recovered. Separately, the repo's own note records the Sonniss bundle as not
used / a grey area for web distribution: its licence excludes supplying the
sound effects themselves as files, and a browser game serves them raw from
`/audio/`. Use the existing free sources instead: Kenney CC0 packs, Freesound
(CC0-first, never CC-BY-NC), Mixkit, OpenGameArt CC0, itch.io CC0,
Incompetech CC-BY with attribution. Existing baseline is PR #75 (51
ElevenLabs SFX + 6 ambience loops).

## Standards

### Asset naming

`region_family_name_variant`, all lower case, exactly three
`_[a-z0-9]+` segments after the region. Regions: `over, castle, kingdom,
hunt, kennel, mire, keep, waste, citadel, shared`. Example:
`over_rock_boulder_namaqualand`, `over_tree_deadwood_a`. (A four-segment
name such as `…_namaqualand_03` **fails** the gate — use `namaqualand3`.)

### Material / animation standards

- Gate: `Docs/art/ASSET_GATE.md`, enforced by `npm run check:assets` from
  `web/` (must pass with 0 failures; pre-existing exceptions live in
  `ASSET_GATE_EXCEPTIONS.json` — never add new ones silently).
- Classes and tri limits: `hero_character` 16000, `npc`/`creature` 12000,
  `boss` 35000, `kit_piece` 1500, `hero_prop` 3000, `rock` 5000,
  `tree` 10000. `far` models need `_lod1`, `_lod2`, `_impostor` beside LOD0,
  each lighter; trees are always `far`. Embedded textures must be KTX2, max
  edge 2048 px. Unskinned pivot: lowest point within 0.05 m of y=0.
- New assets: CC0 only (Poly Haven / ambientCG). Meshy: CC-BY-4.0 with
  attribution. Licences recorded per file in `Docs/art/ASSET_REGISTER.csv`
  (12 columns; `web_delivery_ok: yes` needs a CC0-1.0 licence with a source
  URL, or `confirmed` with a rights-evidence file in the repo).
- Textures: colour maps ETC1S sRGB; normal/metallic-roughness/occlusion
  UASTC linear. Never sRGB on a normal map.
- Animation: KayKit joint convention (`root, hips, spine, chest, head,
  upperarm.l … handslot.l/.r, upperleg.l … toes.r`); markers in
  `<model>.clips.json` (`engine/anim/markers.ts` format) — gameplay reads
  hit windows only from there; the hit moment must not move unless the
  change is deliberate. Mixamo rigs use `mixamorig:*` names (24 joints) and
  must be retargeted, never blind-renamed.

### The four workflows (runnable steps, not essays)

**3D asset** (full process: `Docs/art/TOOLKIT_PIPELINE.md` §2):
```sh
cd tools/asset-pipeline
./sources/dl-ph.sh <slug> sources/<slug>   # verify MD5s
# write specs/<name>.json, then:
node pipeline.mjs specs/<name>.json        # ~13 min per asset, background it
# add register rows, then from web/:
npm run check:assets                        # must be 0 failures
```

**Character animation** (`TOOLKIT_PIPELINE.md` §4): download from Mixamo
(with skin, in-place, 30 fps) → check the skeleton it was downloaded
against (X Bot ≠ archer — verify) → convert to GLB in Blender → retarget
to the KayKit convention → author markers in `<model>.clips.json` → `npm
test` (clips-file test) → play it in-game before shipping.

**Gameplay testing:** `npm run preview` → `node
scripts/e2e/smoke.mjs --out scripts/e2e/smoke-out` (exit 0 = title, play,
canvas, no page errors, toolkit models requested) → for a full playthrough
`node scripts/e2e/bot.mjs --act I --quality low --w 960 --h 540`.

**Performance:** `node scripts/bench.mjs --run cold --tier low --out
<dir>` (needs a quiet VM — see Playwright blocker). Report counts honestly
against ≤120 calls / ≤250k tris; never report frame time from headless
SwiftShader runs.

## Branch / PR rules (this lane)

Max **two** open feature branches: `muse/toolkit-01` (pipeline + assets +
this file) and `muse/blender-setup` (the install script alone, PR #50).
Tests before pushing; PR workflow; no direct main merges, no self-merge,
no deploy. The main chat merges and deploys after review.
