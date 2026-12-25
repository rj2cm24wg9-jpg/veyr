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
| 3 | Start a world without touching anything but the controller | **Sound and music play.** The game starts audio on a key, click or touch, or a game action; Edge may not count a controller press |
| 4 | Settings, Full screen | It goes full screen, or says the browser did not allow it. If refused, use Edge's own full screen |
| 5 | Press B many times in play and in menus | The game is never left by the browser's Back |
| 6 | Turn the controller off and on | Paused with "Controller disconnected", then carries on |
| 7 | Look at the screen edges | Nothing is cut off; otherwise raise Screen margin |
| 8 | Play, press the Xbox button, wait 5 min, return | Still in play, or Continue has your character and backpack |
| 9 | Wait 15 s after picking something up, close Edge, reopen | It is still there (single player: the last few seconds can be lost if Edge is killed) |
| 10 | Play (online), make a character and a world | The realm answers; a second visit shows the same character |
| 11 | Settings: show the player key or code, use it on a phone | Same characters on both |
| 12 | Single Player, "Load from file" and "Save to file" | A picker or download appears. A controller press may not be allowed to open one; if nothing happens, record it |
| 13 | Walk Hearthfen, then fight a boss, on each graphics level | Note any stutter or reload (no frame rate has been measured on a console) |

There is no account, password or voice chat: the game asks for no microphone, and there is no proximity voice to test.
Clearing Edge's site data removes the single-player save and the only copy of the online player key on that console.
