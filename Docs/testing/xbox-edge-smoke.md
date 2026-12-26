# Xbox Edge fallback: smoke test

The interim way to play on an Xbox: open `https://veyrmarch.vercel.app` in Microsoft Edge on the console.

## Automated (before the console)
Simulated controller in Chromium with a software renderer. It proves the wiring, not a console.

```sh
cd web
export PLAYWRIGHT="$(npm root -g)/playwright/index.mjs"   # only if the installed browser is older than the repo's Playwright
npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort
for p in start play save bag places falling arms bosses; do node scripts/xbox.mjs --url http://127.0.0.1:4173/ --part $p; done
```

```sh
cd web
VITE_MP_TEST=1 npx vite build --outDir scripts/mp/.build/test --emptyOutDir
npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4175 --strictPort   # second terminal
npm run realm                                                                               # third terminal
node scripts/xbox-edge.mjs --url http://127.0.0.1:4175/
```

| Area | Covered by |
| --- | --- |
| Launch under Xbox Edge's user agent, refused full screen, no microphone request | `xbox-edge.mjs --part launch` |
| Sign-in (device key) kept across a reload, local realm | `xbox-edge.mjs --part online` |
| Sound held back from a controller: asked for on a press, said on screen, freed by one click | `--part sound` |
| "Load from file" refused from the controller: said on screen, works with the pointer | `--part picker` |
| Page loses focus: the save is written at once, and the walked-to spot survives a reload | `--part leave` |
| Controller lost and back on the title, in play and in pause; back in another slot | `--part reconnect` |
| Labels and buttons inside the TV margin, at default and largest settings, 1080p and 720p | `--part safe` |
| Each console's starting settings reach a world; a slow machine's menu; failed database downloads | `--part startup`, `slowMenu`, `recover`, `savefail` |
| Reopened with no connection; the browser killed around a save | `--part offline`, `killed` |
| Mining, and ore kept across a page reload | `xbox-edge.mjs --part mine` |
| First visit, settings, rebinding, on-screen keyboard, character, world | `xbox.mjs --part start` |
| Movement, camera, menus, gathering, dialogue, building, crafting, combat, lost controller | `--part play` |
| Save and quit, continue | `--part save` |
| Inventory and hotbar | `--part bag` |
| Trading, skills, chest | `--part places` |
| Earthworks, death and waking | `--part falling` |
| Sprint, heal, bow, staff | `--part arms` |
| Bosses (Bram, Stevie): target, hit, dodge, boss bar | `--part bosses` |

## On the console (not testable here)
Note the console model, then mark each pass or fail.

| # | Do | Pass when |
| --- | --- | --- |
| 1 | Open the site with the controller only | "Play on Xbox" is suggested, and the D-pad and A move and choose |
| 2 | Watch the first presses | Each press acts once, and no Edge mouse pointer appears over the game |
| 3 | Start a world without touching anything but the controller | **Sound and music play.** If not, the game shows "Sound is off": hold Menu, click the game once, and sound starts. Record which happened |
| 4 | Settings, Full screen | It goes full screen, or says the browser did not allow it. If refused, hold Menu and click it with Edge's pointer, or use Edge's own full screen |
| 5 | Press B many times in play and in menus | The game is never left by the browser's Back |
| 6 | Turn the controller off and on | Paused with "Controller disconnected", then carries on |
| 7 | Look at the screen edges | Nothing is cut off; otherwise raise Screen margin |
| 8 | Play, press the Xbox button, wait 5 min, return | Still in play, or Continue has your character and backpack |
| 9 | Wait 15 s after picking something up, close Edge, reopen | It is still there. Also try closing within a second or two: the game saves when it loses focus, but a kill before the write finishes can still lose the last moments |
| 10 | Play (online), make a character and a world | The realm answers; a second visit shows the same character |
| 11 | Settings: show the player key or code, use it on a phone | Same characters on both |
| 12 | Single Player, "Load from file" and "Save to file" | A picker or download appears, or "Load from file" says how to open it with Edge's pointer. If nothing happens and nothing is said, record it |
| 13 | Walk Hearthfen, then fight a boss, on each graphics level | Note any stutter or reload (no frame rate has been measured on a console) |

There is no account, password or voice chat: the game asks for no microphone, and there is no proximity voice to test.
Clearing Edge's site data removes the single-player save and the only copy of the online player key on that console.

## The installed app is slow or stuck: is it the app, or the game?

The app (0.1.6.0) is a window onto the live site, so a fix to `web/` reaches it without a new package. Edge on the same
Xbox runs the same pages with a different host, which makes it the comparison. Do not uninstall or reinstall the app:
that deletes its saves. Edge keeps its own saves, so nothing you do there touches them. Times with a phone stopwatch,
stopping at 3 minutes; write "never" or "unknown" rather than guessing.

| # | Do | Record |
| --- | --- | --- |
| 1 | Quit Veyrmarch fully (Menu on its tile, Quit). In Dev Home check its type | **Game** or **App**. If App, set Game |
| 2 | Start it. Time to the main menu | seconds |
| 3 | Hold both sticks in for 1.5 s and photograph the box | GPU / SOFTWARE / NO WEBGL2 / UNKNOWN, frames a second, memory |
| 4 | Press the D-pad once | seconds until the highlight moves |
| 5 | Single Player to being able to walk | seconds, and what is on screen if it stops (photo) |
| 6 | Quit the app. In **Edge** open veyrmarch.vercel.app, choose Xbox and your console, and repeat 2, 4 and 5 | the same three times |
| 7 | Either one shows "Failed to verify your browser" | photograph it and stop: that is the web host's check, not the game |

