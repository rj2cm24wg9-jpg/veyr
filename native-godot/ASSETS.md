# What is in the native game that somebody made

The manifest that goes with every Xbox package. Whoever adds, replaces or takes out a model, picture, sound or font changes the
row here in the same commit. Order of choice for 3D: an existing model from the project's Google Drive (Meshy or other),
finished in Blender; built in code only where that looks or runs better, and the row says why. Models have their full record
in `data/models.json` (file, maker, licence, source, what was changed, triangles): `tests/models` checks it, and Menu, Credits
shows it in the game.

## 3D

| What | Name and place | Source | Licence | Why this and not a model from Drive |
| --- | --- | --- | --- | --- |
| Hearthfen: houses, bell, forge, market, board, lamps, fences, palisade | `art/world/village.glb`, 63,811 triangles | the web game's own builders, run by `tools/look` | the project's own | It is the same village. Of the Drive models looked at (smithy, bakery, tower, stable, carts, workbench, anvil, grindstone, lantern) none is a thing the web game has at that place, or it is cruder close by; anvil, lantern, crates and cart are still to be compared in the game |
| Trees | `art/world/trees.glb`, 17 shapes in 3 steps, 61,312 triangles | the web game's own growers, run by `tools/look` | the project's own | The web game's trees: leaves in sprays, real limbs. Drive's one tree over 10 MB ("Solitary Pine") was not opened |
| Bushes, boulders, logs, stumps, ferns, flowers, mushrooms | `art/world/floor.glb`, 13,278 triangles | as the trees | the project's own | As the trees |
| Fallen limbs that give wood | `art/gather/over_prop_limb_a.glb`, 1,400 triangles | Drive: "Moss Covered Fallen Log", Meshy Community; finished in Blender (`tools/models/gather.py`) | CC BY 4.0, credited in the game | From Drive |
| Flint | `art/gather/over_rock_flint_a.glb`, 2,520 triangles | Drive: "Rock 09", Jenelle van Heerden, Poly Haven; finished in Blender | CC0 1.0 | From Drive |
| Nettles that give fibre | `art/gather/over_plant_nettle_a.glb`, 2,938 triangles | Drive: "Nettle Plant", Rob Tuytel and Rico Cilliers, Poly Haven; finished in Blender | CC0 1.0 | From Drive |
| Hearthfen's twelve people | `art/people/` 11 bodies, 4,062 to 10,000 triangles | Drive and the web game: 7 by Meshy (six of them the web game's own Tanic, Penn, Corrin, Mabry, Harl and miner's wife), 4 by Mint (Mara, Bramble, Sera, Edda); rigged and given clips in Blender (`tools/people`). The children share a body, in two coats | CC BY 4.0, credited in the game; CC0 1.0 | From Drive. The four by Mint stand in Mint's own free library (github.com/mintdotgg/free-3d-models, `catalog.json`), which Mint releases under CC0 (mint.gg/3d-model-licenses) |
| The stilt camp's fire and shelters, the shrine and hearth stones, Penn's hives | `art/places/` 4, 382 to 2,600 triangles | Drive: Meshy (2), Poly Haven (1); the project's own (1); finished in Blender (`tools/places`) | CC BY 4.0, credited in the game; CC0 1.0; the project's own | From Drive |
| The caves' spiders and bats | `art/caves/spider.glb`, `bat.glb`, 5,012 and 5,080 triangles, 7 and 6 clips | Drive: "Fantasy Creatures" by Daniel Gruginski (algumacoisaqq), the live game's own; finished in Blender (`tools/models/caves.py`) | CC0 1.0 | From Drive |
| The caves' hoards and lamps | `art/caves/chest.glb`, `lantern.glb`, 1,505 and 624 triangles | Drive: "Woodland Overgrown Chest" and "Rustic Lantern", Meshy Community; the chest cut into box and lid in Blender | CC BY 4.0, credited in the game | From Drive |
| Crystals, glow-caps, stalagmites, stalactites, columns, rubble | `art/caves/cave_kit.glb`, 10 shapes, 1,150 triangles | the live game's own cave kit, made in Blender (`web/scripts/cave01/make_cave_kit.py`) | the project's own | Drive's crystal clusters are 6 to 43 MB each and one colour; these ten are tinted for each cave and drawn by the dozen |
| Rune stones, the ore wall's boulders | `art/places/stone.glb` (above) and nuggets in `scripts/dig/` | Drive: Poly Haven, as above | CC0 1.0 | From Drive. No rune stone was found there |
| The ring of stones, the cairn | `boulder_4` of `art/world/floor.glb` (above) | as the trees | the project's own | The forest's own boulders: moss, rain and snow lie on them as on the rest, which the Drive stone's material cannot do |
| Rain, snow, lightning, the far front | `scripts/world/weather.gd`, `shaders/look/falling`, `front`, `bolt` | drawn in code after the web game's own | the project's own | Not models: thousands of drops placed by the graphics card |
| The bridge, huts on stilts | `scripts/world/`, `scripts/story/quest_places.gd` | built in code (`Kit`) | the project's own | Greybox: open, lanes 4 and 5 |
| Bram, the second boss | `art/bosses/bram_bark.glb`, 6,998 triangles, over `art/people/penn.glb`, 10,000; `art/bosses/bram_maul.glb`, 1,470 | Drive: "Forest Guardian Armor", Meshy library, cut and fitted in Blender (`tools/bosses`); the web game's thorn maul by Polyy.AI | CC BY 4.0, credited in the game; CC0 1.0 | From Drive. His antlers and beard of roots are built in code (`scripts/combat/bram_body.gd`): Drive has none that fit this head. The animated "Ancient Forest Guardian" in Drive is 33 MB, more than could be fetched here |
| Ore boulders and pillars of the open land | `art/places/ore_seam.glb`, 180 triangles each | the live game's own, made in Blender (`web/tools/asset-pipeline/ore_seam.py`) | the project's own | The same rocks as the live game's: their eight lumps come off as the seam is worked |
| Copper rocks | `art/gather/over_rock_copper_a.glb`, 2,700 triangles | Drive: Meshy "Golden Ore Cluster", coloured as copper; Drive has no copper ore; finished in Blender (`tools/models/gather.py`) | CC BY 4.0, credited in the game | From Drive |
| The miner's wife's table, stool and two bowls | `art/places/laid_table.glb`, `bowl.glb`, 2,550 and 400 triangles | Drive: Meshy (3); cut to size and baked in Blender (`tools/places/laid_table.py`) | CC BY 4.0, credited in the game | From Drive |
| The lid of his tin | `art/places/lid.glb`, 688 triangles | The project's own, from the web game | The project's own | Web game's |
| The bell with its cut rope, the old digging, wheel ruts, chalk hand and light | `art/places/second_bell.glb`, 19 to 1,190 triangles each | The web game's own shapes, written out by its code (`tools/story/second_bell.mjs`). Drive has no bell and nothing like the digging | The project's own | Web game's |
| The hero, one of five people, and friends in co-op | `art/heroes/` (`tools/heroes`), 5 bodies | Bodies: MakeHuman and its community. Clothes: six Meshy models from the project's Drive. Boots of two, and the armour: Mint. Shaped and dressed in Blender | CC0 1.0; clothes CC BY 4.0, credited in the game (`PersonLook.CREDITS`) | Evidence, file by file: `Docs/art/RIGHTS_PEOPLE.md` |
| Nine suits of armour | `art/heroes/` | The web game: figures by Mint (mint.gg), cut out, fitted and recoloured in Blender | CC0 1.0 | The web game's own suits |
| Goblins, Cookie with his music box and toys | `scripts/combat/foe.gd`, `scripts/combat/cookie_foe.gd` | built in code (`Kit`) | the project's own | Greybox. Bodies from Drive are lane 2's |
| The 30 pieces of a homestead, Hearthfen's bench, the hunters' fire | `data/homestead_shapes.json` | the web game's own shapes (`web/src/game/world/homestead-view.ts`), written out by `tools/export_data.mjs` | the project's own | They fit the 2 m grid and each other, and a kind is one draw. Drive has benches, anvils, a bedroll and a campfire from several makers: none is a set, and none fits the grid. Better looks: open, lane 5 |
| Weapons and tools in the hand | `scripts/player/player.gd` | built in code (`Kit`) | the project's own | Greybox: open, lanes 2 and 3 |
| Hills, the copper hill, the ground and its caves, the deep | `scripts/world/`, `scripts/mining/` | made from a seed | the project's own | Stays code: the rock is dug point by point, and the land is made square by square round the hero |

