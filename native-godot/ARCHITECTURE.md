# Veyrmarch in Godot: how it fits together

Godot 4.8 stable, GDScript with static types, Jolt, Forward+. **Xbox Series X|S is the first target** (Developer Mode,
`xbox-native/`), Windows and Linux desktop are for testing. The browser game in `web/` is the backup and the reference:
read it, never change it from here.

## Units, axes, places

- Metres, seconds, radians. **Positions are the web game's own, unchanged**: Y up, +Z north, +X east as `web/` has it. Both
  engines are right-handed, so nothing is mirrored or turned.
- `yaw` 0 faces +Z: `Vector3(sin(yaw), 0, cos(yaw))`, and `rotation.y = yaw`. Every model faces +Z.
- The world is a set of **zones** (`data/zones.json`: eleven lands and the caves). A position is a zone and a place **in that
  zone's own coordinates**. The web game's `ox` offsets are for reading its data only: `Zones.split(world_x)`.
- One zone is in the tree at a time. The next one loads on a thread before it is needed.

## Who owns what

| Folder | Holds |
| --- | --- |
| `data/` | Tables written by `tools/export_data.mjs` from `web/src`. Never edited by hand. Ids never change. |
| `art/`, `audio/` | Converted or baked from `web/` by `tools/`. Pictures as `.webp` or `.png`, sound as `.ogg`. |
| `shaders/` | The painted look: ground, water, leaves, skin, sky. |
| `scripts/core/` | Tables, settings, saves, zones, the bus, pools, the frame clock. |
| `scripts/rules/` | `Realm`: every rule of the game (bag, craft, loot, quests, bosses, trade), ported from `web/server/schema.sql`. No nodes. |
| `scripts/hero/`, `foes/`, `bosses/`, `npc/` | Who moves and fights. |
| `scripts/world/`, `dig/`, `build/` | Zones, sky, weather, water, digging, homestead. |
| `scripts/ui/` | HUD, menus, prompts, the controller keyboard. |
| `scripts/audio/`, `net/`, `gfx/` | Sound, co-op and chat, presets and effects. |
| `tests/` | One file for each area. All headless. |

## Adding a system

- A system is a node with a script listed in `Main.SYSTEMS`. It is added if the file is there, and talks to the others only
  through `Events` (what happened), `Game` (who, where, what is around, `ask()`) and `Interact` (what the X button does here).
- What it must remember goes in its own `to_data()` and `from_data(d)`: `Main` keeps them in the save under the script's name.
- `Game.world` is the zone. Every zone answers `height_at`, `surface_at`, `water_at` and `bounds`. `Game.foes` is what can be
  fought, `Game.friends` the other players, `Game.offers` what can be used.
- `GameData.table("shops")` reads `data/shops.json`. The script that wrote it from `web/src` sits in `tools/`.
- Tests: `tests/<area>/test_<what>.gd` extends `Suite`, run with `tests/run.sh <area>`. Pictures: `tests/<area>/shots.gd` extends
  `Pictures`, taken with `tests/shoot.sh <folder> <area>`.

## Rules of the house

- **`Realm` decides, nodes show.** A node asks the realm (`Game.ask("craft", {...})`) and draws the answer. Alone, the realm is
  in this process. In co-op the host's realm answers everybody, so nothing may change a bag, a flag or a boss except a rule.
- The host moves foes and bosses. Every player moves their own hero.
- **Frame budget** at 60: 16.6 ms in all, scripts and physics under 5 ms on an Xbox Series S. So: no `load()` in play (preload
  or thread it), no `instantiate()` or `queue_free()` in a fight (use `Pool`), no work for every foe every frame when it can be
  shared over frames (`Tick`), no searching the tree or building strings each frame, meshes built on threads.
- Repeated things are `MultiMesh`, by 32 m cell. Everything has a visibility range. Nothing small casts a shadow far away.
- A setting the player can change lives in `Settings`. Text a player reads is short and plain, and names controller buttons
  through `Pad.label()`, never by hand.
- A save made by any released build must load in every later one: add fields, never rename or remove them.
- A frame rate counts only from a named console or graphics card. A software renderer gives counts, not speed.
