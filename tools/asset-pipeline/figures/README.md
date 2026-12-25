# Figures: a still sculpt becomes a foe or a beast

A Blender tool gives the sculpt bones, skin weights and clips. `pack.mjs` paints its coat for the game and packs it twice:
`<file>.glb` and `<file>_lod1.glb` for Low. Both read one entry of `figures.json`, which holds every body the game wears.

| The source | The tool | In the entry |
| --- | --- | --- |
| a still sculpt on two legs | `figure.py`: the stock skeletons' bones and clips | (nothing) |
| a still sculpt on four legs | `fourlegs.py`: the bones and clips of a beast that has them | `"kind": "fourlegs"`, `kit` |
| a body with bones and clips of its own, many paints, too many triangles | `rigged.py`: one paint, its own clips | `"rigged": true` |
| an animal with bones, clips and coat of its own | `beast.py`: only made ready for packing | `"kind": "beast"` |
| a thing that does not move of itself, a helm | `prop.py`: its stand cut away, sized, set on its lowest point | `"kind": "prop"`, `scale`, `crease` (degrees from which an edge stays sharp, 50) |

```sh
B=~/workspace/tools/blender/blender; cd tools/asset-pipeline
$B --background --python figures/figure.py -- figures/figures.json NAME[,NAME] <raw dir> ../../web/public/models <stage dir>
node figures/pack.mjs figures/figures.json NAME[,NAME] <raw dir> <stage dir> ../../web/public/models
```

About ten seconds each per figure. `rigged.py`, `beast.py` and `fourlegs.py` take the same arguments without the models dir. The raw
sculpts stay in the Drive library; `Docs/art/ASSET_REGISTER.csv` names each one. Four sources are made ready first, into
`<raw dir>/prepared/`, by the scripts in `prepare/`: the black guard's dyed coat and closed fist, the two keep knights' closed fists, and
the folds in Finlay's cloak.

## An entry

Axes are Blender's: metres, Z up, the figure faces **-Y**, **+X is its left hand**. All numbers are read off the sculpt as it
stands on its own lowest point, plinth included; scale and plinth are taken care of. A `.l` joint given alone is mirrored.

| Key | What it says |
| --- | --- |
| `src`, `file` | the sculpt; the name of the model it becomes (`shared_mob_<name>_a`) |
| `turn`, `shift` | degrees about Z, and metres, if the sculpt does not face -Y or stand on the middle |
| `floor` | height of the plinth's top: everything below is cut away |
| `drop` | shapes to throw away (a prop, a bird on the shoulder, the horns of a helmet); the holes they leave are closed |
| `joints` | `top` (crown of the skull, not of the hat), `neck`, `chest`, `hips`, and for each side `shoulder elbow wrist fist hip knee ankle toe`, all in the middle of the limb |
| `clips` | `dead` (shambles, fights with a weapon), `caster` (the same, and casts), `living` (walks upright, fights), `mage` (the same, and casts), `boss` or `deadboss` (all a duel asks for: guard, dodge, sweep) |
| `thick` | radius of a limb where it differs much from a man's (`{"upperarm": 0.035}`, also `"hand.r"`, `trunk`, `chest`, `hips`, `head`) |
| `rigid` | shapes that belong wholly to one bone: a weapon to `hand.r`, a shield to `lowerarm.l` or `hand.l`, a helmet to `head` |
| `bar` | shapes that may not go to the limbs named in `of`: a wide robe that hangs nearer to the hands than to the hips |
| `armpit` | the height below which the upper arm is parted from the body as well: a wide sleeve then swings free instead of dragging the robe along |
| `skirt` | a robe or tabard that hangs over both legs: `top`, `bottom`, `share` of the thighs' swing, `wide` |
| `chains` | loose cloth, a tail, a braid: `points` from the root down, `gate` shapes that say which vertices, `parent`, `stiff`, `damp`, `air` |
| `hold` | clips in which the arms keep the pose they were sculpted in, 0 to 1 per side: a staff held upright, a bow |
| `pose` | arms set by hand in part of a clip: `{"Spellcast_Raise": {"l": [upper arm, forearm], "r": [..], "in": [t0, t1], "out": [t0, t1]}}`, directions seen from the chest (-Y is forward), times 0 to 1. Something held upright stays upright |
| `from` | a clip taken from another: a spearman chops by thrusting (`{"1H_Melee_Attack_Chop": "1H_Melee_Attack_Stab"}`) |
| `armed` | hands that hold a sculpted weapon or shield (`"r"`, `"l"`, `"lr"`): the game hangs nothing more in them. Leave a hand out and it takes the weapon the foe is given in the code |
| `wrist` | a last turn of a hand: `{"r": [x, y, z, degrees]}` |
| `narrow`, `calm` | how far wide arms are let down, and how far the walk's high steps are calmed |
| `scraps` | loose bits smaller than this many faces, made where two parts were cut apart, are thrown away (160) |
| `grade` | the coat: `sat gain contrast tint`, `hollow` (dark in the folds), `wear` (bare edges), `mud mudTop mudColour` |
| `grade`, for plate | `plain` (0 to 1) takes off the studio lamps the sculptor painted on metal; `patina` (0 to 1) lays soot and `rust` (a colour) over it in patches, thickest where no sky reaches, and dulls it there; `dents` presses hammer marks this many metres deep into a relief that is flat (0.002). Low mirrors nothing, so there the lamps stay on and most of the rust stays off |
| `spots` | paint put on by hand, in metres of the finished body: `[{"at": [x, y, z], "r": [rx, ry, rz], "colour": "#..", "share": 0.9, "both": true}]`. Full in the middle, gone at the rim; `both` paints the other side too. Eyes, brows and hollow cheeks for a face the sculptor left blank |
| `dye` | a cloth colour changed: `hue` range in degrees, `sat` from, `to` a colour, `keep` its light and shade, `raise` times that light first (dark hair dyed fair keeps its strands), `below`/`above` a brightness (0 to 1), `from`/`up` heights of the finished body, `near` one place on it (`{"at": [x, y, z], "r": [rx, ry, rz]}`) |
| `glow` | what shines of itself: `hue` range, `sat`, `value`, `colour`, `gain` |
| `finish` | `rough` (towards matt) and `metal` (times) |
| `aim` | the floor of brightness: `{"cloth": 0.075, "metal": 0.2}` (`clothLow` for the light body alone). A coat whose middle tone lies under it is raised to it, folds more than highlights. Sculptors paint for a studio; in the game's dusk an unraised coat is a black hole |
| `dull` | how far bare metal is darkened in the light body, which has no metal map |
| `spread`, `heat` | times a bone's pull is spread over the skin (160; more is softer), and how strongly it holds on nearby (1) |
| `ease` | times the patch over a hole left by `drop` is smoothed (3) |
| `crumbs` | loose parts of fewer faces than this are thrown away at the start (40) |
| `swell` | a knob made smaller or larger about its middle: `[{"at": [x, y, z], "r": .., "by": 0.5}]` halves it |
| `look`, `crown` | where the sculpt's face points and its head's up, if it does not look straight ahead |
| `strands` | the share of small loose parts (hair) that the light body keeps, so that they do not eat its triangles |
| `doubleSided` | cloth without a back |
| `tris`, `light`, `size`, `normalSize`, `relief` | triangles (10,000), triangles on Low (2,800), texture sizes (1024), strength of the relief |

