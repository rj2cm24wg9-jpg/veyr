# Safe Startup: release gate and rollback

> **Old browser app (`Veyrmarch.Shell`, 0.1.x) only.** Godot is the primary game, Xbox first; the web game is the backup.
> The Godot package (`Veyrmarch.Game`, 0.2.x) is a different app: see `godot-package.md`.

**The fix is merged and deployed, and passes the gate locally.** Pull request #289, commit `42561bd2`; production is
READY on `04e2e5fe`, which includes it (checked 25 December, 17:45 UTC). **Not yet retested on the console.** Nothing here
says why the console is slow.

## Gate results (headless Chromium, drawing on the processor, not a console)

| Run | Menu | d-pad | Single Player to world | Picture: menu, world | Verdict |
| --- | --- | --- | --- | --- | --- |
| Deployed `04e2e5fe`, local build, shell's High stored | 7 s | moves | 29 s | 1067x600, **640x360** | **PASS** |
| `04e2e5fe` with open #294, #295 and #296 merged in, same way | 6 s | moves | 28 s | 1067x600, **640x360** | **PASS** |
| Earlier deployment `e6304b63`, same way | 7 s | moves | 31 s | 1067x600, **640x360** | **PASS** |
| Candidate `cd259a4d`, same way, before the merge | 6 s | moves | 28 s | 1067x600, **640x360** | **PASS** |
| Live site | not reached | not tried | not tried | none read | **UNKNOWN** |

**The live site was not measured.** It answers this automated browser with a Vercel Security Checkpoint ("Failed to
verify your browser"). Earlier live runs gave one menu at 85 s, one at 29 s with Low stored, and several timeouts. Any of
the timeouts may have been that check, so **do not use those times to compare High with Low**. What stands is from the
code: a stored High skips the software-renderer guard (`web/src/game/Game.ts`), and the shell stores High for Series X.

**1067x600 against 640x360:** the larger figure is the picture left behind the menu, which the fix stops drawing.
In the world it is 640x360, as written. It did not affect world entry.

Times are from local files on a server processor. They do not predict the console.

## Charlie's retest, now

A web change only: no new package. **Install nothing, delete nothing, do not uninstall.** 0.1.6.0 stays.

1. Xbox: highlight Veyrmarch, **Menu** button, **Quit**. Then start it.
2. If it says it is running as an app, or App type is not **Game**, set Game and start again.
3. Wait up to 3 minutes for the menu. Time it.
4. Photograph the box (hold both sticks in if it is not there): **GPU** or **SOFTWARE**, frames a second, memory.
5. Press the d-pad: does the menu answer, and after how long?
6. **Single Player**, make or pick a character, and time it until you can walk.
7. Still slow or stuck: quit, start again, repeat once. Then send `renderer.json` and say what is on screen.
8. A screen reading **Failed to verify your browser**: photograph it and stop.

Expect the first start after this change to be on **Low**, even on a console that draws on the graphics chip: it resets a
stored setting once. A setting picked afterwards is kept.

The gate **does not** judge speed and cannot show the **GPU** case: only the console can. To gate a later change, build
`web/`, run `npx vite preview --host 127.0.0.1 --port 4188`, then
`node tools/xbox-release-audit/safe-start-check.mjs http://127.0.0.1:4188/`. For a new package, also follow
`update-over-0.1.6.0.md`.

## Roll back if, on the console

- the menu is no quicker than before, or no longer appears
- the box says **GPU** and the picture or quality is now lower than before
- the controller stops moving the menu, or a world that opened before no longer does
- any character, Single Player world, player key or setting is missing: stop and report before anything else

**Web.** Do not just put "the previous deployment" back: every one since `42561bd2` still contains this change. Either:

- **Revert #289 through the merge queue** (preferred). It reverts cleanly on `04e2e5fe` and keeps the later changes; or
- roll production back to `9b6b446e`, the last deployment without it. That also removes #287 to #293. Vercel's Hobby plan
  can only go back one deployment, and new merges do not go live until the rollback is undone.

Then quit Veyrmarch and start it again. No save or database format changed between `9b6b446e` and `04e2e5fe`. The
console stays on **Low** after a rollback, because the setting is stored, and a second release of this change would not
reset it again.

**Package.** Keep what is installed; going down to 0.1.6.0 means uninstalling, which deletes the app's saves, so ask first.

It is fixed only when the person at the Xbox says so.
