# MESHY-19 rights evidence

Checked 2026-12-11. The eight selected files are Meshy free-library downloads
staged under `meshy-1500/` (manifest `meshy-1500-manifest.json`, 717 files).
Every file is recorded as **CC BY 4.0 with attribution** — never CC0.

## Licence basis — library-plus-Terms policy, NOT per-file proof

Charlie decided on 11 Dec 2026 at 14:38 to **proceed on the library-plus-Terms
basis for all 717 Meshy files**, recording each as CC-BY-4.0 with attribution.
No file in this batch was matched to its own Meshy source page:

- Public title searches found no exact title for any of the eight
  (builder hammer, crossbow, PS1 realistic birch tree, Low Poly Wolf Model,
  Mossmound Guardian, Ironclad Orc Warlord, Weathered Stone Boulder, Druml).
- The manifest records no source URL, model ID or author for any file
  (every licence field reads "licence unverified — check before shipping",
  every source reads `meshy-free-library`).
- The downloading Meshy account (b20ckc, Pro) holds no copy of any of the
  eight in its library (checked 11 Dec 2026).

Why CC BY 4.0: Meshy's FAQ describes free-plan output as CC BY 4.0 and
community models as public domain under its Terms of Use (§3.3, CC0). Recording
CC BY 4.0 with attribution is the stricter of the two readings, so it stays
compliant either way. If the CC0 reading is later confirmed as the sole
applicable licence, the register may be relaxed; until then CC-BY-4.0 stands.

Residual risk, on record: if a file were actually someone's private paid
generation, neither reading would cover it. That is unlikely for a library
download, but it is the reason the basis is labelled honestly here and in
every register row instead of being called verified.

## Files

| Shipped file | Source (meshy-1500/) | Class |
|---|---|---|
| shared_tool_hammer_builder.glb | 12-melee-weapons/…-89-Meshy_AI_builder_hammer_prop_lowpoly_20261101_texture.glb | hero_prop |
| shared_weapon_crossbow_a.glb | 13-ranged-shields/…-28-Meshy_AI_Create_one_standalone_Crossbow_closely_20260908_texture.glb | hero_prop |
| over_tree_birch_a.glb (+ _lod1, _lod2, _impostor) | 16-trees-vegetation/…-51-Meshy_AI_ps1_realistic_birch_tree_20261108_texture.glb | tree |
| shared_mob_wolf_a.glb | 05-mammals-wildlife/…-14-Meshy_AI_Low_Poly_Wolf_Model_20261014_animate.glb | creature |
| shared_npc_guardian_mossmound.glb | 01-player-characters/…-27-Meshy_AI_Mossmound_Guardian_20261113_texture.glb | hero_character |
| shared_boss_warlord_ironclad.glb | 07-bosses-elites/…-14-Meshy_AI_Ironclad_Orc_Warlord_20261117_animate.glb | boss |
| over_rock_boulder_weathered.glb | 18-rocks-cliffs-crystals/…-20-Meshy_AI_Weathered_Stone_Boulder_20261014_texture.glb | rock |
| shared_prop_drum_a.glb | 24-containers-props/…-40-Meshy_AI_Druml_20250617_texture.glb | hero_prop |

Shipped filenames were renamed from the pack's keys where the asset gate
requires `region_family_name_variant` with a real region: `npc_wolf_a` →
`shared_mob_wolf_a`, `npc_guardian_mossmound` →
`shared_npc_guardian_mossmound`, `boss_orc_warlord_ironclad` →
`shared_boss_warlord_ironclad`. The guardian's register class is
`hero_character` (there is no gate class `hero`).

Modifications (CC BY 4.0 asks what changed): embedded textures downscaled to
≤1024 px and re-encoded KTX2 (ETC1S); Meshopt compression + quantisation;
pivoted to y=0 and rescaled to metres; the birch LOD1/LOD2 were derived by
Blender Decimate and its impostor is a rendered front-view billboard; the
wolf's single animation clip was renamed from "Armature|Unreal Take|baselayer"
to "Walk" so the game's clip lookup finds it. The warlord is data-only in
this batch — no existing boss/elite GLB slot was found to wire it to (see the
gaps table in meshy19-pack.md §7).
