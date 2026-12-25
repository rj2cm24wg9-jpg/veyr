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

## Safe Startup: where each guard stands

Shell guards were run on `d135b61a` (its scripts are what 0.1.6.0 was built from). No other branch changes the shell.
The web candidate is `claude/determined-noether-2ud854` at `fc6994b4`: **not merged or deployed**. It was built and run with
0.1.6.0's `bridge.js` in headless Chromium, which draws in software.

| Guard | Shell today | Web candidate `fc6994b4` (no new package) |
| --- | --- | --- |
| Software drawing starts on Low | FAIL | Meets it: Low on the console's first run of it, also over a stored `high`. A later pick of High is kept |
| Software drawing at 85% resolution or less | FAIL | Meets it: 640x360 drawn, against 1600x900 on `main`. A second 1067x600 canvas is unchanged |
| A graphics chip keeps the player's quality | pass | Differs on purpose: resets to Low once on every console, then keeps the player's pick |
| `renderer.json` tells GPU from software | pass | No change |
| `renderer.json` records the quality in use | FAIL | No: that is the shell's report |
| Controller reaches the menu | pass | Bridge unchanged; its slower drawing behind menus is unit tested only here |

On `main` under software drawing the quality also ends as Low, after the title screen's automatic step-down, but only once
High has been loaded, and still at 1600x900. CI: [CI_GUARD.md](CI_GUARD.md).

## What has been checked without a console

- The package's `bridge.js` and `diag.js` match the source. Driven with them in headless Chromium against the live site, the
  D-pad moves the menu, A opens Single Player and the character list loads. No failed requests. World entry was not traced.
- Headless draws on the processor, so it says nothing about speed.
- The package saves `veyrmarch.quality` = `high` for Series X on first launch. A web fix that only changes the default would
  not reach this console; one that overrides the stored value, as `fc6994b4` does, would.

## If a package above 0.1.6.0 is needed

- [ ] Safe Startup passes: check with `--source` ([VALIDATION.md](VALIDATION.md#safe-startup-every-package-above-0160)). Today's shell fails three guards (table above).
- [ ] Version above 0.1.6.0; name `Veyrmarch.Shell` and publisher `CN=Veyrmarch` unchanged.
- [ ] `node xbox/validate/validate-package.mjs <new folder> --source <shell>` with no `FAIL`. Read its certificate and dependency lines.
- [ ] Install **over** 0.1.6.0 with Device Portal **Add**. **Never uninstall**: Single Player worlds are kept in the app.
- [ ] Dependencies: if the line says they are the same files, the console has them already.
- [ ] After it: app type still Game, the character list still holds the same characters.

**Signing.** Each CI build makes a new self-signed certificate, so the new one will differ. The workflow now has a step for
"an update under another certificate keeps its files and starts", but no CI run has included it yet, and it would test
Windows, not an Xbox. If the console refuses the update: stop, send the code, do not uninstall.
