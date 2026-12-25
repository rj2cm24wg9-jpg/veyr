# Figures and beasts (FIGURES-01): rights evidence

Covers the bodies listed in `web/src/game/engine/beasts.ts` as figures, corpses, the pack and the deer, with their
`_lod1` copies. One register row per file names its source, Drive id and changes. How they are made: `tools/asset-pipeline/figures/`.

## Mint sculpts: CC0 1.0

- Page per sculpt: `https://mint.gg/free-3d-models/<name>` (the register gives each). Read 2026-12-25: each says CC0 1.0, no account,
  no attribution, commercial use allowed, and that Mint generated the model with Mint Modeler and applied CC0 itself (AI-generated).
- The 19 sculpts used directly each have on their page the byte size of the file used here. The pages also warn that a recognisable figure used as a logo may still raise trademark questions.
- `shared_mob_keep_knight_a/b` come from two suits of branch `claude/busy-bohr-4zvn3y`, byte for byte: `shared_armour_bk_a.glb` as it was in
  commit `97bed130` (md5 `239677441511188033807f67e762c785`) and `shared_armour_steel_a.glb` as in `c4bc7310` (md5
  `efe07fe87b238c72daef630e8f23e254`); that branch has rebuilt both since. Its `Docs/art/RIGHTS_PEOPLE.md`, read 2026-12-25, gives their parts:
  - Mint, each page says CC0 1.0 and AI-generated: [medieval-knight-armor](https://mint.gg/free-3d-models/medieval-knight-armor) (both suits),
    [black-armored-knight](https://mint.gg/free-3d-models/black-armored-knight) (bk),
    [female-knight-in-armor](https://mint.gg/free-3d-models/female-knight-in-armor) (steel).
  - MakeHuman team, CC0: the gloves and the cloth or mail under the plate, from the base mesh hm08 of MPFB 2.0.18 (`data/3dobjs/base.obj`),
    and the skin weights (`data/rigs/standard/`, `"license": "CC0"` in the file).
- The Drive catalogue credits `mint_armored-skeleton-knight.glb` to vinish.dev. The Mint page is the evidence; the row is wrong.
- `mint_dire-wolf.glb` has no row in the catalogue copy read; the file is in the Drive library and matches the page's size.

## vinish.dev: CC BY 4.0, credit required

- https://vinish.dev/free-3d-models/zombies, read 2026-12-25: all models made by vinish.dev, released under CC BY 4.0, credit is the one condition.
- Each downloaded file says the same in `asset.copyright` (for example `"Rotten Zombie" by vinish.dev (...), CC BY 4.0`). The shipped files keep
  that line, with a word that the model was changed.
- Credit: `CREDITS.md`, section "3D models — vinish.dev". The page asks that changes be noted; they are.

## Daniel Gruginski: CC0 1.0

- https://algumacoisaqq.itch.io/fantasy-creatures-wolf-giant-rat-spider-wasp-centipede: the deer, and the wolf whose bones and clips the three dogs use.
- Evidence read 2026-12-25 from the project's Drive note `sessionC_fantasy-creatures-licence.txt` (dated 2026-12-17): the page says
  "CC0 1.0 (public domain)", and the maker's GitHub repositories Beasts and Insectoids carry the CC0 1.0 LICENSE file.
  The page says the pack is AI-generated (scripts written by an AI assistant, directed by the author).

## Human clips: KayKit, CC0 1.0

Taken from `models/adv_knight.glb` and `models/skeleton_warrior.glb`, registered as CC0 by Kay Lousberg (kaylousberg.itch.io).

## Not proven

- The itch page itself answered 403 on 2026-12-25; the CC0 wording rests on the note of 2026-12-17.
- CC0 on AI-generated work is the maker's grant; it cannot show that no third party has a claim on what a model resembles.
- vinish.dev does not say how the zombies were made (by hand, script or AI). Their bones carry Mixamo names; the page does not say the rigs or clips come from Mixamo.
