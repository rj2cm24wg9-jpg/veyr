# Veyrmarch, native prototype (Godot 4.8)

**Godot is the primary engine and Xbox is the first target.** New work goes here. The Three.js game in `web/` is the fallback,
and the reference for ids, words, numbers, art and design. What plays today: Hearthfen in greybox and its whole first loop
(below), a hill that can be dug anywhere, a sword fight, the first boss, and all of it with friends on two to four consoles
(`TOGETHER.md`). It stands alone. Nothing here changes the browser game in `web/`, its saves or its realm.

## Run it

Get Godot 4.8 stable (the standard build, not .NET) from <https://godotengine.org/download>. Then, from the repository root:

```sh
godot --path native-godot                              # play
godot --path native-godot res://scenes/deep.tscn       # the deep: five layers of ore. R pick, J dig, C (LB + D-pad down) lay a stone
native-godot/tests/run.sh /path/to/godot               # every test, no screen or GPU needed (about a minute)
godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/core/test_systems.gd    # one file of them
node native-godot/tools/export_data.mjs                # after a change to items, ores, bosses or bindings in web/src
node native-godot/tools/export_data.mjs --check        # fails if the shared data is out of date
godot --path native-godot res://tests/shots.tscn -- /absolute/folder [preset]    # pictures and draw-call counts; needs a screen or xvfb
godot --path native-godot res://tests/loop/shots/loop_shots.tscn -- /absolute/folder    # the first loop, step by step
godot --path native-godot res://tests/story/shots/story_shots.tscn -- /absolute/folder    # the villagers and their quests
godot --path native-godot res://tests/hud/measure/hud_cost.tscn    # what HUD and menus ask of the graphics card; needs a screen or xvfb
```

A curtain (`scripts/world/curtain.gd`) stands before the world until the land is made and the graphics card has its programs for a
first fight. A new scene can use it with one line, as `scripts/main.gd` does; tests and pictures (`Main.saving` off) go without.

Without `run.sh`: `godot --headless --path native-godot --import` once, then
`godot --headless --fixed-fps 60 --path native-godot res://tests/tests.tscn`. The exit code is 0 only if every check held;
`run.sh` also fails on any script error.

## How it is put together

`scripts/main.gd` holds two lists. `SYSTEMS` are the parts that look after themselves: each is one script, made when the game
starts and found in `main.systems` by its file's name. `NOT_YET` is what the design has and the game does not, with the ticket
and the lane that bring it; the log says it once and `tests/core/test_systems.gd` names each one. A path in `SYSTEMS` that does
not load prints an error and fails the tests. A script that arrives fails them too, until its row moves from one list to the other.

What every part may use, all autoloads: `Play` (the journey being played, one place to ask), `Events` (what happened, for whoever
shows, sounds or counts it), `Game` (the realm's answers and the save), `Near` (what X does here), `Tick` (thinking shared out over
frames) and `Spare` (things made once and lent out). A new test is a file `tests/<area>/test_<what>.gd` that extends `Suite`.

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
| LB held + X | throw the ember, once Tanic has given it | Q |
| L3 / R3 | run, until the stick comes back / first or third person | Shift / V |
| D-pad up / down / left | bag / crafting / journal | I / O / L |
| LB held + D-pad up | write to friends | Enter |
| Menu | pause: save, settings, controls, play together, credits, start again; or the answer to a friend at the door | Esc |
| LB held + Y | build: A or RT place, X salvage, Y turn, LB / RB piece, D-pad up / down reach, B leave | see the panel |
| View, D-pad right, LB + A, D-pad down | gear, map, steed: mapped, and say "not in the native prototype yet" | |

