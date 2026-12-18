# Reusable code, libraries and asset sources

Written 29 November 2026. For Veyrmarch's web client (three.js 0.186, TypeScript, Vite, React 19).

**Status column legend.** *Confirmed* = licence read this session from the project page or a package listing. *To verify* = licence from prior knowledge; read the actual `LICENSE` at the commit you use before copying anything. Nothing in this table has been integrated or tested yet.

## 1. OpenWiki

No OpenWiki, wiki or knowledge-base MCP connector is configured in the session that wrote this document. A tool search for "openwiki", "wiki" and "knowledge base" returned only unrelated tools (ElevenLabs agent knowledge bases). **No OpenWiki query was made.** The mandate tells Devin to check its own environment at the start of each session and record whether an OpenWiki integration exists and which one.

The repository's own technical knowledge base is its `Docs/` folder; the plan reconciles it (plan §3).

## 2. Libraries to adopt (recommended)

| Library | What it offers | Licence | Status | Fit with Veyrmarch | Where it helps | Backlog |
| --- | --- | --- | --- | --- | --- | --- |
| three.js addons (`CSM`, `KTX2Loader`, `PMREMGenerator`, `SkeletonUtils`, `GLTFLoader`, Meshopt decoder) | Cascaded shadows, compressed textures, IBL, skinned clones | MIT | Already a dependency | Zero new weight | Shadows, IBL, textures | G-01, G-03, A-10 |
| `@gltf-transform/core`, `/functions`, `/cli` | Build-time optimisation: meshopt, KTX2 via toktx, prune, dedupe, resample animations | MIT | To verify | Build tool only, no runtime cost | Asset import script | A-11 |
| KTX-Software (`toktx`) / Basis Universal | GPU-compressed textures (ETC1S/UASTC) | Apache-2.0 | To verify | Build tool; transcoder ships with three's `KTX2Loader` | Texture memory on phones | A-10 |
| `three-mesh-bvh` | Fast raycasts and shape casts against meshes; capsule character-collision example | MIT | To verify | Small, widely used with three.js | Swept weapon hits (CB-01), camera collision, ground and wall checks replacing hand circles where needed | CB-01 |
| `recast-navigation` + `@recast-navigation/three` | WebAssembly port of Recast/Detour: navmesh generation, pathfinding, crowds, temporary obstacles; TypeScript; three.js helpers | MIT (per mirror listing) | Confirmed by listing; read LICENSE | Wasm adds size; load only in zones that need it | Foe pathing in interiors and towns, NPC schedules | I-01, E-04 |
| `@three.ez/instanced-mesh` (InstancedMesh2) | Per-instance frustum culling with BVH, LOD, shadow LOD, sorting, skinning on instances | MIT | To verify | Drop-in alongside existing `InstancedMesh` | Trees, rocks, grass clumps, crowds | G-12a/G-12b, G-13 |
| `postprocessing` (pmndrs) | Merged effect pass, SMAA, tone mapping, many effects | Zlib | To verify | Replaces the three.js `EffectComposer` chain; only adopt if it measures faster | Medium-tier post | G-07 |
| `n8ao` | Temporally stable SSAO for three.js; works with three's composer or pmndrs postprocessing | CC0 (to verify) | To verify | Alternative to GTAO | High-tier AO | G-07 |
| `three.quarks` | GPU particle system and editor for three.js | MIT (to verify) | To verify | Only if `engine/particles.ts` cannot meet F-tasks | Fire, weather, boss effects | F-03, G-15 |
| `axe-core` (dev) | Automated accessibility checks | MPL-2.0 (dev tool only, not shipped) | To verify | Test-time only | U-18 | U-18 |
| `playwright` (dev) | The harness already depends on it via a hard-coded path | Apache-2.0 | To verify | Make it a proper dev dependency | All tests | P0-06 |

**Not recommended now.** Rapier (Apache-2.0) physics: only if finishers, ragdolls or physical props are built; the hand-written collision is adequate. A full ECS framework: the incremental extraction of `Game.ts` gives most of the benefit without a rewrite. React Three Fiber: the game loop is imperative three.js and works; mixing in R3F would double the paradigms.

## 3. Open-source games and kits studied

