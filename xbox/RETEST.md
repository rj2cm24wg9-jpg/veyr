# 0.1.6.0 on a Series X: retest

State on 25 December 2026, 17:10 UTC. Branches move: check the heads before acting on this page.

It installs, starts and shows the title. Then the menu was too slow to use and no world opened. **Not fixed until a console shows it.**
The repair for the slow menu is live and needs **no new package**: the shell opens the live game.

## What was wrong, and where the repair is

Reproduced in Chromium with 0.1.6.0's own scripts. The processor draws there, so times compare builds and never foretell a console.

| Cause | Repair | State |
| --- | --- | --- |
| The title drew all of Hearthfen on High behind its painting | Nothing is drawn behind it; the first start is on Low | **Live.** Pull request 289, in `main` since 15:05 UTC |
| The game reads the controller once a frame: a tap inside a slow frame is lost | The page keeps it for the next frame | `claude/upbeat-darwin-ydseuf` at `7eb950f4`, not merged |
| With no characters the highlight is on the cross, so A goes back | It goes to **New Character** | The same branch (`b3c19865`), not merged |

**Left to merge: two commits of the controller branch**, `9ab3299a` then `b3c19865`. Picked onto `main` (`d74ba132`) in that order they apply
without a conflict, five files in `web/src/input`. The whole branch still conflicts in `web/src/ui/PadLayer.tsx`. They need a pull request slot:
293 and 294 hold both and touch neither cause. The shell's own changes here wait for the next package, which is Charlie's decision.

## Charlie's retest

Can start now. Install nothing, and **never uninstall Veyrmarch: that deletes the saves.**

1. Dev Home, highlight Veyrmarch, **View details**: **App type** must be **Game**. If it says App, change it.
2. Close it fully: highlight Veyrmarch, press **Menu**, choose **Quit**. Start it again, and time how long the menu takes.
3. At the title, hold **both sticks in** for 1.5 seconds if the box is not there. **Photo 1:** the whole screen. **GPU** or **SOFTWARE** matters most.
4. Press down and up a few times. The highlight should move for nearly every press.
5. **Single Player**. With no characters the highlight starts on the cross, and A there goes back: press **down, then up**, and it is on
   **New Character**. (Once the controller branch is live it starts there.) Make one, then **New World** and **Create**.
6. In Hearthfen, walk for a minute with the box showing. **Photo 2:** the whole screen. If a press does nothing, hold the button a moment.
7. Quit, start again, and load the same character.

The first start is set to Low once, so a softer picture is expected. Leave it on Low until all of this works.

| What happens | Next |
| --- | --- |
| All of it works | Go on with E1 to E7 in [RELEASE.md](RELEASE.md) |
| **SOFTWARE** in the box | Send the photo. The menu may work and the world still be slow: see RELEASE.md, "What the console's answer decides" |
| **NOT RUNNING AS A GAME** | Step 1 did not take. Set it again, quit, start again |
| "Failed to verify your browser" | The website's own check has stopped the game. Photograph it and stop |
| It stops somewhere | Photograph the whole screen and say how long it stood there. No reinstall |

## Measured

0.1.6.0's shell scripts, taps of 90 ms at the title:

| Game | Title, a frame | Taps that arrive |
| --- | --- | --- |
| before pull request 289 | about 750 ms | 0 of 10 |
| `main` with 289 | about 33 ms | 10 of 12 |
| `main` with 289 and the controller branch | about 33 ms | 12 of 12, one step each |

With the last of these a new player's highlight started on **New Character**, and the world opened 49 s after starting (name typed and Create
pressed by the script). One stop of about 12 s remains when the character maker opens; on a console it may be shorter or not there.

The next shell keeps quick presses too, for a page that does not. Both together act once for each press: 12 of 12 at about 800 ms a frame, and
`test/taps.test.mjs` plays random presses and frames through both, on whichever branch it runs. Two presses of one button inside one
frame count as one.
