# Xbox: no wait without an end (auth, saves, world entry)

Branch `claude/tender-bell-dq359w`. Not merged, not live, nothing run on a console. For `main` on its own: commits
`9426260f` then `4643d439`; the rest of the branch is the separate save-transfer work.

| Wait | Its own limit | What the player can do |
| --- | --- | --- |
| Realm call (Supabase) | 20 s, headers and body (`net/timed-fetch.ts`; before, the body had none) | error with Try again |
| Device save opening in its worker | 60 s, then opens on the page | stall box |
| Device save on the page, its queries and writes, IndexedDB, chunk loads | none | stall box |
| Character creation, save export/load, respawn | as the row above | stall box (`data-wait`) |
| World entry and zone loading | none as a whole | stall box |
| Save transfer between devices | 3 min (`LINK_MS`) | code expires; B cancels |
| Black screen waiting for the hour and sky | a few seconds (`fadeHold`, existing) | ends by itself |
| Startup failure (no WebGL, game code fails) | not a wait | Start again (was a dead end for a controller) |

The stall box appears after 60 s without change: A starts again, B keeps waiting. It shows the stage, frames per
second, graphics chip and shell version.

Files: `web/src/ui/{StallGuard.tsx,stall.ts,stall.test.ts,SaveKeeping.tsx}`, `web/src/net/{timed-fetch.ts,timed-fetch.test.ts,supabase.ts}`,
`web/src/App.tsx`, `web/scripts/xbox-stall.mjs`.

Check: `npm run mp:build && node scripts/xbox-stall.mjs` (software renderer, simulated controller, local realm).

## Not proven
- Anything on a console: real controller, WebView2, how slow frames get, the console's network.
- A button pressed and let go within one frame can be missed (the pad is read once a frame); the box says to hold it.
- If the page's main thread is frozen, or the page's own script never loads, nothing on the page can offer a way out.
- What Charlie saw on 25 December has not been reproduced.
