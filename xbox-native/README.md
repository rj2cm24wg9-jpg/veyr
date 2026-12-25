# Veyrmarch for Xbox Developer Mode

The Godot game (`native-godot/`) as an ordinary Xbox app package. No console SDK and no paid licence: the package is a
Universal Windows app, which Developer Mode installs from the Device Portal. Godot has no such export, so this folder adds it.

| Folder | What it is |
| --- | --- |
| `shared/veyr_host.h` | The one border between the two halves. Plain C, only grows at the end. |
| `host/` | `Veyrmarch.exe`: window, system events, pads, and a report screen that says in plain words what went wrong. |
| `engine/` | `veyrmarch_engine.dll`: official Godot at the commit in `version.json`, our `platform/uwp`, and a patch. |
| `package/` | Manifest, logos, `make.ps1` (package and sign), `prove.ps1` (install, start, photograph). |

`.github/workflows/xbox-native.yml` builds everything on GitHub's free machines and leaves the package as `Veyrmarch_xbox`.

**What the automatic run proves:** the package installs, and the game starts and draws, inside an app container on Windows with a
software renderer. **What it does not prove:** that it runs on a console, or how fast. Only a start on the console does.

On the console hold **View + Menu** while the app opens for the report screen. The type must be **Game** (Dev Home, View details):
an App gets 1 GB of memory and less than half of the graphics card.

Before the first scene the engine makes one small texture (`preflight_uwp.cpp`). When the console refuses it, the report screen says so
instead of a crash, and `start.log` has a `Graphics check:` line with what decides how textures are made.
`sh xbox-native/tests/run.sh` tries the parts of the host that need no Windows.

The logs are in `LocalState\logs` (Device Portal, File explorer): `start.log`, `start-1.log`, `crash.txt`. Extra engine
arguments can be put in `LocalState\engine-arguments.txt`.

To change the engine: `python xbox-native/engine/prepare.py <folder>`, edit there, then write `git diff` back to `patches/`.
