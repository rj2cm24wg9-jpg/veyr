# VEYRMARCH

The Sealed Continent. A third-person dark-medieval action RPG for **Xbox**, made in **Godot 4.8**.

Dig, forge, build and fight, from the village of Hearthfen outward: alone, or with friends on up to four consoles in one home.

**Current milestone: the Godot game on Xbox Series X|S in Developer Mode.** The web build is the reference.

| Folder | What it is |
| --- | --- |
| [`native-godot/`](native-godot/README.md) | **The game.** Everything new is made here |
| [`xbox-native/`](xbox-native/README.md) | The Xbox app: Godot's port to the console, the app around it, the signed package |
| [`web/`](web/README.md) | The Three.js game in a browser: the backup, and the reference for behaviour, data and assets. Live at veyrmarch.vercel.app |
| `Docs/` | Design, art and licence papers. Most were written for the web game |
| `tools/` | The asset pipeline (Blender, glTF, textures), voice and MCP helpers |
| `legacy/` | A Unity project that was never opened, and old root documents |

## Play it on a computer

Get Godot 4.8 stable (the standard build, not .NET) from <https://godotengine.org/download>, then:

```sh
godot --path native-godot
```

A controller is best. Keys: WASD and the mouse, J attack, F block, Space dodge, E interact, Esc menu. The whole table is in
[`native-godot/README.md`](native-godot/README.md#controls).

On Linux this fetches the exact build the project is made with, and checks it:

```sh
"$(native-godot/tools/engine.sh)" --path native-godot
```

## Play it on an Xbox

The newest package, its certificate and the steps are in the project's Google Drive, folder **Ready to Install**. Every push to `main`
also leaves one on GitHub: Actions, `xbox-native`, the artifact `Veyrmarch_xbox`. It needs a console in Developer Mode; it is not a
shop release. What has and has not been seen on a console is written in
[`native-godot/CHANGELOG.md`](native-godot/CHANGELOG.md).

## Work on it

| Read | For |
| --- | --- |
| [`CLAUDE.md`](CLAUDE.md) | The rules everybody works by |
| [`native-godot/ARCHITECTURE.md`](native-godot/ARCHITECTURE.md) | How the game fits together |
| [`native-godot/MIGRATION.md`](native-godot/MIGRATION.md) | What of the web game is in Godot, what is not, and how to bring it over |
| Notion, "Veyrmarch — Game Brain" | The plan, the tickets and the decisions. It wins over older papers |
| [`Docs/design/`](Docs/design/MASTER_GAME_DESIGN_BIBLE.md), [`Docs/art/`](Docs/art/ART_DIRECTION_BIBLE.md) | What the game is, and how it should look and feel |
| [`TOOLCHAIN.md`](TOOLCHAIN.md) | Tools |

```sh
native-godot/tests/run.sh "$(native-godot/tools/engine.sh)"      # every test; no screen or graphics card needed
```

GitHub runs the same on every push that touches the game (`godot`), and builds the Xbox package for `main` (`xbox-native`).

## Branches and backups

- `main`: the game. It always runs.
- `legacy/threejs`: the complete browser version as it stood on 25 December 2026. `backup/threejs-2026-12-25` is the same commit, never
  to be moved.
- GitHub is the source of truth. Google Drive holds copies of the project and the installable Xbox releases.

## Licences

[`CREDITS.md`](CREDITS.md), [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), [`AUDIO_ASSET_CREDITS.md`](AUDIO_ASSET_CREDITS.md), and for
what goes into an Xbox package [`native-godot/ASSETS.md`](native-godot/ASSETS.md).
