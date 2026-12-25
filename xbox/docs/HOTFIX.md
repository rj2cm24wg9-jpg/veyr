# 0.1.6.0 on Series X: main menu shows, very slow, cannot enter a world

**Not fixed and not explained yet.** Nothing here counts as fixed until it is seen working on the console.

## Get the evidence first (no new package, nothing to delete)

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
- The package saves `veyrmarch.quality` = `high` for Series X on first launch. **A web fix that only changes the default will
  not reach this console**: it has to override the stored value, or the player lowers it in Settings.

## If a package above 0.1.6.0 is needed

- [ ] Safe Startup passes: check with `--source` ([VALIDATION.md](VALIDATION.md#safe-startup-every-package-above-0160)). Today's shell fails three of its guards.
- [ ] Version above 0.1.6.0; name `Veyrmarch.Shell` and publisher `CN=Veyrmarch` unchanged.
- [ ] `node xbox/validate/validate-package.mjs <new folder> --source <shell>` with no `FAIL`. Read its certificate and dependency lines.
- [ ] Install **over** 0.1.6.0 with Device Portal **Add**. **Never uninstall**: Single Player worlds are kept in the app.
- [ ] Dependencies: if the line says they are the same files, the console has them already.
- [ ] After it: app type still Game, the character list still holds the same characters.

**Signing.** Each CI build makes a new self-signed certificate, so the new one will differ. The workflow now has a step for
"an update under another certificate keeps its files and starts", but no CI run has included it yet, and it would test
Windows, not an Xbox. If the console refuses the update: stop, send the code, do not uninstall.