| Repository | What it offers | Licence | Status | Reuse verdict |
| --- | --- | --- | --- | --- |
| [npmiaman/game-forge](https://github.com/npmiaman/game-forge) | Kit for building browser games with Claude Code: shared juice, procedural art and sound helpers, menus; six templates including Three.js 3D; Playwright headless playtest bot; ~1,700 Kenney/Poly Haven models and 6 HDRIs | Code MIT, assets CC0 (per README) | Confirmed (README) | Very new (3 commits, no stars at time of reading). Useful as a **pattern** for the screenshot bot and agent instructions; Veyrmarch's own harness is already more specific. The HDRI skies could seed IBL tests. Do not import its kit wholesale. |
| [marginsystems/the-lost-storm](https://github.com/marginsystems/the-lost-storm) | Isometric browser action RPG in three.js + TypeScript, no engine; game logic never imports three.js and is tested in Node | MIT | Confirmed (author's announcement) | **Architecture pattern to copy**: logic separated from rendering, events from sim to renderer. Directly supports T-01 and T-02. Read its combat and loot modules for ideas; copy only with attribution. |
| [three-mesh-bvh character movement example](https://github.com/gkjohnson/three-mesh-bvh) | Capsule controller against triangle meshes | MIT (to verify) | To verify | Reference implementation for capsule sweeps (CB-01) |
| [hh-hang/three-player-controller](https://github.com/hh-hang/three-player-controller) | three.js player controller: capsule collision via three-mesh-bvh, animation, third-person camera with obstacle avoidance | To verify | To verify | Study the camera-obstruction code for lock-on release (CB-06). |
| [pmndrs/BVHEcctrl](https://github.com/pmndrs/bvhecctrl) | Floating-capsule controller on three-mesh-bvh, stairs and slopes | To verify (pmndrs projects are usually MIT) | To verify | R3F-only; read for slope and step logic, do not import. |
| [miguelsolorio/hallowmere](https://github.com/miguelsolorio/hallowmere) | Dark fantasy action RPG in three.js 0.180 with tested Pages workflow | Not stated in what was read | To verify | Read-only until a licence is confirmed. |
| [aeml/eidolon](https://github.com/aeml/eidolon) | Browser isometric ARPG: inventory, loot, procedural dungeons | Not stated in what was read | To verify | Read-only until a licence is confirmed. |
| [saomin0317/knight-duel](https://github.com/saomin0317/knight-duel) | Physics sword duel: damage from blade contact velocity (three.js + Rapier) | **GPL-3.0** | Confirmed (author's post) | **Do not copy code.** The idea (damage scaled by blade speed at contact) can be re-implemented from scratch for CB-01/CB-02 if wanted. |
| [stickyfingies/grove](https://github.com/stickyfingies/grove) | Long-running browser RPG tech sandbox | To verify | To verify | Low priority. |
| EverRealm (three.js, cannon-es, three.quarks, chunked terrain streamer, instanced grass, LOD trees) | Shows a working combination for chunked terrain and grass on the web | Closed source as far as found | — | Reference for technique only. |

**Lesson across these projects.** The successful browser RPGs separate simulation from rendering, test the simulation in Node, and keep the renderer a reader of state. Veyrmarch already does this for rules (`rules.ts`, SQL) but not for the loop in `Game.ts`. That is the main architectural import.

## 4. Asset sources

| Source | Content | Licence | Status | Use in Veyrmarch |
| --- | --- | --- | --- | --- |
| KayKit (Kay Lousberg) — Adventurers, Skeletons, Character Animations, Medieval/Dungeon packs | Rigged characters with ~75 animations, weapons, dungeon and medieval kits | CC0, no attribution required; author asks not to resell unmodified copies | Confirmed (itch.io and Godot asset library listing) | **Already shipped** (`adv_*`, `skeleton_*`). Record in notices (P0-04). Proportions are chunkier than the art bible's stylised-real; see decision D4. |
| Quaternius | Animated animals and creatures, nature packs | Quaternius Asset Licence v1.0 (QAL-1.0); the earlier CC0 note was wrong | Web delivery unconfirmed (D28) | **Already shipped** (`animal_*`). Record in notices. |
| Poly Haven | HDRIs, PBR textures, scanned models | CC0 | To verify | HDRIs for IBL tests; textures as bases for the trim sheets |
| ambientCG | PBR materials | CC0 | To verify | Terrain splat layers (G-10), stone and wood |
| Kenney | Large CC0 kits (UI, audio, models) | CC0 | To verify | UI sounds, prototyping. Style does not match final art. |
| Mixamo (Adobe) | Humanoid animation library | Free for projects; raw files may not be redistributed; embed in the game's own files only | Community answers only (no official terms page found) | Allowed for **baked** clips on the custom rig; never commit raw FBX to the public repo. Prefer KayKit CC0 clips where they exist. |
| Freesound | Sound effects | Per-file (CC0, CC-BY, CC-BY-NC) | To verify per file | CC0 and CC-BY only; record attribution |
| Google Fonts: Cinzel, Alegreya Sans | Fonts | SIL OFL 1.1 | To verify | Self-host (P0-05) |

## 5. Licence policy (summary for Devin)

Allowed to copy or ship: MIT, BSD-2/3, ISC, Apache-2.0 (keep NOTICE), Zlib, CC0, CC-BY 4.0 (attribute), SIL OFL (fonts). Read-only: GPL, AGPL, LGPL source copies, MPL source copies into our files, CC-BY-NC, CC-BY-ND, "personal use", no licence. Never: commercial games' code, assets, maps, characters, animations, names or rips; Sketchfab models without an explicit compatible licence; "free" packs whose licence page cannot be found.

Every reuse gets a row in `THIRD_PARTY_NOTICES.md`:

```
| Component | Source (URL @ commit or version) | Licence | Files in repo | Modifications | Date |
```
