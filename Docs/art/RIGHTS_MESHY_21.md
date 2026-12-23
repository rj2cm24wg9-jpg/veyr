# MESHY-21 rights evidence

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

The source is in the owner's Google Drive Meshy library as
`browser-download-20261208T041734.772730437Z-11-Meshy_AI_Create_a_low_poly_archer_character_based_20260125_animate.glb`
(file ID `1Sf0HGZndrVDUGW_gMrBwSsj9Oexs-bG-`, 5,771,224 bytes, SHA-256
`0d316f3d7f39876631db3dc819225a62765d90dc4ce1008c97b1b1de87d0b4e7`; re-read and
checked 2026-12-22). `tools/asset-pipeline/hero/build.sh` refuses any other file.

Modifications (CC BY 4.0 asks what changed), all made by the scripts in
`tools/asset-pipeline/hero/`: the bow, quiver and cape that were moulded onto the
body are removed; a separate quiver and a cape on three new bones are made;
hands curled to grip; holes closed; ambient occlusion baked in and colours
regraded; emission removed; a lighter body for the Low tier added; texture
2048 px KTX2 (ETC1S); Meshopt compression; in metres on y=0. No clip was
renamed.

`shared_player_armour_a.glb` holds no Meshy mesh. Its plates were modelled for
this repository, but laid on the archer's surface and bound to its skeleton, so
it is credited on the same CC BY 4.0 terms.

The attribution is in `CREDITS.md` and in the game under Settings, Credits.
