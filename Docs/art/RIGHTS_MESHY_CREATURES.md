# MESHY-CREATURES Batch A rights evidence

Checked 2026-12-12. The six selected files are Meshy free-library downloads
staged under `meshy-1500/` (manifest `meshy-1500-manifest.json`, 717 files).
Every file is recorded as **CC BY 4.0 with attribution** — never CC0.

## Licence basis — library-plus-Terms policy, NOT per-file proof

Charlie decided on 11 Dec 2026 at 14:38 to **proceed on the library-plus-Terms
basis for all 717 Meshy files**, recording each as CC-BY-4.0 with attribution.
No file in this batch was matched to its own Meshy source page:

- The manifest records no source URL, model ID or author for any file
  (every licence field reads "licence unverified — check before shipping",
  every source reads `meshy-free-library` — verified against the manifest
  12 Dec 2026 for all six files).
- No per-file Meshy source page was matched during the inventory, so no
  title, author or per-file licence was confirmed for any of the six.
- The account-library check done 11 Dec 2026 covered the MESHY-19 batch's
  eight files, not these six; no separate library check was run for this
  batch. The library-plus-Terms basis below is what covers them, not an
  account-library check.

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
| shared_mob_boar_a.glb | 05-mammals-wildlife/…-12-Meshy_AI_Boar_in_Profile_20261205_texture.glb | creature |
| shared_mob_raider_a.glb | 03-humanoid-enemies/…-12-Meshy_AI_Skeleton_Raider_20261121_animate.glb (Blender-decimated 0.38 first) | creature |
| shared_mob_rat_a.glb | 05-mammals-wildlife/…-59-Meshy_AI_Low_Poly_Rat_20260603_animate.glb (Blender-decimated 0.85 first) | creature |
| shared_mob_caiman_a.glb | 00-unsorted/…-5-Meshy_AI_Amazon_Caiman_Lowpoly_20260913_animate.glb (Blender-decimated 0.55 first) | creature |
| shared_mob_amberfang_a.glb | 00-unsorted/…-13-Meshy_AI_Amber_Fang_20261202_animate.glb | creature |
| shared_mob_pathfinder_a.glb | 05-mammals-wildlife/…-32-Meshy_AI_Arctic_Pathfinder_20260925_animate.glb | creature |
| shared_mob_outlaw_ragged_a.glb | …-31-Meshy_AI_Patchwork_Wanderer_20260601_animate.glb | creature |
| shared_mob_outlaw_cutthroat_a.glb | …-33-Meshy_AI_The_Weary_Peasant_20261207_texture.glb | creature |
| shared_mob_outlaw_packman_a.glb | …-21-Meshy_AI_The_Wandering_Outrider_20260830_animate.glb | creature |

The three outlaws were added on 23 Dec 2026 under the same decision. Two reuse models already shipped as villagers
(shared_npc_weary_a, shared_npc_outrider_a); the Patchwork Wanderer comes from the same library download.

Modifications (CC BY 4.0 asks what changed): embedded textures downscaled to
≤1024 px and re-encoded KTX2 (ETC1S); Meshopt compression + quantisation;
pivoted to y=0 and rescaled to metres; the raider, rat and caiman were
Blender-decimated to the creature gate first (raider 31,452 → 11,950 tris,
rat 13,621 → 11,577, caiman 21,112 → 11,610 — decimation proof in
`hidden_files/sidechat-3-creatures/decimation-proof/DECIMATION-PROOF.md`,
textures byte-identical through the round-trip); the rat's single animation
clip was renamed from "Armature|Unreal Take|baselayer" to "Walk" (the MESHY-19
wolf precedent); the amber fang's clips were renamed to the game's beast names
(dog_walk → Walk, dog_run → Gallop, wolf_dead → Death,
leopard_skill_shuaiwei1 → Attack) and its unused dog_dog_over clip dropped;
the pathfinder's clips were renamed to the Gobkit names (Walking → Walk,
Running → Run, Dead → Death) and its unused Casual_Walk, Run_03 and
Unsteady_Walk clips dropped. The boar and caiman carry no clips: they hold
their bind pose while moving (recorded in the wiring comments, not hidden).
