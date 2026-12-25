# Veyrmarch on Xbox (Developer Mode)

A small UWP app (WinUI 2, WebView2, x64) that opens the live game, <https://veyrmarch.vercel.app>, full screen.
The game itself is not in the package: a web deploy reaches the console the next time the app starts, and saves,
settings and multiplayer are the web game's own. Xbox mode in the console's Edge browser stays as the fallback.

**Not yet run on a console.** What is tested today is listed at the end.

| File | Does |
| --- | --- |
| `Veyrmarch/App.xaml.cs` | Turns off the mouse pointer and 200% scaling, draws to the screen's edge, keeps B from closing the app, gives the page time to save on suspend |
| `Veyrmarch/MainPage.xaml.cs` | WebView2, the "no connection, press A" and "not running as a game" screens; only the game's own address may open |
| `Veyrmarch/PadBridge.cs` | Reads controllers with `Windows.Gaming.Input`; vibration |
| `Veyrmarch/Bridge/bridge.js` | Makes them a standard web gamepad, so `web/src/input` (mapping, remapping, sensitivity, dead zones, invert, vibration) works unchanged |

## Get a package

The `xbox` workflow builds one on each push to a `claude/xbox-**` branch that touches this folder. Open the run,
download **Veyrmarch-Xbox-0.1.N.0** and unzip it: the `.msix`, its certificate and the packages it depends on.
Versions rise with each run, and installing a newer one keeps the app's saves. **Uninstalling deletes them:** first copy
the player key (Settings) somewhere safe. The app and Edge keep separate saves on one console; the player key joins them.

## Install

1. Console in Developer Mode, signed in, with Device Portal turned on in Dev Home.
2. In Device Portal, **Add**: choose the `.msix`, then add every other `.appx` or `.msix` from the folder as a dependency.
3. **Set it to run as a game.** An app gets 1 GB of memory, a game 5 GB, and the package cannot ask for this itself. In
   Device Portal's settings tick **Treat UWP apps as games by default** (or set Veyrmarch's type to Game in Dev Home),
   then restart the app. If it was missed, the app says so before the game opens.

## First check on the console

Launch with sound on · no "running as an app" screen · picture reaches every edge · every button once · B never closes
the app · controller off and on again pauses and resumes · play, quit, relaunch: the save is there · Xbox button and
back · ten minutes without closing itself. Write down the frame rate setting and anything that looks wrong.

## Tested so far

`node --test xbox/test/*.mjs` (the bridge against the game's own controller code), and in CI: builds, is signed, holds
no key, installs and starts on Windows. Memory, frame rate, sound, controller focus and suspend on a real console are unmeasured.
