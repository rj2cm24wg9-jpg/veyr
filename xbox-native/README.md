# Veyrmarch for Xbox Developer Mode

Godot is Veyrmarch's primary engine and the Xbox comes first; the browser game (`web/`) is fallback and reference only.

The Godot game (`native-godot/`) as an ordinary Xbox app package. No console SDK and no paid licence: the package is a
Universal Windows app, which Developer Mode installs from the Device Portal. Godot has no such export, so this folder adds it.

| Folder | What it is |
| --- | --- |
| `shared/veyr_host.h` | The one border between the two halves. Plain C, only grows at the end. |
| `host/` | `Veyrmarch.exe`: window, system events, pads, and a report screen that says in plain words what went wrong. |
| `engine/` | `veyrmarch_engine.dll`: official Godot at the commit in `version.json`, our `platform/uwp`, and a patch. |
| `package/` | Manifest, logos, `make.ps1` (package and sign), `prove.ps1` (install, start, photograph). |
| `tests/` | `run.sh` for the parts that need no Windows, `like_a_console.ps1` for a start with a console's manners. |

`.github/workflows/xbox-native.yml` builds everything on GitHub's free machines and leaves the package as `Veyrmarch_xbox`.

**What the automatic run proves:** the package installs, and the game starts and draws, inside an app container on Windows with a
software renderer, also with a stand-in for the console's driver (below). **What it does not prove:** that it runs on a console,
or how fast. Only a start on the console does.

On the console hold **View + Menu** while the app opens for the report screen. The type must be **Game** (Dev Home, View details):
an App gets 1 GB of memory and less than half of the graphics card.

## What a console's driver does not forgive

Learnt from 0.2.7.0 on a Series X, from two other Godot builds on a real Xbox ([godot-xbox](https://github.com/a-zhirnov/godot-xbox) and
[xbox-engine-test](https://github.com/sjb9999/xbox-engine-test), both MIT) and from emulators that run there as apps. Godot does some of
it on its own: look here when the engine is updated.

- **No pipeline library.** `CreatePipelineLibrary` and `GetCachedBlob` do not fail, they take the graphics card away. Every texture,
  buffer and root signature after that fails with `0x887a0005`. By all that is known, this was the crash of 0.2.7.0; godot-xbox met it too.
- **One queue, of the drawing kind,** for drawing and for filling the card's memory, **and one thread at a time that gives it work.** With a
  copy queue, or with loading threads beside the picture, the console sometimes never said that it had finished: the game stood still.
- **No buffers in memory that the processor and the card share** (`GPU_UPLOAD` heaps). A game stood still while it wrote to them.
- **No SDFGI, no VoxelGI.** The console's own shader compiler crashes on one of their shaders, at the start of Forward+. They are left out of
  the engine (`GI::init`), so no scene may use them. If it crashes on another shader, the log names that one and the game goes on without
  it. Without a shader that works something out, only an effect is missing; without the one that draws the land, the land is black.
  An effect that leaves its own picture black must be left out then, as ambient shadows (`ssao_is_usable`) and FSR (`is_usable`) are:
  TAA and FSR 2 are not, and the game uses neither. Look at this before you turn on one of them or an effect that is new here.
- **The window says 1920 × 1080 even on a 4K television,** as several ports found. So the television's mode decides how large the picture
  is (`picture_uwp.h`), up to what the web game gives a console: 2560 × 1440 on a Series X, 1920 × 1080 on the others. At 3840 × 2160 a
  game used more of the card's memory than it was given, and stood still; above that the card is taken away. The console stretches it.
- **An Xbox One has shader model 5.1 only,** and its driver refuses the newer shaders (DXIL) that Forward+ and Mobile are made of: 0.2.61.0
  did not start there. `graphics_choice_uwp.cpp` asks before the engine starts. Below 6.2 it takes the Compatibility renderer: OpenGL ES
  3.0 by ANGLE on Direct3D 11, which has feature level 10.1 on an Xbox One. The log's line `Renderer:` says which and why. "Simpler
  graphics" changes nothing there. `--rendering-method gl_compatibility` tries it on any machine.
- **No textures of three 32-bit channels, no tearing, no experimental features.**
- **No enhanced barriers,** whatever the driver offers, until somebody has seen them work on a console (`barriers_uwp.h`).

`tests/stand_in.c` is a `d3d12.dll` with these manners and with the limits of a Series S. The job "like a console" puts it into the
finished package and starts that nine times: as an Xbox One without shader model 6; with Direct3D's debug layer, which must have no error to tell; with a picture larger than its
window and, for one second, no memory to upload with, after which no upload may be lost; losing the card while the renderer starts, while
the title screen is loaded, and in play, which must all end in the report screen; with a compiler that crashes on every tenth shader, which
the game must outlive; with one that crashes on every shader for computing, and the land must still be lit; and with a crash in play, of
which the next start must tell by itself. With it the unchanged 0.2.7.0 fails as it did on the console, in the same function.

## When it stops

Before the first scene the engine sends one small texture to the card and back (`preflight_uwp.cpp`): the `Graphics check:` lines in
`start.log`. When the system takes the graphics card away, the log and the report screen have one line with the cause,
`Cannot go on: The system took the graphics card away while …: reason …, memory …`. All errors after it are only its consequence.
When the picture stands still, look for `The graphics card has not answered for 5 seconds: it is at … of …`.

After a crash or a start that failed, the next start opens the report screen by itself (`host/last_start.h`): a photo of it and of its Log
page is enough. It opens at any start with View and Menu held; if the game was closed without a crash report, it says that too.

The logs are in `LocalState\logs` (Device Portal, File explorer): `start.log` and `crash.txt`, and of the start before `start-1.log` and
`crash-1.txt`. So after a crash fetch them before the game is opened again; if it was, take the two with the 1. One more start, and
`start-1.log` is another one. Extra engine arguments can be put in `LocalState\engine-arguments.txt`:

| Argument | What it does |
| --- | --- |
| `--rendering-method mobile` | Simpler graphics; the report screen's X does the same. |
| `--picture=1920x1080` | The size of the picture, whatever the television shows. At most 3840 x 2160. |
| `--trace-graphics-card` | When the card is lost, `Graphics card:` lines say what it was doing (`D3D12_AUTO_BREADCRUMB_OP`). Costs a little speed. |
| `--try-enhanced-barriers` | Uses them if the driver offers them. |
| `--gpu-validation` | Direct3D's debug layer, where the system has one. A debugger hears it (`tests/listen.cpp`), the log does not. |

To change the engine: `python xbox-native/engine/prepare.py <folder>`, edit there, then write `git diff` back to `patches/`.