## Pictures and letters

| What | Name and place | Source | Licence |
| --- | --- | --- | --- |
| Walls, roofs, wood, bark, the ground and its rock | `art/look/fabric_*`, `ground_*`, `wood_*` | 19 scans, 16 from Poly Haven and 3 from ambientCG, graded and packed by `tools/look/scans.py`; each is named in `CREDITS.md` | CC0 1.0 |
| Leaves, ferns, clouds, the plan of Hearthfen, the colours, roads and growth of the land | `art/look/leaves.webp`, `fern.webp`, `clouds.png`, `hearthfen_plan.png`, `over_*.png` | drawn by the web game's own code (`tools/look`) | the project's own |
| Where Hearthfen's roofs are, for the rain | `art/look/roofs.png` | read off `art/world/village.glb` by `tools/look/roofs.gd` | the project's own |
| The painted signs | `art/look/signs.png` | drawn by the web game's own code in Cinzel and Alegreya Sans | the project's own; the letters SIL OFL 1.1 |
| Title picture, HUD, controller buttons, the ring at a friend's feet | `scripts/world/curtain.gd`, `scripts/ui/` | drawn in code | the project's own |
| App icon and store pictures | `icon.svg`, `xbox-native/package/Assets/` | the project's own | the project's own |
| Titles and names | Cinzel 600, `scripts/ui/fonts/cinzel-600.woff2` | The web game's own copy (github.com/NDISCOVER/Cinzel) | SIL OFL 1.1, `LICENSE-Cinzel.txt` beside it; credited in the game |
| All other words | Alegreya Sans 500 and 700, `scripts/ui/fonts/` | The web game's own copy (github.com/huertatipografica/Alegreya-Sans) | SIL OFL 1.1, `LICENSE-AlegreyaSans.txt` beside it; credited in the game |
| Letters those two do not have | Godot's built-in Open Sans | Godot 4.8 | Apache 2.0 or SIL OFL 1.1 (Godot's `COPYRIGHT.txt`) |

