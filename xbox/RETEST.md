# 0.1.6.0 on a Series X: menu too slow to use (25 December 2026)

It installs, starts and shows the title, then the menu does not answer and no world opens. **Not fixed until a console shows it.**
No new package is needed: the shell opens the live game. The repair for the slow menu is **live since 15:05 UTC**, so the retest can start.

## Cause, and what repairs it

Reproduced in Chromium with 0.1.6.0's own scripts. The processor draws there, so times compare builds and never foretell a console.

| Cause | Repair | Where |
| --- | --- | --- |
| The title draws all of Hearthfen on High behind its painting | Nothing is drawn behind it; the first start is on Low | **Live** (pull request 289) |
| The game reads the controller once a frame: a tap inside a slow frame is lost | The page keeps it for the next frame | `claude/upbeat-darwin-ydseuf`, not merged |
| With no characters the highlight is on the cross, so A goes back to the title | It goes to **New Character** | **Not on a branch yet.** Sent to that lane |

## Merge order

1. **Performance**, `cd259a4d`: merged as pull request 289, and the live game has it.
2. **Controller**, `claude/upbeat-darwin-ydseuf`: still `9ab3299a`, **without the highlight repair**. Since pull request 288 it also conflicts
   with main in `web/src/ui/PadLayer.tsx`. Its lane has both to do before it can merge.

The shell's own changes (`xbox/`) wait for the next package, which is Charlie's decision.

## Quick presses kept twice: checked

The next shell keeps quick presses too, for a page that does not. Both together act once for each press:

| Shell | Game | Taps of 90 ms at about 720 to 820 ms a frame |
| --- | --- | --- |
| 0.1.6.0 | before pull request 289 | 0 of 10 arrive |
| 0.1.6.0 | with the controller branch | 12 of 12, one step each |
| next | before pull request 289 | 12 of 12, one step each |
| next | with the controller branch | 12 of 12, one step each |

With pull request 289 and 0.1.6.0's shell the title took about 33 ms a frame and 10 of 12 taps arrived, so a tap can still be missed now
and then until the controller branch is live.

`test/taps.test.mjs` plays random presses and frames through `bridge.js` and the game's own reading, on whichever branch it runs. Two
presses of one button inside one frame count as one, with or without these changes.

With 1, 2 and the highlight repair, a new player went from opening to the world in 33 s with either shell (name typed and Create pressed
by the script). One stop of about 10 s remains when the character maker opens; on a console it may be shorter or not there.

## Charlie's retest

Install nothing, and **never uninstall Veyrmarch: that deletes the saves.**

1. On the Xbox, highlight Veyrmarch, press **Menu**, choose **Quit**. Start it again.
2. At the title, hold **both sticks in** for 1.5 seconds. Photograph the box at the top: **GPU** or **SOFTWARE** is what matters most.
3. Tap down and up a few times, quickly. The highlight should move for nearly every tap.
4. **Single Player**. With no characters the highlight starts on the cross, and A there goes back: press **down, then up**, and it
   is on **New Character**. Make one, then **New World** and **Create**.
5. In Hearthfen, walk for a minute with the box showing. Photograph it again.
6. Quit, start again, and load the same character.

| What happens | Next |
| --- | --- |
| All of it works | Go on with E1 to E7 in [RELEASE.md](RELEASE.md) |
| **SOFTWARE** in the box | Send the photo. The menu may work and the world still be slow: see RELEASE.md, "What the console's answer decides" |
| **NOT RUNNING AS A GAME** | Set the app type to Game, quit, start again |
| It stops somewhere | Photograph the whole screen and say how long it stood there. No reinstall |
