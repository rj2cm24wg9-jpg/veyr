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
| Downloading the game itself, models and textures, world entry and zone loading as a whole | **none** | stall box only |

A save that does not answer is never treated as missing or damaged: no empty world is shown in its place, nothing is
set aside and no older copy is put over it (`solo-recover.ts`).

The downloads in the last row have no limit on purpose or by ownership: a slow connection still making progress should
not be cut off, and model loading is the rendering code's.

The stall box appears after 60 s without change: A starts again, B keeps waiting. It shows the stage, frames per
second, graphics chip and shell version.

Files: `web/src/net/{within.ts,within.test.ts,solo.ts,solo-recover.ts,solo-recover.test.ts,realm.ts,backend.ts}`,
`web/src/ui/{StallGuard.tsx,stall.ts,stall.test.ts,SaveKeeping.tsx}`, `web/src/net/{timed-fetch.ts,timed-fetch.test.ts,supabase.ts}`,
`web/src/ui/Online.tsx`, `web/src/App.tsx`, `web/scripts/xbox-stall.mjs`.

Check: `npm run mp:build && node scripts/xbox-stall.mjs` (software renderer, simulated controller, local realm).

## Not proven
- Anything on a console: real controller, WebView2, how slow frames get, the console's network and storage. No limit
  above was chosen from a console measurement.
- A button pressed and let go within one frame can be missed (the pad is read once a frame); the box says to hold it.
- If the page's main thread is frozen, or the page's own script never loads, nothing on the page can offer a way out.
- What Charlie saw on 25 December has not been reproduced.
