# The heroes: from Blender to `art/heroes`

Godot is the game, Xbox first. These scripts make every file in `native-godot/art/heroes`: the five people, the nine suits of
armour as they lie on each of the five, and the moves. Nothing in that folder is edited by hand.

| Step | Script | What it does |
| --- | --- | --- |
| 1 | `tools/asset-pipeline/characters/outfits.py` | Fits each person's own outfit (`outfits.json`) to their body |
| 2 | `tools/asset-pipeline/characters/build_people.py` | Body, face, hair, outfit: one mesh in numbered sections, one picture sheet |
| 3 | `tools/asset-pipeline/characters/pack.mjs --level 2 --pictures native-godot/art/heroes` | All triangles in one small file; the pictures as `.webp` |
| 4 | `run.mjs` (`page.ts`) | Dresses and poses them with the browser game's own code, writes plain numbers |
| 5 | `thin.mjs` | Four lighter versions of each, at most 1.5, 4, 10 and 25 mm off |
| 6 | `bake.gd` | Writes the `.res` files the game loads |
| 7 | `pictures.mjs`, then import again | Sets how the graphics card's pictures are compressed |
| 8 | `run.mjs --only held`, its `.webp` files to `art/held`, import, `pictures.mjs`, import, `bake_held.gd` | Weapons, tools and shields; each found model has its row in `data/models.json` |

Steps 1 and 2 need Blender 5.3 with the MPFB 2.0.18 add-on and its packs: `Docs/art/CHARACTER_PIPELINE.md`.

```sh
export WEB=<checkout of 46d53b2b>/web FROM=<folder of step 3's _x.glb files> OUT=<scratch folder> PIPELINE=$PWD/tools/asset-pipeline
cd native-godot/tools/heroes
node run.mjs [--only <regex>] [--force]     # step 4: person_aldric, suit_l, moves_hallam_one …
node thin.mjs                               # step 5
cd ../.. && godot --headless --path . --script res://tools/heroes/bake.gd -- $OUT [<regex>]
node tools/heroes/pictures.mjs && godot --headless --path . --import
```

**`WEB` must be a checkout of commit `46d53b2b`**, on this repository's history. The browser game on `main` never got the five
people; that commit holds the code that dresses and poses them, and step 4 only reads it. Nothing is written into it.

## What to know before changing something

- **Sections.** Every face has a number: 0 face, 1 scalp, 2 forearm, 3 hand, 4 eyes, 5 neck, 10 coat, 11 and 12 sleeves, 13 belt
  and whatever is worn under the coat, 30 thigh, 32 knee, 31 shin, 40 boot shaft, 41 foot, 50 hair, 51 beard, 52 brows, 53 lashes.
  `scripts/people/person_cut.gd` says which of them a piece of armour takes away.
- **Colours.** Skin, scalp, hair, brows and lashes are tinted by section. The coat's colour goes where the blue part of the
  `_orm` picture is bright: a belt or a shirt in the same section keeps its own.
- **Layers.** What lies under a coat moves as the coat does (`together` in `build_people.py`). Without that, a raised arm pulls the
  shirt out through it.
- **Looking at them.** `tests/people/shots/stage.tscn` for one person on an empty floor, `hero_shots.tscn` for the running game.

Makers and licences: `Docs/art/RIGHTS_PEOPLE.md`, and one row per file in `data/models.json`.
