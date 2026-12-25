# PR 289 is live: Series X checklist

Merged 25 December 15:05 UTC; production was `e6304b63`, which includes it, at 16:40 UTC. The fix is a web change. No new package, nothing to Drive, do not uninstall anything.

## On the Series X (Charlie)

1. **Game, not App.** Dev Home, highlight Veyrmarch, **View**, **View details**: **App type** must be **Game**.
   If it says App, change it (or in Device Portal tick **Treat UWP apps as games by default**).
   A warning on start, "running Veyrmarch as an app, not as a game", means it is still App: stop and fix it.
2. **Restart the app fully:** highlight it, **Menu**, **Quit**, then start it. This fetches the new web build.
3. **Photograph the box** at the top of the screen (hold both sticks in for 1.5 s if it is hidden): it must say
   `GPU`. `SOFTWARE` means the processor is drawing: send the photograph, whatever else happens.
4. Menu: does it answer within a second of a D-pad press?
5. **Single Player**, into a world. Note how long it takes. If it does not arrive in two minutes, photograph the screen.
6. Walk in Hearthfen for a minute, then photograph the box again (frames a second, memory).
7. **Play** (online): the character list appears, and a world opens.
8. **A softer picture is expected.** The first start with this build drops to Low once and draws at most 1280×720
   (640×360 if the processor is drawing). A higher preset picked in Settings afterwards is kept: leave it on Low
   until the steps above have passed.

Fixed only when Charlie says so. Saves are not touched by any step above.

## If it is still not playable

Send the two photographs, the App type, and the step number that failed. The diagnostic screen below would add the
startup stage, pending requests and errors, but it is **not live** until its own PR merges.

## Next in the queue: diagnostic and recovery screen

Branch `claude/dazzling-thompson-b9z1lh`. Waits for a PR slot (limit two); no PR is open for it.

- Opens with **LB + RB + View**, held for two seconds. The multiplayer panel keeps View + Menu; the shell keeps both sticks.
- Merges cleanly with main at `e6304b63`; on that tree its 7 tests and the asset check passed. The type check, all unit
  tests (8701 pass, 0 fail, 1 skip), build and bundle check passed with PR 289's head, before the later merges.
- Not run in any browser: its **Clear downloaded files** and **Try signing in again** actions.

## Seen in simulation only (software graphics, shell's `bridge.js`, not a console)

| Main menu | before PR 289 | with PR 289 |
| --- | --- | --- |
| 3D draw calls per frame | 121 to 148 | 0 |
| Time until the menu appears | 96 to 224 s | 8 to 11 s |
| Worst menu frame | 1.3 to 2 s | 167 ms or less |

Entering a world was **not** tried on the combined tree.