| What you found | It points to |
| --- | --- |
| Slow in both | The game (web). A new package will not help |
| Edge fine, app slow, box says SOFTWARE or NO WEBGL2 | The app's host is not using the graphics chip (package) |
| Edge fine, app slow, type was App | The type setting. Retest as Game before anything else |
| Edge fine, app slow, box says GPU, type Game | Not settled. The app's window is suspected |
| Both fine now | The web fix worked. Say so, with the times |

Since 25 December the live site starts a console on **Low** once, draws nothing behind the title's painting and redraws
the character screens only now and then (pull request 289). Nothing about it has been confirmed on a console.

What the simulated checks can show about this: `--part startup` (each console's starting settings reach a world, and the
controller-only first visit), `--part slowMenu` (with drawing made 600 ms slow, the title stops drawing and a press moves
the highlight inside a second) and `--part recover` (one failed database download still ends in a world, no reload).
They say nothing about a console's speed.

## When something fails: what is covered

| Failure | Simulated | On the console |
| --- | --- | --- |
| Leaving the game for Edge or the dashboard | `--part leave`: the save is written on losing focus and survives a reload | Rows 8 and 9 above |
| One database download fails, new player | `--part recover`: still reaches a world | Not needed |
| Downloads fail for a player with a save | `--part savefail`: the save is kept, and the player is never shown an empty list without a message | Check below |
| Killed before, during and just after a save | `--part killed`: the browser is killed outright on a real profile. The character is always there, at the last finished save | Row 9: the last moments can be lost |
| No connection when the game is reopened | `--part offline`: after one online visit left to finish loading, the character is listed and the world opens | Check below |

**Known fault:** if the database cannot be downloaded at all, the game says so, but **Try again** then answers "Single
Player is already open in another tab or window" until the page is reloaded. The save is not harmed. The tab lock in
`web/src/net/solo.ts` is kept by the open that failed; the fix belongs to the save work on that file. `savefail` prints
KNOWN until it is gone. In Edge, reload the page. In the installed app, quit it and start it again.

**Known fault:** ending the browser within seconds of making the very first character can lose it. The save itself is on
disk at once, but the key that says whose it is (`veyrmarch.player.solo`, in `localStorage`) is written by the browser
later: here it was lost 12 seconds after the first world opened and kept at 25. The next start makes a new key, and the
list is empty with no message. It happens once per device, not to anyone whose key is already down. The fix belongs to
the save work on `web/src/net/solo.ts`. `killed` prints KNOWN until it is gone. On the console, stay in the first world
for a minute before closing Edge.

Godot is the game now, and this browser version is the backup. These checks say nothing about the Godot build's saves.

Console check, after a world has been saved: turn the network off in the console's settings, open the game, choose
Single Player. Record what it says and whether your character is listed. Turn the network on, press Try again, then
reload: record which one brought the character back.

## Controller lost and back, and TV edges

On the console, in Edge. The live site has the disconnect and margin behaviour below. The "Sound is off" line, the
"Load from file" message and the save on losing focus are only on the site once their branch is merged and deployed.

### Controller

| Do | What the player should see | Simulated | On the console, record |
| --- | --- | --- | --- |
| On the title, hold the Xbox button and turn the controller off | "Controller disconnected" at the top | Yes | Does Edge report it at all, or does the message never show? |
| Turn it on, press the D-pad once | The message goes and the menu moves | Yes | Did the first press both clear and move? |
| In play, pull the batteries while running and holding RT | Game pauses with the message | Yes | Paused? Any running or attacking after it is back? |
| Reconnect, press B (again with A) | Back in play, character standing still | Yes | One press enough? |
| In pause, turn off and on | Same screen, same button highlighted | Yes | Highlight kept? |
| Turn on a second controller, use only that one | It takes over | Another slot only | Does it take over, with no double presses? |
| Open the Xbox guide over the game, then close it | Game as it was, or paused | No | Which, and any stuck movement? |

A press that brings the controller back also does its usual job on the screen underneath.

### TV edges (Settings in the pause screen: Interface size, Screen margin)

| Setting | What the player should see | Simulated | On the console, record |
| --- | --- | --- | --- |
| Size 100, margin 3 (default) | Nothing within 3% of an edge | Yes, 1080p | Anything cut off on the television? Which edge? |
| Size 100, margin 0 | HUD at the very edges | No | Is anything lost? This shows how much the television crops |
| Size 100, raise the margin until nothing is cut | HUD moves in as the slider moves | No | The margin needed, and the television model |
| Size 135, margin 8 (largest) | All inside the margin, but crowded | Yes, 1080p and 720p | Is it usable? |

Known at size 135 with margin 8 (simulated, not changed): the compass runs over the character panel, a message can
too, and the bag's Journal tab is cut short and Map is off the row (LB and RB still move between sections). The default
is clean.

Also record: the console model, the television resolution, and whether Edge is showing its own address bar over the game.