Only for `rigged.py`: `paint` recolours a cloth by its name. Only for `beast.py`: `size` makes a bone's flesh larger
(`{"Neck1": 1.2}`), and `above` throws away loose parts that reach over this height (a hind has no antlers).

### On four legs

`kit` is the file of the beast whose bones and clips are taken over; `clips` are named as they are there. The joints are read
off a side view as `[y, z]` (facing -Y): `hips back chest neck nape head nose`, `tail1` to `tail6`, and for one side
`shoulder.l elbow.l wrist.l toe.l`, `hip.l knee.l hock.l hindtoe.l`, with `ear.l eartip.l` as `[x, y, z]` if the ears stand up.
The middle of each leg from the front is found by itself. `hang` (0 to 1) says how far a tail held high in the sculpt is let down to
the kit's own; `calm` ties a bone to its parent (`{"Ear": 0.5}`). `mouth` cuts the sculpt's shut mouth open along its lip line and gives it a jaw, teeth and a tongue (`corner`, `lip`, `teeth`, `paint`, `wide`).

A shape is `{"box": [[x,x],[y,y],[z,z]]}`, `{"a": [..], "b": [..], "r": ..}`, `{"path": [[..],[..]], "r": ..}` or
`{"disc": [..], "normal": [..], "r": .., "deep": ..}` or `{"side": [point], "normal": [..]}` (all that lies on that side of a plane), any
of them with `"keep"`: a shape left out of it. Where a wide sleeve was sculpted touching the robe, `bar` the arm from the robe's side of the
plane between them.

## What goes wrong, and the cure

| Seen | Cure |
| --- | --- |
| A weapon bends or drags cloth along | make it `rigid`; a thin `path` along its shaft does better than a box |
| The body tears or stretches beside an arm | the arm touched it in the sculpt: check `thick` and the elbow; the tool cuts what only touches |
| Bits float in the air | raise `scraps`, or widen the `rigid` shape to take them in |
| A shield is cut in two or swings wild | give its plane as a `disc`; belt it to `lowerarm.l`, not to the hand, if the arm runs behind it |
| A robe splits between the legs | `skirt`, with a larger `share` towards the hem |
| The feet drag plates of plinth | raise `floor` a centimetre |
| Fists open or weapons point wrong | check `wrist` and `fist` joints first, then `wrist` turns; a third direction in `pose` turns the hand |
| An arm keeps its `pose` for the whole clip | that is what `pose` does without `in` and `out` |
| Joints, `drop` and `rigid` miss after a `shift` | `shift` moves the mesh before they are read: read them off the moved sculpt |
| A dark `dye` comes out grey | lower its `keep`; dye the trim first and the cloth second |
| A long robe wades through its own legs | `thick` of `foot`, `lowerleg` and `upperleg` at -1: the robe then follows the hips and the `skirt` |
| A chain swings for ever | `damp` about as large as `stiff` |
| Paws orange or white on a dark beast | lower `mud`: the coat is raised to its `aim` after the mud is on |
| Plate looks like porcelain | `plain`, `patina` and `dents`, a lower `gain` and a lower `aim` for `metal` |
