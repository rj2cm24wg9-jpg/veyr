# MESHY-21 rights evidence

Since 24 Dec 2026 this file is the fallback for the player's body, not the body itself (`RIGHTS_PEOPLE.md`). It still ships, so everything below still holds.

Checked 2026-12-12. The one selected file is a Meshy free-library download
staged under `meshy-1500/` (manifest `meshy-1500-manifest.json`, 717 files).
It is recorded as **CC BY 4.0 with attribution** — never CC0.

## Licence basis — library-plus-Terms policy, NOT per-file proof

Charlie decided on 11 Dec 2026 at 14:38 to **proceed on the library-plus-Terms
basis for all 717 Meshy files**, recording each as CC-BY-4.0 with attribution.
This file was not matched to its own Meshy source page:

- A public title search found no exact title for "Low Poly Archer character"
  (the manifest title is `Create a low poly archer character based on this
  image`, 2026-01-25).
- The manifest records no source URL, model ID or author for the file
  (its licence field reads "licence unverified — check before shipping",
  its source reads `meshy-free-library`).
- The downloading Meshy account (b20ckc, Pro) holds no copy of it in its
  library (checked for the MESHY-19 batch 11 Dec 2026; not re-checked for
  this file).

Why CC BY 4.0: Meshy's FAQ describes free-plan output as CC BY 4.0 and
community models as public domain under its Terms of Use (§3.3, CC0). Recording
CC BY 4.0 with attribution is the stricter of the two readings, so it stays
compliant either way. If the CC0 reading is later confirmed as the sole
applicable licence, the register may be relaxed; until then CC-BY-4.0 stands.

Residual risk, on record: if a file were actually someone's private paid
generation, neither reading would cover it. That is unlikely for a library
download, but it is the reason the basis is labelled honestly here and in
the register row instead of being called verified.

## Files

| Shipped file | Source (meshy-1500/) | Class |
|---|---|---|
| shared_player_archer_a.glb | 01-player-characters/…-11-Meshy_AI_Create_a_low_poly_archer_character_based_20260125_animate.glb | hero_character |

Modifications (CC BY 4.0 asks what changed): embedded texture kept at
2048 px and re-encoded KTX2 (ETC1S); Meshopt compression + quantisation;
pivoted to y=0 in metres. No clip was renamed: the game maps its own pose
names onto the model's Mixamo clip names in `poseMeshyPlayer`
(`web/src/game/engine/models.ts`).