Settings, Controller page: every action except Menu, View and LB can move to any button, or to LB held with a button; the
action that was there takes the old place, and the page says so. Attack, block and sprint are held down, so they never go behind LB. Dead zones, camera curve, trigger point and stick swap are there too. In a menu
A chooses, B goes back and LB / RB turn the page, whatever the layout in play. Prompts show the button or the key, by what
was touched last. Holding the D-pad or a stick in a menu goes on moving. If the controller in use goes away, the game pauses
and says so. The rules are in `scripts/input/pad_layout.gd`; a new prompt is `PadGlyph.of("interact")`.

## On a television

Text is never under `HudLayout.TEXT` (27 pixels at 1080p), every part of the HUD stays inside the player's safe area, and the
HUD is put away while a menu is open. `tests/controller/` checks the real nodes at text sizes 80 to 140 % and edges 0 to 10 %.
`tests/ui/test_hud_joined.gd` plays the real scenes and holds what can be read on the screen against the hero, the bag, the road
and the foe. Run it first when the HUD is changed for another; one that draws its own bars needs its readers taught.
The step card is shown in full for twelve seconds and then at 55 %, as the design page has it (4.2), beside the middle of the
picture; what tells that a quest is done stays over the hero's head. `tests/ui/test_quest_panels.gd` holds both to that.

## The first loop

What a new journey opens with, and what it pays, are the live game's own quest `q_bell` (`data/loops.json`). The card at the
top left says the step, what is still wanted and where; the gold mark stands over the place, or waits at the side to turn to.

1. **Read the noticeboard**, beside the road ahead. It is not a gate: Tanic can be met first.
2. **Speak to Tanic**, in Workshop lane. X hears each line; walking off agrees to nothing.
3. **Gather** two flint and a piece of wood, north of the palisade. Three to a place, back after 75 s.
4. **Make a Stone Knife** on the crafting screen. It goes straight into an empty hand.
5. **Show Tanic.** 80 XP, 10 crowns and the ember, once. Then the road leads on to the copper rocks north of the village and Cookie.

Falling wakes the hero in Hearthfen with everything still carried; with a friend about, the friend can pull them up first.
The game opens on the title (`scripts/ui/title.gd`): go on, one of four journeys, a new one with a name, settings. Tests and pictures open
`scenes/main.tscn` themselves. **Menu, Save and leave to the title** leads back.
**Menu, Start again** sets the journey aside and starts from the first step, with the ground whole and every foe standing. A journey
saved before the loop existed keeps its place: one that had already heard the knocks or beaten Cookie counts it as done. Rules: `scripts/play/first_loop.gd`. Played from end to end by
controller events in `tests/loop/loop_tests.tscn`.

## The village

Eleven of Hearthfen's people walk their live rounds, the miner's wife stands at her door. They say what they say in the live game: a
quest's own words, then news of the last boss to fall, once each, then their lines. Their longer conversations, the guards and the
background villagers are still to come. A gold stone over a head is work to offer, an ember one is work that can be paid. X hears them
out and agrees; walking off does not. Between two things X goes to the nearer, and to the one in front before the one behind; in first
person to what is looked at (`scripts/play/reach.gd`). Words, steps, levels and pay are the live game's (`data/quests.json`).

| Quest | From | Opens | What it asks | Pays |
| --- | --- | --- | --- | --- |
| Smoke and Bees | Old Penn | from the start | 4 fibre | 60 XP, 15 crowns |
| Copper for Mara | Mara | after Tanic, level 2 | 4 copper, from the rocks north of the village or the hill | 110 XP, 30 crowns, 2 bandages |
| Timber over Stone | Captain Bramble | after Tanic, level 2 | walk to the bridge's timber patch and back | 55 XP, 14 crowns |
| Where the Hearth Was Lit | Old Mabry | after Tanic, level 2 | find the hearth stone and the shrine | 65 XP, 12 crowns, a bandage |
| Smoke on Stilts | Edda | after Tanic, level 3 | find the camp, beat 2 goblins | 90 XP, 20 crowns, 2 bandages |

