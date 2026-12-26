# Old browser app on the Series X: one optional test

**Godot is the main game, Xbox first (Charlie, 25 December 2026).** This page is only about the backup: the app named
**Veyrmarch**, 0.1.6.0, which opens the website. The Godot game is another app, **Veyrmarch Godot**, with its own saves and its
own instructions beside its package in Drive.

**Optional, Charlie: no Godot work waits for it.** The only console report on the browser app is from before the fix (25 December:
the menu appears, very slow, no world opens). One run through these steps tells whether the backup can be played. `xbox/RETEST.md`
on `claude/eager-ritchie-ur8szf` is the same test: one answer is enough for both.

**Send back, whatever happens:** every photograph, the App type, how long step 5 took, and "it plays" or the number of the step
that failed. It counts as fixed only when Charlie says so.

## Before you start

- Nothing to install: [PR 289](https://github.com/rj2cm24wg9-jpg/veyr/pull/289) is on the website, and the app opens the website.
- **Never uninstall it: that deletes its saves.** No step below deletes one. Playing saves as usual.
- **A softer picture is expected.** The first start with this build goes to Low once and draws at most 1280 x 720. Leave it on Low
  until all steps have passed. The game also lowers the setting by itself when it stays under about 24 frames a second.

## On the Series X

1. **Game, not App.** Dev Home, highlight **Veyrmarch** (not Veyrmarch Godot), **View**, **View details**: **App type** must be
   **Game**. If it says App, change it.
2. **Close it fully:** Xbox button, highlight Veyrmarch, **Menu**, **Quit**. Start it again: that fetches the new website. (These
   buttons are from Microsoft's pages; we have not seen them on a Series X.)
3. **Photograph the box** at the top of the screen. If it is not there, hold both sticks in for a second and a half.
   - `GPU` is right.
   - `NOT RUNNING AS A GAME`: step 1 did not take. Do steps 1 and 2 again.
   - `SOFTWARE` or `UNKNOWN`: carry on.
   - `NO WEBGL2`: stop here.
4. **Menu:** press down and up a few times, holding each for a moment. Does the highlight move within a second?
5. **Single Player.** With no character the highlight starts on the cross, and A there goes back: press **down, then up**, and it is
   on **New Character**. Make one, then **New World**, **Create**, and time it from there. No world after two minutes: photograph the
   screen and stop.
6. Walk in Hearthfen for a minute, then photograph the box again (frames a second, memory).
7. Quit as in step 2, start again, and load the same character. Is everything as you left it?
8. **Play** (online) has its own list of characters. Make or pick one: a world opens. "Failed to verify your browser" is the
   website's own guard: photograph it and stop.

## What was measured

In simulation only, on 25 December: software graphics, the app's own scripts, no console. The menu drew 121 to 148 things a frame
before PR 289 and draws none of the world now. Nobody has seen it on a console since.

## Diagnostic screen: built, parked

On branch `claude/dazzling-thompson-b9z1lh`, not on the website, no pull request. It is web work, so it goes no further unless Charlie
asks. The Godot app has a report screen of its own.

- Opens with **LB + RB + View**, held for two seconds.
- Run in a browser: opening it, closing it with B, and **Low graphics**.
- Not run in a browser: **Restart loading**, **Reset graphics** (a unit test only), **Clear downloaded files**, **Try signing in
  again**.
- Before a merge: Charlie's word; `veyrmarch.safestart` added to `GFX` in `web/public/rescue.js`, with a test, because **Reset
  graphics** leaves that marker behind and the one-time change to Low would not come again; a pull request and its first web checks.