## Sound

Every file with its source page: `AUDIO_ASSET_CREDITS.md`, `audio/CREDITS.md`, `Docs/audio/SFX_MANIFEST.md`,
`Docs/audio/AUDIO_MANIFEST.md`.

| What | Files (`audio/`) | Source | Licence |
| --- | --- | --- | --- |
| Music: Veyrmarch Chronicle, The Forgotten Kingdom, War of the Veyrmarch, The Grave King's Awakening | `music/` 4 | ElevenLabs Music, the owner's account | Starter plan terms, `Docs/audio/RIGHTS_ELEVENLABS.md`. **Held: not in the package until the owner confirms the licence** |
| Music: Battle Theme A, Battle Theme B for RPG, Sinister Boss Appears! | `music/cc0-*` 3 | cynicmusic, opengameart.org | CC0 1.0 |
| Effects and ambience not named below, 57 files | `sfx/`, `amb/amb_*` | ElevenLabs Sound Effects, the owner's account | `Docs/audio/RIGHTS_ELEVENLABS_SFX.md`. **Held: not in the package until the owner confirms the licence** |
| Steps on grass and stone 3 to 5 | `sfx/step_grass_*`, `sfx/step_stone_*` | Fantozzi, opengameart.org | CC0 1.0 |
| Steps on earth 3 to 5, `chop_3`, `ui_2`, `ui_3`, `deny_1`, `deny_2` | `sfx/` | Kenney, kenney.nl | CC0 1.0 |
| Steps on wood 3 to 5 | `sfx/step_wood_*` | TinyWorlds, opengameart.org | CC0 1.0 |
| `chop_4`, `chop_5`, `mine_3` to `mine_5`, `hit_l_4`, `hit_l_5`, `hit_h_3`, `hit_h_4`, `block_2`, `block_3`, `wolf_1`, `drip_1`, `drip_2` | `sfx/` | rubberduck, opengameart.org | CC0 1.0 |
| `wolf_2`; `thunder_1` | `sfx/` | CaveboyTup; WuxiaScrub, opengameart.org | CC0 1.0 |
| What plays where a recording is held: swings, shields, wounds, falls, fire, coins, anvil, horn, gate, growl, and the wind, birds, crickets, rain and stream; 39 takes and 5 loops | `free/` | Joseph Sardin, bigsoundbank.com; artisticdude, StarNinjas, rubberduck, TinyWorlds, Kenney, Jan Schupke, opengameart.org | CC0 1.0 |
| Instruments, themes, noise beds, and a new level and the hero's fall where their recordings are held | `synth/`, `themes/`, the rest of `amb/` | the game's own synthesiser | the project's own |

What is held is listed in `exclude_filter` in `export_presets.cfg`. Once the owner has confirmed a licence, take the files out of
that list and credit them in `AUDIO_ASSET_CREDITS.md`; `tests/audio` holds the two lists to each other.

## Programs in the package

| What | Source | Licence |
| --- | --- | --- |
| The engine | Godot 4.8, with the platform layer in `xbox-native/engine` | MIT |
| Shader compiler | Mesa NIR 25.3.1, from godotengine/godot-nir-static | MIT and others (Mesa's licence file) |
| OpenGL ES on Direct3D 11, for an Xbox One | ANGLE, chromium/7258, built by Microsoft's vcpkg (`xbox-native/engine/angle.py`) | BSD-3-Clause, The ANGLE Project Authors |
| `Microsoft.VCLibs.x64.14.00.appx` | Microsoft, from the Windows SDK | redistributable by Microsoft's terms |
