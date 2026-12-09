# Third-party notices

## Batch 8 Phase 1

`web/src/game/engine/procedural-locomotion.ts` adapts the phase/cadence concept
from [three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion),
v0.11.1, MIT, Copyright 2026 Pablo Mesquida. The repository LICENSE was checked
before use. Only the small gait phase adapter is included; no package install or
runtime dependency is added.

This file records the external sources used by Graphics Batch 1, following the
reuse-plan format. The repository's existing dependency and asset inventory is
kept in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Graphics Batch 1

| Asset/source | Source | Licence | Web delivery |
| --- | --- | --- | --- |
| three.js `Sky` addon | https://github.com/mrdoob/three.js/blob/r186/examples/jsm/objects/Sky.js | MIT | Included in existing `three` dependency |
| `web/src/game/assets/toposcope_sunset_1k.hdr` | https://polyhaven.com/a/toposcope_sunset | CC0 1.0 | Yes |

The Poly Haven HDRI was downloaded from its 1K HDR endpoint on 2026-12-07;
SHA-256: `9cd21b7c45380368a87fe6a0251461faae5dd94a81b9d570762a74972d553f12`.

## Asset Upgrade 2

| Asset/source | Source | Licence | Web delivery |
| --- | --- | --- | --- |
| patch.gg Fire (`web/src/game/vendor/patch-fire/index.js`, `shader.js`) | https://patch.gg/patch/fire / https://git.patch.gg/patch/fire | MIT, Patch © 2026 | Vendored shader source; no external files |
| patch.gg Elements / Ultra Elements visual bridge | https://patch.gg/patch/elements / https://github.com/Humpalumps/ultra-elements | MIT, Humpalumps © 2026; Patch adapter MIT | In-house pooled bridge uses existing Fireball/Aegis cues; upstream LICENSE retained at `web/src/game/vendor/patch-elements/LICENSE` |

## Graphics Batch 4 — companion animals

| Source | Source URL | Licence | Commit pin | Where used |
| --- | --- | --- | --- | --- |
| threejs-procedural-animals | https://github.com/majidmanzarpour/threejs-procedural-animals | MIT (verified from vendored `web/src/game/vendor/procedural-animals/LICENSE`) | `c95ae49` | Vendored under `web/src/game/vendor/procedural-animals/`; adapter at `web/src/game/play/procedural-animals.ts` |

The library is shipped from the vendored source at commit `c95ae49`. The game uses medium quality for the dog companion and crowd quality for wildlife; the high tier is not used.


## NPC artwork 01 — villagers

| Asset/source | Source | Licence | Used in |
| --- | --- | --- | --- |
| `web/public/models/shared_npc_{druid,ranger,engineer}_a.glb` and `web/public/textures/shared_atlas_{druid,ranger,engineer}_{a,b,c,d}.ktx2` | KayKit Character Pack: Adventurers 2.0 (Druid, Ranger, Engineer and the base and alt A/B/C colourways), Kay Lousberg, https://kaylousberg.itch.io/kaykit-adventurers. Licence file: KayKit Complete Collection v6, "Creative Commons Zero, CC0" (`vendor-assets/kaykit/KayKit-CC0-License.txt` on branch `assets/free-packs`) | CC0 1.0 | `engine/npcdress.ts`: the Medium and High bodies of named NPCs |
| `web/public/models/shared_npc_anim_{general,move}.glb` | KayKit Adventurers 2.0 `Rig_Medium_General.glb` and `Rig_Medium_MovementBasic.glb` (clips only) | CC0 1.0 | `engine/npcdress.ts` |

The PNG atlases were re-encoded to 512 px KTX2 (ETC1S) and the geometry quantised by `web/scripts/build-npc-bodies.mjs`
(it uses `@gltf-transform/*` and `ktx2-encoder`, both MIT, as build tools only; neither ships to the browser). The
source pack came from branch `assets/free-packs` (commit ae1d793), which mirrors the pack from
https://github.com/GeorgeQLe/assets-kaykit-3d-characters. No AI generation, purchase or subscription was involved.

Not used, recorded so the decision is not repeated:

- `@adatechnology/game-characters-three` (MIT): imports five sibling workspace packages (audio, contracts, characters,
  render, shapes), targets three `^0.160` against this game's 0.186, and its crowd body is a fixed stylised build. The
  crowd renderer in `engine/crowd.ts` is written for this game instead (baked idle and walk frames played from a float
  texture, 700 to 850 triangles a person, measured); the package was a design reference only.
- smooth-physics (MIT) and TalkingHead (MIT): not adopted. Cloth for capes and robes and lip-sync are separate work; the
  KayKit capes are rigid meshes, and no NPC has a talking face in the 3D scene (portraits stay 2D).
- Quaternius: no Quaternius asset was added. (Its licence is QAL v1.0, not CC0, and the shipped `animal_*.glb` rows are a
  separate matter for the owner.)

## NPC artwork 02 — Gobkit villagers (flag `gobkit`, off by default)

| Asset/source | Source | Licence | Used in |
| --- | --- | --- | --- |
| `web/public/models/shared_npc_{footman,captain,vendor,militia,shepherd}_a.glb` | Gobkit freebies, https://gobkit.com/freebies (footman, knight captain, market vendor, peasant militia, shepherd) | CC0 1.0 | `engine/npcdress.ts`, only with `localStorage veyrmarch.ff.gobkit = "1"` |

Rescaled to metres, seven unused face blendshapes removed (default weights baked in) and the PNG atlas re-encoded to
KTX2 by `web/scripts/build-npc-gobkit.mjs`. The source files came from branch `muse/artwork-handover-assets`
(`Docs/art/handover/npc/`). No Quaternius (QAL) asset is used and no AI generation, purchase or subscription was involved.

## Artwork handover — mobs (Gobkit)

| Source | Source URL | Licence | Where used |
| --- | --- | --- | --- |
| Gobkit free character / creature packs (BoarHelmSpearman, OrcShieldBearer, WerewolfCaptain, WolfQueen, Bloodiron Knight, Sheet Ghost, Stitched Brute, Tomb Mummy, Minion) | https://gobkit.com/freebies | CC0-1.0 (public-domain dedication; no attribution required, credited here anyway) | `web/public/models/shared_mob_*_a.glb`, drawn by `web/src/game/play/gobkit.ts` / `play/mobs.ts`. Exact per-model pack not recorded; originals under `Docs/art/handover/mobs/`. Rebuilt by `web/scripts/build-mob-models.mjs` (renamed, colour atlas PNG → KTX2) |
