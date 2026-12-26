# The playable people and their armour: how to add the next one

For whoever adds a person or a suit. The rights to what is there: `RIGHTS_PEOPLE.md`. The limits a file must keep: `ASSET_GATE.md`.

## The idea

- Every person has the same 52 joints (names, order, no rotation at rest) and is made from the same base mesh, so a point of one body has a known place on every other.
- A suit is fitted once to a reference body, then carried to each person. It ships as one file, with one shift of its points (morph target) per person.
- Bodies and suits are cut into numbered sections. What a suit covers is not drawn, so it cannot poke through and costs nothing.
- There are no animation clips. The procedural rig (`engine/rig.ts`) moves as it always did, and `engine/people-skin.ts` lays its pose on the realistic skeleton every frame.

| Step | File |
| --- | --- |
| Bodies as plain numbers | `tools/asset-pipeline/characters/extract_bodies.py` |
| People | `people.json`, `people_lib.py`, `build_people.py`, `preview_people.py` (same folder) |
| Suits | `armour_sources.json`, `fit_armour.py`, `fitlib.py` (same folder) |
| Packing | `pack.mjs` (same folder) |
| In the game | `web/src/game/cast.ts`, `play/gear.ts`, `play/wardrobe.ts`, `engine/people-cut.ts`, `engine/people.ts`, `engine/people-fit.ts`, `engine/people-circlet.ts`, `engine/people-skin.ts`, `engine/people-shade.ts`, `engine/people-hands.ts`, `engine/hall.ts` |

## Setting up

1. `bash tools/asset-pipeline/install-blender.sh` puts Blender 5.3.0 at `~/workspace/tools/blender/blender` (`$B` below). Run `npm ci` in `tools/asset-pipeline` and in `web`.
2. Install the MPFB 2.0.18 add-on from its zip: `$B --command extension install-file -r user_default -e mpfb.zip`.
3. Unzip the MakeHuman packs `makehuman_system_assets`, `skins01`, `skins02`, `suits02` and `bodyparts05` into
   `~/.config/blender/5.3/extensions/.user/user_default/mpfb/data`. Addresses: `RIGHTS_PEOPLE.md`.
4. Put the source figures in one folder, each named as in `armour_sources.json` plus `.glb`. They are not in the repository; `RIGHTS_PEOPLE.md` has their pages and checksums.

Only `extract_bodies.py`, `build_people.py` and `preview_people.py` need MPFB. Start those without `--factory-startup`, which would switch the add-on off.

## The commands

From `tools/asset-pipeline/characters`, with `$OUT` a folder outside the repository that has `people`, `suits` and `packed` in it:

```sh
$B -b -P extract_bodies.py -- $OUT/bodies.npz                                    # again after any change to people.json
$B -b -P preview_people.py -- $OUT corin                                         # optional: face and figure as PNG
$B -b -P build_people.py -- $OUT/bodies.npz $OUT/people corin                    # id[,id]
$B -b --factory-startup -P fit_armour.py -- $OUT/bodies.npz $FIGURES $OUT/suits leather   # set[,set]
cd .. && node characters/pack.mjs $OUT/people/corin.glb $OUT/packed/shared_player_corin_a --kind person
node characters/pack.mjs $OUT/suits/leather.glb $OUT/packed/shared_armour_leather_a --kind armour
```

Read what they print. A Python error does not make Blender exit with a failure: look for `Traceback`, and for the `OUT` line at the end.
Then copy both files of each pack (`…_a.glb`, `…_a_lod1.glb`) to `web/public/models/`.

## Axes and scale

Blender: metres, z up, facing −y, the wearer's left at +x. The game: y up, facing +z, left still +x; the exporter turns it.
In the shipped files positions are whole numbers of 1/12288 m. For a person that unit sits in the inverse bind matrices, for a suit in the scale of its node.
Nothing may lie further than 2.66 m from the origin; `pack.mjs` stops if it does.

## A new suit

### 1. Choose a figure

A textured `.glb` of one standing armoured person, with the licence written down **before** any work. It needs `diffuse`, `normal` and `orm` images. Good: arms a little away from the body, few
capes, straps and skirts. One good arm and one good leg are enough: the left half is mirrored. Its own hands and face are never used.

### 2. Measure its joints

