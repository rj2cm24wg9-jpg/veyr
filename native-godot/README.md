# Veyrmarch, native prototype (Godot 4.8)

**Godot is the primary engine and Xbox is the first target.** New work goes here. The Three.js game in `web/` is the
fallback and the reference for behaviour, art and design.

A playable slice of the game in a native engine: Hearthfen in greybox, a hill that can be dug anywhere, a sword fight and
the first boss. It stands alone. Nothing here changes the shipping game in `web/`, its saves or its realm.

## Run it

Get Godot 4.8 stable (the standard build, not .NET) from <https://godotengine.org/download>. Then, from the repository root:

```sh
godot --path native-godot                              # play
godot --path native-godot res://scenes/deep.tscn       # the deep: five layers of ore. R pick, J dig, C (LB + D-pad down) lay a stone
native-godot/tests/run.sh /path/to/godot               # every test, no screen or GPU needed (about 15 s)
node native-godot/tools/export_data.mjs                # after a change to items, ores, bosses or bindings in web/src
node native-godot/tools/export_data.mjs --check        # fails if the shared data is out of date
godot --path native-godot res://tests/shots.tscn -- /absolute/folder [preset]    # pictures and draw-call counts; needs a screen or xvfb
```

Without `run.sh`: `godot --headless --path native-godot --import` once, then
`godot --headless --fixed-fps 60 --path native-godot res://tests/tests.tscn`. The exit code is 0 only if every check held;
`run.sh` also fails on any script error.

## Controls

The shipping game's own layout, read from `web/src/game/`.

| Xbox | Does | Keys |
| --- | --- | --- |
| LS / RS | move / look | WASD, arrows / mouse |
| RT | attack, or mine with a pick in hand | J, left mouse |
| LT | block; parry in its first 0.22 s | F, right mouse |
| A, B, X, Y | target lock, dodge, interact, sword or pick | T, Space or K, E, R |
| LB / RB | hotbar | [ and ] |
| LB held + B | heal | H |
| L3 / R3 | sprint / first or third person | Shift / V |
| D-pad up / left | bag / journal | I / L |
| Menu | pause: save, options, controls, begin again | Esc |
| View, D-pad down / right, LB + X, A, Y, D-pad down | gear, craft, map, ember, steed, build, earthworks: mapped, and say "not in the native prototype yet" | |

Options, Controller page: every action except Menu, View and LB can move to any button, or to LB held with a button; the
action that was there takes the old place. Dead zones, camera curve, trigger point and stick swap are there too. In a menu
A chooses, B goes back and LB / RB turn the page, whatever the layout in play. Prompts show the button or the key, by what
was touched last. Holding the D-pad or a stick in a menu goes on moving. If the controller in use goes away, the game pauses
and says so. The rules are in `scripts/input/pad_layout.gd`; a new prompt is `PadGlyph.of("interact")`.

## On a television

Text is never under `HudLayout.TEXT` (27 pixels at 1080p), every part of the HUD stays inside the player's safe area, and the
HUD is put away while a menu is open. `tests/controller/` checks the real nodes at text sizes 80 to 140 % and edges 0 to 10 %.

## What is here

| | State |
| --- | --- |
| Digging | A 32 x 20 x 32 m density field at half-metre points, rounded rock, redrawn a chunk at a time. Pick tiers and ore drops are the live game's. You can tunnel in, and climb out. |
| The hills | Past the village floor the land is streamed: `wilds_shape.gd` says what it is, `terrain_stream.gd` draws it in squares of 32 m and up and keeps colliders near the hero. Detail follows the preset, and `detail_governor.gd` lowers it if frames stay late. Times: `tests/world/world_tests.tscn`. |
| Combat | Light attack, block, parry, dodge, lock-on, stamina. Goblins, and **Cookie** with the shipping peck's timing. No heavy attack, ember or beam. |
| Boss order | Cookie, Bram, Shift Below, Keeper of Tolls, Boe is enforced. **Only Cookie has a fight.** Keeper of Tolls has a name and a slot: the repository holds no design for it, so none was made up. |
| The Second Bell | Chapter one's beats, words and ids. It opens and closes no boss, as in the live game. |
| Inventory | Hotbar 7, backpack 20, with the live item ids and carry limits. No crafting, trading or moving stacks. |
| Saves | One local slot, with a backup copy. It will not overwrite a save from a newer version. It is **not** the web save and does not read or write one. |
| Look | Painted Dusk light and palette over simple shapes. No shipped models. Deep tunnels read as murky; they need textured rock. |
| Multiplayer, sound, touch controls | None. |

## GDScript, not C#

Godot 4 cannot export a C# project to the web, and browser play is a requirement. GDScript also needs no .NET SDK, and every
script here can be checked with one 140 MB binary and no editor. Its price is speed: the heaviest job, redrawing one chunk
of rock, took at most 17 ms on a 2.3 GHz server core with no GPU. If that hitches on a real device, that one function
(`dig_mesher.gd`) is what to move to a thread or to C++ (GDExtension).

## Bringing in Drive models

1. Search the Master Asset Library and the Meshy library first. Check the licence before the file enters the repository:
   Meshy is CC-BY-4.0 with credit in `CREDITS.md` and in the game; Quaternius packs stay quarantined, except where the
   licence register clears them. Mixamo clips go in baked into a model, never as raw files.
2. Clean it in Blender: metres, origin at the feet, transforms applied, facing +Z in the glTF file (then turned half round in
   the scene, since this project walks toward -Z). Export one `.glb`.
3. Put it in `native-godot/art/`. Godot imports it on opening, or with `--headless --import`. Suffixes on object names make
   colliders (`-col`, `-convcol`), and simpler distance meshes are made on import.
4. Replace the matching piece in `kit.gd` or `hearthfen.gd`. The colliders are separate boxes, so play does not change.
5. The files the web game ships are meshopt or KTX2 compressed for browsers. Start from the Blender source or the original
   `.glb`, not from those.

## Where it can go

**Xbox.** Godot has no public Xbox export, because console SDKs are under NDA. A real console build needs acceptance by
Microsoft (ID@Xbox, in a person's or company's legal name), then either a licensed port such as W4 Games' or a porting house.
Both cost money; no price has been checked. W4 has said it is donating console porting technology to the Godot Foundation, to
roll out some time in 2027 (<https://godotengine.org/consoles/>), which may be the £0 route. Dev Mode is for testing on your
own console. It is not a retail Xbox game, and nothing here works around that.

**Browser.** Possible, with the Compatibility renderer (WebGL 2). The scene has been drawn on that renderer on Linux, but no
web export has been built. Use the single-threaded export: it needs no special headers and is the safer one on Safari.

**iPhone.** Needs a Mac with Xcode, an Apple developer account for signing, and touch controls, which do not exist here yet.

**AWS credits.** They do not give a free GPU machine for building a game: under this project's rules they are for Bedrock
inference only. Godot does not need one. Everything here was built and tested on a machine with no GPU.
