# Xbox: no wait without an end (auth, saves, world entry)

Godot (`native-godot/`) is the primary game, Xbox first. This note is about the web build, which is the backup.

Branch `claude/tender-bell-dq359w`. Not merged, not live, nothing run on a console. For `main` on its own: commits
`9426260f` then `4643d439`. The device-save limits build on the save-recovery work, so they go in with the whole branch.

| Wait | Its own limit (`net/within.ts`) | Then |
| --- | --- | --- |
| Realm call (Supabase) | 20 s, headers and body (`net/timed-fetch.ts`) | error with Try again |
| Single Player tab lock | 30 s | error with Try again |
| One read or write of the browser's store (IndexedDB) | 30 s, the transaction is aborted | error; nothing is written afterwards |
| Opening the database (worker 60 s, then on the page), each step of its schema, an old save | 150 s each | error with Try again |
| One query or snapshot of the database | 45 s | error in the menu that asked |
| Reading a save file, proving it opens | 30 s / 150 s | "did not answer", nothing changed |
| Downloading the Single Player or realm code | 60 s | error with Try again |
| Save transfer between devices | 3 min (`LINK_MS`) | code expires; B cancels |
| Black screen waiting for the hour and sky | a few seconds (`fadeHold`) | ends by itself |
| Startup failure (no WebGL, game code fails) | not a wait | Start again |
| The page's own code or styles | box after 60 s, at once if refused (`index.html`) | A starts again, B keeps waiting |
| The game's code, before the title | stall box after 60 s | A starts again, B keeps waiting |
| A zone, with its boss's code: road, door, waystone, fast travel, waking after a fall | stall box after 60 s | A turns back (after a fall: wakes in Hearthfen), B keeps waiting, or Start again |
| A zone the save stands in, on entering the world | stall box after 60 s | A leaves the world, with words; the saved place is kept |
| Models and textures | none needed: nothing waits for them | the world opens with stand-ins |

A save that does not answer is never treated as missing or damaged: no empty world is shown in its place, nothing is
set aside and no older copy is put over it (`solo-recover.ts`).

No download is cut off, because a slow one may still be moving: turning back only ends the wait, and the place goes on
arriving behind the player. The browser keeps one request for each code file, so a download that has truly died waits
again on the next try; Start again is the cure for that.

A zone's boss is fetched before the zone is built, so giving up never leaves a place without its foes and doors. Fast
travel fetches the land before it asks the realm to move the player.

The stall box appears after 60 s without change: A starts again, B keeps waiting; with a place to give up, A gives it up. It shows the stage, frames per
second, graphics chip and shell version.

Files: `web/src/net/{within.ts,within.test.ts,solo.ts,solo-recover.ts,solo-recover.test.ts,realm.ts,backend.ts}`,
`web/src/ui/{StallGuard.tsx,stall.ts,stall.test.ts,SaveKeeping.tsx}`, `web/src/net/{timed-fetch.ts,timed-fetch.test.ts,supabase.ts}`,
`web/src/ui/Online.tsx`, `web/src/App.tsx`, `web/src/main.tsx`, `web/index.html`, `web/src/game/Game.ts`,
`web/scripts/{xbox-stall.mjs,xbox-arrive.mjs}`.

Check: `npm run mp:build && node scripts/xbox-stall.mjs && node scripts/xbox-arrive.mjs` (software renderer, simulated controller, local realm).

## Not proven
- Anything on a console: real controller, WebView2, how slow frames get, the console's network and storage. No limit
  above was chosen from a console measurement.
- A button pressed and let go within one frame can be missed (the pad is read once a frame); the box says to hold it.
- If the page's main thread is frozen, or the page itself (`index.html`) never arrives, nothing on it can offer a way out.
- What Charlie saw on 25 December has not been reproduced.
