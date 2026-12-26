# Veyrmarch on Xbox (Developer Mode)

A small UWP app (WinUI 2, WebView2, x64) that opens the live game, <https://veyrmarch.vercel.app>, full screen.
The game itself is not in the package: a web deploy reaches the console the next time the app starts, and saves,
settings and multiplayer are the web game's own. Xbox mode in the console's Edge browser stays as the fallback.

**0.1.6.0 installs and starts on a Series X, but was too slow to play there.** The repair is in the live game and waits for a retest:
[RETEST.md](RETEST.md). What is tested today is listed at the end.

| File | Does |
| --- | --- |
| `Veyrmarch/App.xaml.cs` | Turns off the mouse pointer and 200% scaling, draws to the screen's edge, keeps B from closing the app, gives the page time to save on suspend |
| `Veyrmarch/MainPage.xaml.cs` | WebView2, the "no connection, press A" and "not running as a game" screens; only the game's own address may open |
| `Veyrmarch/PadBridge.cs` | Reads controllers with `Windows.Gaming.Input`; vibration |
| `Veyrmarch/Bridge/diag.js` | Renderer and frame rate report |
| `counts.json` | Which workflow file counted each `major.minor`, so that a rename cannot reuse a version |
| `run.json`, `FIRST-RUN.md` | How far a CI run goes (preflight or package), and the order for the first real Windows run |
| `tools/preflight.ps1`, `tools/package.ps1`, `tools/sign.ps1`, `tools/prove.ps1` | Rehearsal before the build; signing and re-versioning; making `ship\`; the install and update test |
| `test/dry.test.mjs`, `test/dry/` | Runs the whole package job with stand-ins for Windows, once as it should go and once for each way it can break |
| `test/five.test.mjs` | Refuses in `tools/*.ps1` what only PowerShell 7 understands: all but signing runs in Windows PowerShell 5.1 |
| `tools/toolchain.mjs`, `toolchain.json` | Which Visual Studio, Windows SDK and shipped Microsoft packages the build may use |
| `tools/say.mjs`, `tools/say.ps1`, `tools/explain.mjs` | How a failed check reports itself |
| `tools/nuget.mjs`, `nuget.json` | Which NuGet packages may be compiled in, by fingerprint |
| `tools/version.mjs`, `tools/prove.ps1`, `tools/check.mjs`, `released.json` | The next version number, the install and update test, whether a copy is whole, the versions handed out |
| `Veyrmarch/Bridge/bridge.js` | Makes them a standard web gamepad, so `web/src/input` (mapping, remapping, sensitivity, dead zones, invert, vibration) works unchanged |

## Get a package

The `xbox` workflow builds one on a push that touches the shell, once `run.json` says `package`. It says `preflight` now, so no push makes a
package; both kinds of run need Charlie's go-ahead ([FIRST-RUN.md](FIRST-RUN.md)). Open a green package run,
download **Veyrmarch-Xbox-0.1.N.0** and unzip it: the `.msix`, its certificate and the packages it depends on.
Versions rise with each run ([RELEASE.md](RELEASE.md)), and installing a newer one keeps the app's saves. **Uninstalling deletes them.** The player
key (Settings) brings back online characters only; Single Player worlds stay on the console, and the game's "Save to file" is
untested in the shell. The app and Edge keep separate saves on one console.

## Install and first check

[INSTALL.md](INSTALL.md), written for an iPhone and the console. It is also in the download as `INSTALL.txt`.

## App or Game

UWP packages made outside Microsoft's game programme cannot say in `Package.appxmanifest` that they are games: the
console decides. As an app it gets 1 GB and a share of 45% of the graphics chip; as a game, 5 GB and all of it
([Microsoft](https://learn.microsoft.com/en-us/windows/uwp/xbox-apps/system-resource-allocation)). INSTALL.md says how to
set it. The shell reads its memory limit at launch and says so if it is running as an app.

## What is drawing the game

`Bridge/diag.js` shows the WebGL renderer's name, the frame rate and the size drawn, over the running game: by itself on
the first launch of each version, and whenever both sticks are held in for 1.5 s. **GPU** is the graphics chip, **SOFTWARE**
the processor. The last report is kept in the app's `LocalState/renderer.json`. Hidden, it does nothing each frame. It also says which step
the game is on, for how long, and what went wrong in the page (never a player key).

The game reads the controller once a frame. The bridge shows a press until the next frame is over, even if it was let go of
before that, so a slow frame does not swallow it. [RETEST.md](RETEST.md) has the measurements and the state of 0.1.6.0.

Microsoft's pages do not say whether WebGL in WebView2 on Xbox uses the graphics chip, so this is the evidence.

## Addresses

Opens `https://veyrmarch.vercel.app/?platform=xbox`. Only that address can open, redirects included: the game signs in
with a player key and never leaves its own address. The parameter marks the visit; `bridge.js` is what starts Xbox mode.

## Signing

CI makes a certificate for each build and deletes its private key straight after signing. Only the public `.cer` is in the
download. Updates match on the package's name and publisher (`CN=Veyrmarch`), so a new certificate should still update the app;
CI's update test checks that on Windows, and no console has tried it yet.

## Tested so far

`node --test xbox/test/*.mjs` (the bridge against the game's own controller code, and the renderer report). CI builds, signs
and checks the package, then installs and starts it on Windows and reads its renderer report back. The update test
(`tools/prove.ps1 -Step update`) has been written but has not run yet: the next build is its first. Memory, frame rate,
sound, controller focus and suspend on a real console are unmeasured.
