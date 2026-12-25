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
| `scripts/input/` | The rules of the controller layout: who may hold which button, repair of a kept layout, stick and trigger curves. |
| `scripts/ui/` | HUD, menus, prompts, the controller keyboard. |
| `scripts/audio/`, `net/`, `gfx/` | Sound, co-op and chat, presets and effects. |
| `tests/` | One file for each area. All headless. |

## Rules of the house

- **`Realm` decides, nodes show.** A node asks the realm (`Game.ask("craft", {...})`) and draws the answer. Alone, the realm is
  in this process. In co-op the host's realm answers everybody, so nothing may change a bag, a flag or a boss except a rule.
- The host moves foes and bosses and holds the rock. Every player moves their own hero, and their console alone says whether a blow
  was dodged, parried or taken. `Net` is the connection, `Coop` what the game says over it; `TOGETHER.md` has the rest.
- Whatever a guest's console sends is looked at before it is used: its type, how far, how often, how hard.
- The world waits in a menu only while the player is alone in it (`Main.hold()`), so nothing may count on a pause.
- **Frame budget** at 60: 16.6 ms in all, scripts and physics under 5 ms on an Xbox Series S. So: no `load()` in play (preload
  or thread it), no `instantiate()` or `queue_free()` in a fight (use `Pool`), no work for every foe every frame when it can be
  shared over frames (`Tick`), no searching the tree or building strings each frame, meshes built on threads.
- Pieces that never move are joined by `Still.join()`. Repeated things are `MultiMesh`, by 32 m cell. Everything has a visibility range. Nothing small casts a shadow far away.
- A setting the player can change lives in `Settings`. Text a player reads is short and plain, and names controller buttons
  through `Pad.label()`, never by hand.
- A save made by any released build must load in every later one: add fields, never rename or remove them.
- A frame rate counts only from a named console or graphics card. A software renderer gives counts, not speed.
