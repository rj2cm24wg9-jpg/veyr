# Safe Startup: release gate and rollback

**A fix is written but not merged or deployed**: `claude/determined-noether-2ud854` (checked at `cd259a4d`,
25 December). The live site fails the gate. Nothing here says why the console is slow.

## What the gate showed (headless Chromium, drawing on the processor, not a console)

| Start | Stored quality at load | Menu appeared | Picture |
| --- | --- | --- | --- |
| As the 0.1.6.0 shell starts it | High | 85 s once, not within 360 s once | 1600x900 in the run that got there, after stepping down to Low |
| Control: Low stored beforehand | Low | 29 s | 1600x900 |
| Branch `cd259a4d`, local preview, High stored by the shell | High, then Low | 5.8 s (local files, so not comparable) | 1067x600, **PASS** |

Its code aims for 640x360 under software; the canvas read 1067x600. Worth a look by that lane. World entry was not tried.

Three runs on the live site, so read the times as a sign, not a measurement. The mechanism is in the code: the game guesses Low for a
software renderer only when nothing is stored (`web/src/game/Game.ts`), and the shell stores High for Series X first. The
automatic step-down needs several seconds of frames before each step.

**A web change can do this; no new package is needed for it.** It has to override the stored High when the renderer is
software, because changing the default will not reach a console that already stored one.

## Pre-upload checklist (for the web fix, or before offering any package)

- [ ] `node tools/xbox-release-audit/safe-start-check.mjs <preview or live address>` says **PASS**: the report box reads
      SOFTWARE, the picture is smaller than 1600x900, the d-pad moves the menu
- [ ] The same command with the new shell's commit as a second argument, if `xbox/` changed
- [ ] A High preset the player chose is not overwritten on a **GPU** (needs a test in `web/`, owned by the fix's lane)
- [ ] Nothing in the change clears storage: saves, player key and settings stay
- [ ] Menu and world entry tried with a controller in a normal browser
- [ ] For a package only: `update-over-0.1.6.0.md`, dry run exit 0

The gate judges picture size and whether the menu answers. It **does not** judge speed, and cannot show the **GPU** case:
only the console can.

## Roll back if, on the console

- the menu is no quicker than before, or no longer appears
- the box says **GPU** and the picture or quality is now lower than before
- the controller stops moving the menu, or a world that opened before no longer does
- any character, Single Player world, player key or setting is missing: stop and report before anything else

Web: put the previous production deployment back, then quit Veyrmarch and start it again. Package: keep what is installed;
going down to 0.1.6.0 means uninstalling, which deletes the app's saves, so ask first.

It is fixed only when the person at the Xbox says so.