Several can be open at once. The journal chooses which one the card and the mark follow, or the road. Pay that finds no room in
the pack is kept, saved, and handed over when there is some. Sera's wolves wait for a wolf, and the rest for their places. The
rules are `scripts/story/quest_book.gd`, the people and talk `story.gd`, the places `quest_places.gd`; Main and Hud only ask.
Played by controller events in `tests/story/story_tests.tscn`. The noticeboard has the live one's notices, in its order and with its
words. What still differs from the live game: Sera's wolves and the road to Cookie are not on the board, and work that waits for Tanic
is only counted there; the place words of two quests, because the creek, the old veins and the forest paths are not here yet; no redcap at
the stilt camp; whoever fights the camp from afar has found it; and the world does not stand still while somebody talks.

## What is here

| | State |
| --- | --- |
| Digging | A 32 x 20 x 32 m density field at half-metre points, rounded rock, redrawn a chunk at a time. Pick tiers and ore drops are the live game's. You can tunnel in, and climb out. |
| The hills | Past the village floor the land is streamed: `wilds_shape.gd` says what it is, `terrain_stream.gd` draws it in squares of 32 m and up and keeps colliders near the hero. Detail follows the preset, and `detail_governor.gd` lowers it if frames stay late. Times: `tests/world/world_tests.tscn`. |
| Combat | Light attack, block, parry, dodge, lock-on, stamina. Goblins, and **Cookie** with the shipping moves, timings and three phases (`scripts/combat/cookie_foe.gd` on `boss_foe.gd`; not yet: his extra hurt from fire, and the heavy blow from behind). **Bram** waits at the ruined shrine once Cookie has fallen, with his maul runs, charge, leap, roots and goblins in three phases (`scripts/combat/bram.gd`; not yet: his poise, for want of a heavy blow). The ember flies and burns. No heavy attack or beam. |
| Boss order | Cookie, Bram, Shift Below, Keeper of Tolls, Boe is enforced. **Cookie and Bram have their fights; the other three do not yet.** Keeper of Tolls has a name and a slot: the repository holds no design for it, so none was made up. |
| The Second Bell | Chapter one, played through by the live game's rules (`scripts/story/second_bell.gd`; its walk is compared step by step in `tests/story/test_second_bell.gd`). It opens and closes no boss, as in the live game. |
| Inventory | Hotbar 7, backpack 20, with the live item ids and carry limits. Crafting by hand only (Stone Knife, Bandage), several at a time; no benches, trading or moving stacks. |
| Saves | One local slot, with a backup copy. It will not overwrite a save from a newer version. It is **not** the web save and does not read or write one. |
| Look | Painted Dusk light and palette over simple shapes. No shipped models. Deep tunnels read as murky; they need textured rock. |
| Sound | The village, its hero, friends, goblins, Cookie and Bram are heard: `scripts/audio/hearing.gd` listens to the scene and nothing in it has to call it. Nobody speaks aloud yet: no line is recorded. The recordings made with ElevenLabs are held (`ASSETS.md`). |
| Multiplayer | Two to four consoles on one home network share a world: heroes, foes, bosses, the ember, the hill and written messages. How it works, the two-console test and its limits: `TOGETHER.md`. Not yet tried on real consoles. |
| Touch controls | None in this scene. |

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
5. Add its row to `data/models.json` in the same commit: file, name, maker, licence, source, changes, kind, triangles, where
   it is used, lane. `tests/models` fails on a model with no row, a licence that may not be used, too many triangles, a pivot
   off the ground, or a picture over 2048 pixels or not compressed for the graphics card. An import with no window leaves
   pictures uncompressed: set `compress/mode=2` in each picture's `.import` file (and `compress/normal_map=1` for a normal
   map), and import again. A file with many shapes has the kind `set`; shapes from several makers go in `parts`. `Models.credits()`
   gives the lines for the Credits page in the menu. `tools/models/gather.py`, `tools/people` and `tools/places` are worked examples of step 2.
6. The files the web game ships are meshopt or KTX2 compressed for browsers. Start from the Blender source or the original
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