Look at it straight from the front and from the side in Blender and read off the joints, in metres, feet at z = 0, left side only: `pelvis`, `neck`, `top` (crown), `shoulder`, `elbow`, `wrist`, `hand` (middle knuckle),
`hip`, `knee`, `ankle`, `toe`. A lopsided figure can give the right side as well (`elbowR`). This is the mapping: these points pose the reference body into the figure, segment by segment,
and the figure takes its skin weights from the body inside it. A joint a few centimetres off shows later as armour that bends in the wrong place.

### 3. Describe it in `armour_sources.json`

`figures` holds what is true of a figure, `sets` what a suit takes from which. A part of a set may repeat any figure field; the part wins.
A box is `[[x0, x1], [y0, y1], [z0, z1]]` in the figure's metres; ±9 means "no limit".

| Field of a figure | Meaning |
| --- | --- |
| `joints` | Step 2 |
| `shift` | Moves the figure, if it does not stand on the middle line. Applied first |
| `flip` | Swaps left and right, so that the good arm is the left one. Every later number is read after `shift` and `flip` |
| `mirror` | `false` keeps both halves; default: the left one, mirrored |
| `lat` | How much wider than the reference body the figure is: `all`, or per segment (`head`, `torso`, `arm`, `fore`, `hand`, `thigh`, `shin`, `foot`) |
| `floor` | Cut everything below this height: a plinth |
| `soles` | `true` closes the hole that the `floor` cut leaves under each boot, in a colour of the boot. Without it a rolling or fallen wearer shows hollow boots |
| `drop` | Boxes to cut away: weapons, capes. A cape hangs further back at the calves than at the shoulders: give each height its own box, or the box bites into the legs |
| `cap` | Boxes to cut away and close behind the cut: horns |
| `press` | Boxes in which whatever stands out of a smooth surface is pressed flat: the tongues of straps |
| `drop_tone` | Remove faces by colour: `chroma` (red over blue, at least), `hue` (from, to; 0 red, 0.5 brown, 1 yellow), `green` or `blue` (over the other two); `light` (the least green); `box` |
| `patch_tone` | The same tests, but the faces are repainted like their nearest neighbour. Both fields take a list of tests |
| `cuff`, `wrist` | Where the glove's cuff and the hand begin, as a share of the way from elbow to wrist. `wrist` is 0.93 if left out. What lies beyond it is thrown away |
| `boot` | Where the boot begins, as a share of the way from knee to ankle |
| `waist`, `hem` | Heights: a shell on the legs that reaches above `waist` is a skirt and belongs to the chest, down to `hem`, where it is cut straight |
| `skirt` | Boxes that belong to the chest whatever they hang near: loincloths, tabards. Wide enough for the whole cloth: one that is too narrow cuts it into rags. Faces that look outwards to the front or the back are kept though no skin lies behind them; a panel at the side is kept wherever the nearest skin faces the same way, as beside the thigh, however far it hangs from the leg |
| `breeches` | `false` leaves the breeches under a skirt with the chest piece. Otherwise what a skirt hides goes with the legs. Set it for plates that merely overlap (`mint-skeleton-knight`), and where the skirt is open at the sides |
| `legs_below` | Trousers that run into the belt: below this height the trunk belongs to the legs. Switches the `waist` rule off |
| `collar` | Height at which the helm parts from the collar. Left out, or 9: no helm is taken |
| `swing` | How much a skirt follows the thighs, 0 to 1 (0.85) |
| `soft` | Rounds of smoothing of the skin weights (6) |
| `crumbs` | Loose shells with fewer triangles than this are dropped (60) |
| `loose` | Extra room between skin and armour, metres (0) |
| `helm`, `helm_at` | Helm: the size to start from (1; it grows until it clears the skull), and a nudge in metres |
| `brim` | `[z, rise, crown]`: a hat that hides the eyes goes up by `rise` from its brim on, `z` above the neck joint, and its height is multiplied by `crown` |
| `brow` | `[z, wide, rise]`: the open edge of the helm over the brow, ragged where the figure's face was cut away, becomes one line `z` above the neck joint, `rise` higher at `wide` from the middle. Takes the edge's points within 4 cm of that line |
| `nasal` | `[wide, top, tip]`: a bar over the nose, `wide` to each side of the middle, between two heights above the neck joint. It is swung forward from its top until it clears each person's nose |
| `cowl` | How far a second shell inside the helm, such as the dark cloth in a hood, is moved back, metres, so that it ends behind the wearer's brow. What then runs on inside all five heads, or within 24 mm of an eye, is cut away: the game draws armour slightly nearer than it lies, so it would show in the corners of the eyes |
| `plug` | Boxes round holes that a cut leaves, such as where a pointed ear stood out of a hood (cut the ear by colour with `drop_tone` first): the edge is drawn together and gets a piece of the picture that looks like the cloth round it |
| `hug` | The furthest the plates may stand off the skin of the trunk, metres. For borrowed plates |
| `open` | Boxes to cut away once the figure is back in the resting pose, so in metres of the reference body: neck joint 1.583, shoulder 1.476, waist about 1.17, back at y > 0. Every figure whose cape has to go gets the same box here, and another figure's back plate |
| `comb` | `[box, wide]`, in the same metres: what hangs at the open edges in the box and is narrower than `wide` goes (rags of a cape, crumbs of a cut), and the edges that stay are drawn smooth |
| `lay` | The edges that `open` and `comb` leave come down to this distance from the skin, over 6 cm. A little more than the `hug` of the plates below them, so that they lie on those |
| `grade`, `grade_metal` | Colour of everything that is not metal, and of metal: `sat`, `tint`, `gamma`, `gain`. Without `grade_metal`, metal takes `grade` |
| `rough` | `[a, b]`: roughness × a + b |
| `metal_max` | The most metal a point may be (0.85) |
| `swap` | One cloth colour to another: `from`, `to`, `r` (how near counts) |
| `cool_to` | What glowing blue spots are turned into |

