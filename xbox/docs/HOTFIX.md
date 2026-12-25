# 0.1.6.0 on Series X: main menu shows, very slow, cannot enter a world

**A web fix is live; whether it cures the console is not yet known.** Nothing here counts as fixed until it is seen working on the console.

## The web fix that is live (#289)

[#289](https://github.com/rj2cm24wg9-jpg/veyr/pull/289) (head `cd259a4d`) is merged. Production was at `e6304b63`, which
holds it, on 25 Dec 2026. The live site, driven with 0.1.6.0's `bridge.js`, starts on Low at 640x360. **Not seen on a console.**

| On the installed 0.1.6.0 | |
| --- | --- |
| **Changes** | The console's first run of it starts on Low, also over the stored `high`; a later pick is kept |
| | The world is drawn at 1280x720 on Low, 640x360 if the renderer names itself as software, and never above the console's ceiling |
| | Nothing is drawn behind the loading screen or the title's painting; a slow scene behind character select and create is drawn less often |
| **Does not change** | The package: app or game mode, its memory limit, which renderer WebView2 gets, what `renderer.json` holds |
| | A second canvas, 1067x600, drawn at the same size as before |
| | The long freeze while a world loads (below) |

Time in headless Chromium, drawing in software, with 0.1.6.0's `bridge.js` values. **For comparing builds only, never a
console's speed.** "Before" is `9b6b446e`, the commit the fix branched from.

| | Before | With the fix |
| --- | --- | --- |
| Title ready | 88 s | 7 s |
| World entered | 221 s | 59 s |
| Longest freeze up to the title | 19.7 s | 1.9 s |
| Longest freeze while entering the world | 7.6 s | 11.6 s |

A freeze is a stretch in which the page answers nothing. On the console, expect presses to be ignored while a world loads.

### What was run on `cd259a4d`

| Check | Result |
| --- | --- |
| Types, assets, decisions, seed (no diff), build, bundle size | pass |
| Unit tests | 8682 pass, 0 fail, 1 skipped |
| Browser: smoke, save import, region loading | pass |
| Browser: HUD layout | 6 lines FAIL at 568x320, and one script error; **the same on `9b6b446e`** |
| Multiplayer (`mp`) | MPT-02 failed once (one client sent nothing), then passed 2 of 2 reruns. MPT-04, 05, 07, 09, 11, 15, 21 fail on both |
| Not run | black-frame, endings, music, location notice and map, benchmark, sim |

**Short presses may be lost in the world** while frames are long: tap and nothing happens, so hold the button a moment
([VALIDATION.md](VALIDATION.md#audit-of-7c929565-candidate-after-289)). Seen only in headless Chromium.

The package itself is untouched by a web deploy: `0.1.6.0` still passes its package checks.

## Shell fixes still owed (for the shell's owner)

Files are on `claude/eager-ritchie-ur8szf`. None of this is written or tried. None of it blocks playing 0.1.6.0; all of it
blocks a package above it.

| File | Change | Guard that proves it |
| --- | --- | --- |
| `xbox/Veyrmarch/Bridge/bridge.js` | At the start of the page, on every launch and outside the `platform === null` block: get a WebGL2 renderer name (give the context back with `WEBGL_lose_context`). With no WebGL2, or a name matching `diag.js`'s `SOFT`, set `veyrmarch.quality` and `veyrmarch.preset` to `low`. On a graphics chip, change nothing | `software drawing starts on Low`; `a graphics chip keeps the player's own quality` |
| `xbox/Veyrmarch/Bridge/bridge.js` | In the same case, set `scale` to `0.7` inside the `veyrmarch.gfx` object, keeping its other fields (the menu offers 0.5, 0.7, 0.85 and 1) | `software drawing starts at 0.85 of the resolution or less` |
| `xbox/Veyrmarch/Bridge/diag.js` | Add `quality: localStorage.getItem("veyrmarch.quality") \|\| "not set"` to `report`, inside a `try` | `renderer.json holds what is needed to judge a slow start` |

Two things to decide before writing it:

- With #289 live, a `scale` of 0.7 multiplies with its 640x360, giving 448x252. Using 0.85 gives 544x306.
- As written, a software renderer is put back to Low at each launch, over the player's own pick. #289 keeps the pick.

Check with `node xbox/validate/validate-package.mjs --source xbox/Veyrmarch`. CI: [CI_GUARD.md](CI_GUARD.md).

## Get the evidence (no new package, nothing to delete)

**First close Veyrmarch completely and open it again** with the console online: the web fix below is live, and a running game
keeps the old page.

1. **Dev Home > highlight Veyrmarch > View button > View details > App type.** If it is not **Game**, set it, close Veyrmarch
   fully and start it again. As an app it gets about 1 GB and a small share of the graphics chip.
2. Start Veyrmarch and wait a minute on the menu. A box should show at the top (hold both sticks in to show it). **Photograph it.**
3. Device Portal > **File explorer** > LocalAppData > `Veyrmarch.Shell_…` > LocalState > **renderer.json**. Send it.

| The box or `renderer.json` says | Where the fault is | New package? |
| --- | --- | --- |
| NOT RUNNING AS A GAME, or memory limit under 3072 MB | The console setting | No |
| SOFTWARE | WebView2 in the shell is drawing on the processor | Yes, a shell change, unless the web can avoid it |
| NO WEBGL2 | Shell or console WebView2 | Probably yes |
| GPU, running as a game, few frames a second | The game is too heavy for this browser | No: a web fix reaches the console on restart |
| GPU, good frame rate, menu still dead | Web input or loading code | No |
| No box at all | The shell's scripts did not run | Yes |

`node xbox/validate/validate-package.mjs --report renderer.json --version 0.1.6.0` judges the file.

## What has been checked without a console

- The package's `bridge.js` and `diag.js` match the source. Driven with them in headless Chromium against the live site, the
  D-pad moves the menu, A opens Single Player and the character list loads. No failed requests. World entry was not traced.
- Headless draws on the processor, so it says nothing about speed.
- The package saves `veyrmarch.quality` = `high` for Series X on first launch; the live web fix overrides it once.

## If a package above 0.1.6.0 is needed

- [ ] Safe Startup passes: check with `--source` ([VALIDATION.md](VALIDATION.md#safe-startup-every-package-above-0160)). Today's shell fails three guards (above).
- [ ] Version above 0.1.6.0; name `Veyrmarch.Shell` and publisher `CN=Veyrmarch` unchanged.
- [ ] `node xbox/validate/validate-package.mjs <new folder> --source <shell>` with no `FAIL`. Read its certificate and dependency lines.
- [ ] Install **over** 0.1.6.0 with Device Portal **Add**. **Never uninstall**: Single Player worlds are kept in the app.
- [ ] Dependencies: if the line says they are the same files, the console has them already.
- [ ] After it: app type still Game, the character list still holds the same characters.

**Signing.** Each CI build makes a new self-signed certificate, so the new one will differ. The workflow now has a step for
"an update under another certificate keeps its files and starts", but no CI run has included it yet, and it would test
Windows, not an Xbox. If the console refuses the update: stop, send the code, do not uninstall.
