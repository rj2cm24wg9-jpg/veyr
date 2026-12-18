# Hero warrior builder (CHAR-WARRIOR-01)

Builds the modelled hero Aldric in three armour variants with headless Blender:

| Variant | Worn with | Ships as |
| --- | --- | --- |
| `base` | no chest armour, or leather | `web/public/models/shared_hero_warrior_base.glb` |
| `mail` | an iron chest | `web/public/models/shared_hero_warrior_mail.glb` |
| `plate` | a steel, houndhide or Black Knight chest | `web/public/models/shared_hero_warrior_plate.glb` |

`heroModelUrl` in `web/src/game/heroes.ts` picks the variant from the worn chest, and the hero's
`models` field names the three files. The game drives the model with `RealSkin`
(`web/src/game/engine/realskin.ts`, option `keepTorso`), so the procedural animations
(walk, attack, death, ride) play on it and weapons and shields ride the same sockets as before.

## Sources (all CC0)

- **Body, head, garments, hair cards, rig:** the "Humanoids" pack by Daniel Gruginski
  (github.com/danielgruginski/Humans; MakeHuman/MPFB 2 base mesh), the FBX zip from its itch.io page.
  The pack's README says its meshes and masks were produced by scripts. Its image-model ornament texture
  is not used.
- **PBR sets** (from the Drive master library, originally Poly Haven and ambientCG):
  `rusty_metal_02` (steel), `Chainmail001` (mail), `leather_red_02` (leather). Fur uses the pack's
  own `T_Cloth_Fur`.

  The tints are set for the game's light, not Blender's: the world's image light is weak, and a dark,
  fully metallic albedo then renders black. So steel and mail keep a mid-grey albedo with metalness
  around 0.8, and read as dark iron in game; in a Cycles preview they look much brighter than they will.

Nothing from these sources is committed except the finished GLBs. Put the unpacked sources under
`tools/asset-pipeline/sources/` (gitignored):

```
sources/humanoids/Humanoids/Humans/   the pack: Models/, Textures/, Data/
sources/pbr/                          the unzipped PBR sets
sources/warrior-tex/                  written by prep_tex.py
sources/warrior-out/<variant>.glb     written by build_warrior.py (with .blend and QC renders)
```

## Run

```sh
cd tools/asset-pipeline/warrior
python3 -I prep_tex.py ../sources/pbr ../sources/humanoids/Humanoids/Humans ../sources/warrior-tex
B=$HOME/workspace/tools/blender/blender            # Blender 5.3.0, one job at a time
for v in base mail plate; do "$B" -b --python build_warrior.py -- $v.json; done
cd .. && for v in base mail plate; do
  node optimize.mjs sources/warrior-out/$v.glb ../../web/public/models/shared_hero_warrior_$v.glb --maxdim 1024 --mask hair
done
cd ../../web && npm run check:assets
```

Each Blender run takes a few minutes (Cycles QC renders of the front, side, back and face are written
beside the GLB) and prints the triangle count per object. All three must stay under the
hero_character cap of 16,000 triangles: base 14,721, mail 15,765, plate 15,893 at the time of writing.

## What the builder does

1. Imports the pack body and keeps the chosen head and body LOD.
2. Mixes shape keys (the MStrong build, the Rugged face type and the `extra` weights in the JSON) on
   every mesh, so hair, beard and garments follow the face and body.
3. Applies the pack's per-key bone offsets as pose, then as rest.
4. Builds materials: colour, ORM and normal maps for steel, mail, leather and fur; skin colour is baked
   from the pack's head masks (blush, stubble, age, scalp) into one texture.
5. Culls body faces hidden under garments, cuts a fur mantle from the top of the cloak, and moves cloak
   and mantle weights off the arms onto the clavicles, so arms held down do not lift them.
6. Decimates to the per-object `tris` targets, renames bones to Mixamo names, joins everything into one
   skinned mesh and exports a GLB without animations.

Check every rebuild in the game, not only in the Blender renders: `node scripts/heroes-check.mjs` and a
look at Aldric in the picker and the world.