| Field of a set | Meaning |
| --- | --- |
| `parts` | Each with `src` (the figure) and `slots`; `sections` to take only some; `under: true` for borrowed plates that fill holes under the suit's own. A borrowed plate ends 2 to 3 cm under the edge it goes beneath |
| `slots` | The slots the whole suit has |
| `glove` | Every suit gets the same modelled hand, painted: `leather` colour, `plate` colour (if armoured), `rough`, `metal`, `bump`, `thick` (metres) |
| `lining` | What shows between the plates, on the body's own surface: one of `mail`, `quilt`, `leather`, with its colour |
| `standard` | Adds a standing collar round the neck, fitted to each person; the number is how far below the neck joint it reaches, metres (0.095) |
| `nape` | How steeply that collar rises behind the neck (0.22). Steeper for a closed helm that is open behind: nobody may look in at the visor and out at the nape |
| `hem` | Boxes, in metres of the reference body, in which open edges are drawn smooth at the very end: the lower edge of a helm that came away from its collar face by face |
| `cape` | How far down the back, from the neck joint, cloth that hangs 5 cm off the body does not count as cover, so the lining runs on under a cape |
| `neck` | Trims the plates round the neck: `z` above the neck joint, `tilt` (higher at the back), `r` (how far out), `back` (how far out behind, where a cape's band is to go too). `helm`: `[z, tilt]` of a cut along the helm's lower edge. `reach`: a piece of helm that stays lower than this above the neck joint is a scrap and goes (0.07) |

### 4. Fit it

`fit_armour.py` does this, and prints a line for most of it:

1. Cuts away what the boxes and colours name; cuts at cuff, wrist and boot; keeps the left half.
2. Poses the reference body into the figure and copies its skin weights. Faces that look at the skin (inner linings) and crumbs go; a patch of twelve faces or fewer that do is a crease of the outside and stays.
3. Sorts the rest into sections and brings it back to the resting pose. Breeches that a skirt hides are found here (`breeches … under the skirt` is their number) and go with the legs, so that the skirt ends at its own hem. Then `open` and `comb`.
4. Lifts it off the skin by a gap per section (`GAP`). Helms are scaled as a whole, never dented.
5. Carries it to each of the five and lifts it again. `moved mean … max …` is how far.
6. Adds glove, lining and collar, repaints, packs one 1024 px sheet, mirrors, writes one mesh with five morph targets. The lining runs on a little way under the plates, sunk by 5 mm there, so that it neither ends in sight nor comes through them.

If it looks wrong, start with the joints, then the `sections` line: a count of nothing where there should be armour means a wrong height or share.

| Section | Body | Suit |
| --- | --- | --- |
| Head | 0 face, 1 scalp, 4 eyes, 5 neck, 50 hair, 51 beard, 52 brows, 53 lashes | 0 helm |
| Chest | 10 tunic, 11 sleeve, 12 cuffed end of the sleeve, 13 belt | 10 trunk, 11 upper arm, 12 lower sleeve |
| Hands | 2 forearm, 3 hand | 20 cuff, 21 glove |
| Legs | 30 thigh, 32 knee, 31 shin | 30 thigh, 31 shin |
| Feet | 40 shaft, 41 foot | 40 shaft, 41 foot |

### 5. Pack it

`pack.mjs` reduces each group of sections to its own number of triangles (`BUDGET`), and removes slivers and scraps. On people the outline of a piece and the seams of the
texture are kept as long as they can be. On suits, whose texture lies in many small islands, edges may close across the seams: kept, they cost the plates up to 3 cm of their
shape. A corner that ends up on another island than the rest of its triangle gets a texture point of its own there (`corners brought home` is their number), or the triangle
would show everything that lies between the two.

| | Full | Light (`_lod1`) |
| --- | --- | --- |
| Person, triangles at most (gate) | 16,000 | lighter than full; today about 6,500 |
| Suit, triangles at most (gate) | 13,000 | lighter than full; today about 5,000 |
| Person: colour, relief, shine, hair | 2048, 1024, 512, 1024 px | 512, none, 256, 512 px |
| Suit: colour, relief, shine | 1024, 1024, 512 px | 512, none, 256 px |

`--level 0` or `--level 1` packs only the full or only the light one. Trousers, skin and linings that lie close under plate are sunk a little
in the light version, or they would come through its coarser surface; light helms stand 5 mm further out for the same reason, because their few
triangles cut across the round of the skull. A beard grown by the script (`shell_beard`) is a pile of like sheets: the light version keeps every
second one whole, 1.5 mm further out. Reduced like other hair, only its thin outer edges are left and the beard is gone.
In both versions a person's trousers sink a little where they go into the boots (`tuck`), 13 mm in the full one and 20 mm in the light one, and the wrists
where they go into the cuffs. Both are folded edges: the edge you see is a fold, and the open end of the cloth lies a few centimetres inside.

Hair is seen from both sides, and the game tells the sides apart by the winding of the triangles. The packer turns every triangle of hair that is wound
against its own normals; left alone it is lit as if from behind and shows as a dark or bright patch.

Textures become KTX2, everything else is packed with meshopt. The light version is for the player's own body on Low and for other players below High.

### 6. Hook it into the game

1. `engine/people-cut.ts`: a new letter in `SUITS`, its name in `SuitId`, and what is true of it: `closed` (helm hides the face), `gorget` (closes round the throat), `greaves` (plate to the ankle), `tall` (boots to the knee). This is the only place that decides what is hidden.
2. `play/wardrobe.ts`: the letter in `OWN`, under the middle of the item's id (`arm_home_bronze_head` is `home_bronze`).
3. `play/gear.ts`: the same key in `STYLE_OF`, with the **old** style nearest to it. Older clients read only the old code, so its six letters, `lishbg`, never change. Items with a set bonus are read by their `set` instead, and that name has to be one of the old styles.
4. `engine/people.ts` needs nothing: it finds the file by the suit's name.
5. The test that names every set (`play/wardrobe.test.ts`), and `SUITS` in `web/scripts/people/matrix.mjs`.
6. A register row for each of the two files: add the set to the list in `register.mjs` and run it (`node tools/asset-pipeline/characters/register.mjs`; again after every repack, `--check` only looks). A line in `CREDITS.md` and `THIRD_PARTY_NOTICES.md`, the evidence in `RIGHTS_PEOPLE.md`.

The game sends both codes to other players: `ar` (old) and `as` (this one). Nothing about them is saved.

## A new person

1. `people.json`: `macro` (build, age, height), `targets` (`folder/name` of MPFB's shape files, 0 to 1), `skin`, `eyes`, `eyebrows`, `hair` or `null`, `beard` or `null`.
   Optional: `eyelashes`, `moustache`, `stubble`, `moust` (how strong on the lip), `shell_beard` (grown by the script), `scars`, `relief` (skin), `strand` (contrast of the hair), `even` (for a hair picture that is painted darker and darker towards the tips: one brightness from root to tip). `_ref` is the body suits are fitted to: do not touch it.
2. Everyday clothes: each person has an outfit of their own ("Their own clothes", below). `build_people.py` wants it to be there.
3. The new id goes **last**, in the same place, in all of these. They are the order of the shifts in every suit: `PEOPLE` in `fit_armour.py`, `FITS` in `engine/people.ts`, `PEOPLE` in `scripts/people/matrix.mjs`, `FITS` in `engine/people.assets.test.ts`.
4. Run `extract_bodies.py`, then build the person, then **fit and pack every suit again**: each needs one more shift. Such files need **new names** (`_a` becomes `_b`, in the packer, in `file()` in `engine/people.ts` and in the register): the service worker answers `/models/` from what a player already has, so new code would meet old files. The same goes for any other change to the order of shifts, sections or joints.
5. `cast.ts`: `PersonId`, `CAST` and `personOf`. Who someone is is read from `body`, `hair` and `beard` of the saved look. No look that is saved today may change into someone else, and it must still name the same person with `beard` missing.
6. `ui/people-copy.ts` (name and words), `STANCE` in `engine/hall.ts` and `OUTFIT` in `engine/people.ts` (colours of sleeves, belt, trousers and boots). The type checker asks for all three.
7. Register rows (`register.mjs`), credits and evidence, as for a suit.

Skin, hair and coat colours need no files: hair is packed as neutral grey, the tunic is undyed wool, and `tints` in `people.ts` multiplies them.

## Their own clothes

In the game (Godot, Xbox first) each of the five wears clothes that nobody else has, made from models of the project's Drive, Meshy first. The browser version, now the backup, keeps the one tunic
its files were made with. From `tools/asset-pipeline/characters`:

```sh
$B -b --factory-startup -P outfits.py -- $OUT/bodies.npz $FIGURES $OUT/outfit corin       # who[,who]: fits the outfit to its wearer
$B -b -P build_people.py -- $OUT/bodies.npz $OUT/people corin $OUT/outfit                 # puts it on
```

`outfits.json` has two lists. `figures` says what a source model is: its file, scale and joints (measured as for a suit), which of its faces are what (`tell`, by place and by the colour of
its picture), what to `drop`, and what to take out along a line drawn by hand (`outline`: a neck in its collar, an arm in its armhole). `people` says what each wears, the outermost part first:

| Key | What it does |
| --- | --- |
| `coat`, `dye`, `rough` | Which cloth takes the player's coat colour, which is given another colour here, and how matt a section is |
| `gap`, `close`, `least` | How far off the skin, by section; the shoulders of a coat made for spread arms come down to `close`; nowhere, not between two points either, is it less than `least` |
| `under`, `to` | This part goes below the first one, and only so much of it is kept under the coat's edge; nothing of it is kept lower than `to` above the hips |
| `retell` | Faces of a hem that hang over the thighs, and were taken for trousers, are told again as coat |
| `level`, `smooth`, `welt` | A ragged hem comes down to one line; an edge cut through a coarse mesh is drawn smooth; a sewn roll goes round the armholes |
| `trousers`, `strips` | The colour of the plain trousers under everything, and of the cloth behind what stands open |

What to know:

- **Whatever is worn under a coat moves as the coat does** (`together`), skin that lies under cloth gives way by some millimetres (`sunk`), and an outfit's own trousers lie down under coat and boots (`tucked`). Without that a
  raised arm pulls the shirt through the coat.
- A web of cloth between sleeve and side, as figures with spread arms have it, is cut away, and a lining from the wearer's own skin takes its place (`armpits`, `lining`).
- Section 13 is the belt and all that is worn under the coat; it stays when no breastplate is on. No strip of the coat may carry a leg's section, or a leg piece would take it away.
- Look at it close up and moving: hip, armpit, neck and shoulder. Faults there do not show from afar, nor in the rest pose.

## One garment over another

Suits are fitted to bodies, but people keep wool of their own on wherever a suit has no piece, and wool is thicker. `engine/people-fit.ts` settles
who goes under whom, once for each person and pair, when they are first dressed; `overAndUnder` in `people.ts` says which rule applies:

- **Let out** (`letOut`): a breastplate's skirt over trousers or over another suit's leg piece; the wearer's tunic over a leg piece.
- **Drawn in** (`drawIn`): sleeves into gauntlets and under a breastplate's sleeve, trousers into tall boots, a leg piece round the hips under whatever hangs over it.
- **Stood in** (`standIn`): the shaft of the wearer's own boot goes down into a plate shoe.
- **Laid over** (`layOver`): hair that falls down the back goes over the breastplate, about two centimetres of it clear, and hangs on from an edge that stands out.

What hangs from the waist also moves by its own rule (`skirt` in `people.ts`): it takes as much of the thigh's turn as trousers do at the same height, and its middle
follows two extra joints, `SkirtFront` and `SkirtBack`, which `PersonSkin` turns with the leg that is further forward or back, the rear one with a bent shin too.
The back of a suit's skirt is one sheet that follows `SkirtBack` alone; its front opens with the thighs. None of this needs anything in the files.

Where two layers touch, the outer one is drawn as if it were a little nearer (`lift` in `people-shade.ts`): 1 cm for whatever a suit is made of, 2.5 cm more for what hangs, and 1 cm for hair below the neck when there is a breastplate under it. Only the depth changes, not the place. The matrix draws by the same rule (`NEARER`).

The gold circlet has no file: `engine/people-circlet.ts` lays a band round each head, over the hair.

Hair needs no shade painted into any picture: `underHair` in `people.ts` works out, once for each person file, how much of the sky the hair hides from
every point of skin near it, and the point's colour is darkened by that much. A new head of hair gets its soft edge without any work.

## Poses, hands and what is carried

- `PersonSkin.sync()` runs after the pose of the frame is set. Limbs follow the rig's; trunk, neck and head keep the person's own posture. `Spine1`, collarbones, toes and fingers are worked out there, and the feet are put on the ground.
- Every person is scaled to the rig's height, so reach and hit tests are the same for all.
- Someone whose file is late or refused is not missing for long: after `MISSED` milliseconds (`people.ts`) the rig's own plain figure stands in, in the world and in the hall, and goes when the person arrives. The wait belongs to the file, so changing armour or colours meanwhile does not start it anew; in the hall a file the host refuses holds nobody else up. When the picture quality changes, everyone stays in the version they had until all of the other is there.
- How each of the five stands on the choice screen is `STANCE` in `engine/hall.ts`; `PersonSkin.stance` takes it. In the world everybody stands the same way.
- **Sockets stay on the rig.** `gripL` and `gripR` are moved into the fist while the person is worn. `holder("foreL")` is where a shield hangs. Things that hung on a rig bone move to an anchor at the visible joint. A hand closes when its socket holds something visible.
- **Two hands.** `secondHold` in `play/weapons.ts` says for each family how far up the haft from the right fist the left one takes hold (below it for a greatsword, whose grip runs on to the pommel). `PersonSkin` then puts both hands on whatever the right one holds, in blows, on guard and at work, and lets it out only as far as the shorter arm reaches. A shield on the arm keeps the left hand to itself. A new long weapon needs plain haft at that height, no broader than 7.5 cm or than it is in the first hand: a test in `people-hands.test.ts` measures every item in the game. Where Low has a small version of its own (`held-look.ts`), name the painted file in `PAINTED` there and both are measured.
- **From one move into the next.** An arm goes over joint by joint (`lay`), and its elbow is on the side that follows from where the hand is (`elbow`). A test in `people-skin.test.ts` breaks blows off half way, lets guards and charges go, and allows no greater leap from frame to frame than the game's own one-handed swing makes.
- `styleOf` in the same file names the families with moves of their own: the bow, the staff, and the spear, which thrusts. Staffs and spears are carried upright with the foot on the ground, level at a run. How long they are below the fist is read off the model.
- First person (`people-hands.ts`) cuts its arms out of the same files. There is no second model to make.
- Materials: `people-shade.ts` adds skin, eyes, soft hair and metal in the shade to three's own material. A new file needs nothing for it, as long as its mesh is called `body` or `hair` (a person) or is the only one (a suit).

**A sword that comes as one matt picture**, blade and hilt together, looks like painted wood. `steel` on its entry in `engine/weapons01.ts` draws whatever is painted a cold grey as steel (`bareSteel` in `engine/surface.ts`).
`light` brings the paint to the grey of worked steel, `cold` is the bluest it may be and still count: try values on the hands page below, with the blade held to the light.

## A new shield

`node characters/shields.mjs <folder with the library files> ../../web/public/models <name>`, from `tools/asset-pipeline`. An entry in its `SHIELDS` table says how high the
shield is, how many triangles it keeps (the gate allows 3,000; the six have 900 to 1,300), where the bar for the hand is, and how it is painted. The run prints the line for
`GLB_HELD` in `play/weapons.ts`. Where the library has nothing that fits, build it: `blender -b --factory-startup -P characters/ward.py -- <folder>/ward.glb` makes the Grave Iron
Ward from nothing (a fine model, a plain one under it, and the difference baked into three pictures; about ten minutes), and `shields.mjs` packs it like the others. Then:

- add the id at the end of `SHIELD_SENT` there, or other players see a plain wooden one; the order is what goes over the wire, so never change it;
- add the file to `KTX2_URLS` in `engine/models.ts`, and a row to the loop in `register.mjs`.

Nothing has to be said about armour: `PersonSkin.straps` measures what is worn on the arm and hangs the shield that much further out.

**Pictures.** Only the colour picture is marked sRGB. A bump or shine picture marked as colour turns the whole surface away from the light, and it comes out nearly black.
`ktx.mjs` marks them, and `shields.test.ts` and `people.assets.test.ts` read the marks off the shipped files (`wronglyMarked` in `engine/people-files.ts`).

## Checks

From `web/`:

```sh
npx tsc --noEmit -p .
node --test src/game/cast.test.ts src/game/play/wardrobe.test.ts src/game/engine/people*.test.ts
npm run check:assets              # the asset gate, then the scan for broken normals
npm run build && npm run check:bundle
```

`people-cut` looks at what is drawn and hidden in every mixture of pieces, `people.assets` at the files themselves (order of the shifts, sections, seams), `people-fit` at every suit over and under every person's own clothes.
`check:bundle` also fails if the people, the hall or the first-person hands are downloaded at the start: reach them only with `import()`.

## Look at it

These need a dev server (`npx vite --host 127.0.0.1 --port 5180 --strictPort`, from `web/`). They draw with the game's own code, but without a graphics card: the counts are true, the speed is not.

```sh
node scripts/people/stage.mjs job.json out.jpg       # any person, suit and move, in a grid
node scripts/people/hands.mjs job.json out.jpg       # the same in first person
node scripts/people/picker.mjs --out folder          # creation and character list, four screen sizes, measured
node scripts/people/hall.mjs job.json out-prefix     # the hall alone, one picture for each shot
node scripts/people/matrix.mjs run full 1/50 folder  # one of the 45 full suits, or one of the five in their own clothes, through every move, measured
node scripts/people/matrix.mjs report folder         # table.md, worst.json and pictures of the worst looks
```

A job for the stage; `flat` paints the wearer red and the suit green, which shows every hole and everything that pokes through:

```json
{"w":300,"h":520,"cells":[
  {"who":"isolde","code":"sssss","action":"heavy","at":0.4,"weapon":"wpn_iron_sword","yaw":25},
  {"who":"hallam","code":"-l---","flat":true}]}
```

`code` is head, chest, hands, legs, feet; `-` is an empty slot. `"sun":180` beside `cells` turns the light to the backs. All fields: `Cell` in `scripts/people/stage.ts` and `hands.ts`.
The hands page is lit like the game at ten in the morning if the job says `"day":[3.1,0.35,1,1.66]`: sun, sky, reflections, exposure, on Medium and High. On Low it is `[2.5,0.85,1,0.98]`. `__veyr.lights()` tells them for any other hour.
`matrix.mjs` has four sets: `full`, `light`, `single` (one piece alone) and `mixed` (121 mixtures). `1/50` is the first of 50 parts, so parts can run side by side.
What it found last is in `PEOPLE_COMPATIBILITY.md`.

Two players at once, each on the other's screen, dressed and undressed, fighting, gone and back again (from `web/`, about eight minutes without a graphics card):

```sh
npm run mp:build && node scripts/remote-person-mp-check.mjs --quality low      # --shots folder for pictures
```

Before calling a suit done, look at it on the broadest and the slightest person, front and back, standing, in `heavy`, in `dodge` and riding (`"ride": true`), alone and mixed with bare slots, then once in the real game on a phone-sized screen.
