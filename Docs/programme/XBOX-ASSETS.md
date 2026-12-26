# Xbox (and phone) files and updates

**Decision: the package carries no game files.** The shell loads `veyrmarch.vercel.app`, and the service worker
(`web/public/sw.js`) is the store on the console. Bundling `web/public` (about 140 MB) in the MSIX was rejected:

- Saves are kept per address. Serving the game from inside the package would start a second, empty set.
- Every change to the game would need a new package installed by hand.
- WebView2's request interception does not see a service worker's own requests, so a half-and-half set-up is fragile.

| What | How it is kept | How it updates |
| --- | --- | --- |
| Page | last one seen, used offline | network first |
| Code, styles, fonts (`/assets/`) | all cached after the title screen | new names each release |
| Art, sound, models, textures | cached as used | checked against `/version.json` when the page opens; changed files are dropped |

The build writes `/version.json` and the same id into `index.html` (`web/scripts/release-manifest.mjs`).
A running game asks again when it is looked at and every 15 minutes (`web/src/update/`). On the title screens it
offers **Update now** (controller or touch); in play it says so once and waits.

**The shell needs no change** for this. A new package is only needed when `xbox/` changes, and installing a higher
version over the old one keeps saves.

## Charlie: two checks on the Xbox now (package 0.1.6.0, nothing to merge or reinstall)

**1. Is Veyrmarch set to Game?** As an app it gets 1 GB of memory and part of the graphics chip; as a game, 5 GB and all
of it. Either:
- Dev Home: highlight Veyrmarch, press **View**, **View details**, set **App type** to **Game**; or
- Device Portal: **Settings**, tick **Treat UWP apps as games by default**.

Then close Veyrmarch fully and start it again. Say which it was before you changed it.

**2. Photograph the diagnostics box.** It appears by itself at the top on a version's first start. If it is not there,
**hold both sticks in (click them) for 1.5 seconds**; the same hides it. Wait 15 seconds, then photograph the whole
screen. Take a second photo a minute later (on the menu, or wherever it is stuck). The lines that matter:

| Line in the box | What it tells us |
| --- | --- |
| First line: **GPU**, **SOFTWARE**, **UNKNOWN** or **NO WEBGL2** | Whether the graphics chip is drawing |
| `frames a second`, `worst frame` | How slow it really is |
| `shell memory X of Y MB` | **NOT RUNNING AS A GAME** beside it means step 1 did not take |

If the box never appears, even after holding the sticks, say so: that is a finding too. If a photo is not possible, the
last report is also kept in the app's `LocalState` folder as `renderer.json` (Device Portal, File explorer).

## Full download (Xbox)

On the Xbox title screen the player can choose to fetch the whole game once (`web/src/update/offline.ts`), 149 MB stored (about 112 MB if every file travelled compressed), each file checked
against its hash in `/version.json`. It can be stopped and resumed from the controller; after a release only the changed
files are fetched. A device takes one sound format, so the other (`.m4a` where Opus plays) and the `.woff` fonts are left.
`npm run check:bundle` fails if the listed files pass 200 MB (170 MB now).

Offline means Single Player. Shared worlds, sign-in and checking for updates need the network.

It never starts by itself: a download behind the menu slows a console's start. Before the button is pressed the menu
looks once at what is kept and asks for no game file (`offline-nostart.test.ts` guards this). Checked with the shell's
own scripts at 1920x1080, 1280x720 and 960x540 in headless Chromium, not on a console. The first-start diagnostics box
covers part of the button until it is put away.

### If it goes wrong (what the player sees, and what a retry does)

| State | Shown | Retry |
| --- | --- | --- |
| Storage refused, or no offline worker | This device would not let the game keep files. It still plays online. | Try again |
| Not enough room | Not enough room on this device. | Try again; files held are kept |
| Connection lost | The download stopped: no connection. | Try again fetches only what is missing |
| Game closed or Stop | Download button on the next start | Fetches only what is missing |

### Console checks once this is merged and deployed (package 0.1.6.0 needs no rebuild)

1. Title: a download button top right, nothing downloading until pressed.
2. Press it: MB count rises. Note the final "Ready to play offline" line, or photograph the error.
3. Quit half way, reopen, press it: the count starts from what is held, not zero.
4. When ready, disconnect the Xbox network, reopen: does the title appear, and does Single Player load your world?

**Not verified:** a real console, or WebView2. Tested in Chromium with a simulated controller.

## Handoff for the owner of `Game.ts`: hold the decorative props until the title is left

Not implemented. Lines are as on `main` at `e6304b63`.

**File:** `web/src/game/Game.ts` only. **What:** `loadWorldProp` (line 2449), used by 14 calls in `init()` (lines 2483-2511).
They fetch about 12.9 MB of the 19.4 MB asked for before the menu responds (measured on `cd259a4d`, Low preset), all
hidden behind the opaque title painting, and nothing waits for them.

**Trigger:** queue inside `loadWorldProp`, and release once from `frame()`. The calls stay as written, which the
`meshy18`/`meshy19` wiring tests read from the source.

```ts
let heldProps: (() => void)[] | null = [];
// in loadWorldProp: wrap the existing body as `const go = () => void loadModel(url).then(...)`, then
if (heldProps) heldProps.push(go); else go();
// in frame():
if (heldProps && mode !== "loading" && mode !== "title") { const q = heldProps; heldProps = null; q.forEach((go) => go()); }
```

Testing `mode` in `frame()` covers select, create and a direct entry to play without touching each path. Settings opened
from the title stays in `title`, so it releases nothing.

**Risks**
- Pop-in: a direct entry to the world may show boulders, trees and the chest arriving late.
- `renderer.compile` at the end of `init()` will no longer see them, so their shaders compile on first sight: a possible
  hitch. It is moved, not removed.
- Entering the world competes with these downloads; time to menu should be measured with time to world.
- Benchmarks wait on `modelsLoading()`; check one that starts from the title.
- Not covered: the roast on the camp fire, the noticeboard, birch groves and all character and creature models.

**Done when:** none of those files is requested while `mode` is `title`, each is requested once after leaving it, and
time to menu and to world are no worse.

## Second tier: the other requests before the menu (audit only, nothing implemented)

Measured on `main` `e6304b63` in headless Chromium with the shell's Series X settings (Low preset after Safe Startup),
up to the first moment the menu responds: about 100 files (110 request paths less blob URLs, the worker and the icon),
26.9 MB stored: models 18.4, code, styles, fonts, sky and animal data 7.5, texture decoder 0.6, title art 0.4.
The 12.9 MB of props above is not repeated here. Paths are under `web/src`.

### Characters and creatures (about 5.4 MB)

| Asset | kB stored | Asked for by | Verdict |
| --- | --- | --- | --- |
| `shared_player_archer_a` | 1166 | `game/engine/models.ts:706-711`, `engine/realskin.ts:28`, `game/Game.ts:1871`, `engine/npcdress.ts:180` | Needed as soon as a character is shown. Could wait for leaving `title`; risk is the stand-in body showing first |
| `adv_knight` (+ `.clips.json`) | 717 | `engine/models.ts:617-633` | **Keep:** carries the clips for every adventurer body |
| `adv_barbarian`, `rogue`, `rogue_hooded`, `mage` | 570 | `engine/models.ts:618-621`, via `engine/npcdress.ts:320` | Could wait with their villagers |
| `shared_npc_tanic_a`, `maiden_a` | 1054 | `game/play/npcs.ts:59,147`; built at `Game.ts:2551-2553` | Could wait; Tanic is the first quest giver, so check arrival |
| `orcchainbrute`, `minion_a/b/c`, `wolf_a_lod1`, `animal_stag/deer` | 1468 | `play/gobkit.ts:24,34`, `play/mobs.ts:1010`, `engine/lowTier.ts:6`; spawned at `Game.ts:2555` | Could wait; a foe must not be able to act before its body is in |
| `shared_boss_warlord_ironclad_lod1` | 414 | `engine/beasts.ts:10`, `play/mobs.ts:1043`; `spawnZoneBosses` is awaited at `Game.ts:2540` | Could wait. Corrected: the menu did not wait for this model when it never answered (checklist below) |

All of these are started by `init()` in `Game.ts`. There is no switch in another file that knows the title has been left,
so deferring them is the `Game.ts` owner's work.

### Other requests

| Asset | kB | Asked for by | Verdict |
| --- | --- | --- | --- |
| `toposcope_sunset_1k.hdr` (sky light) | 1432 | `engine/ibl.ts:38-42`; `Game.ts:731` | Best of this tier: not awaited, has a fallback, unseen on the title. Risk: lighting changes a moment after entry |
| `yard_cat.bin`, `yard_hen.bin` | 947 | `engine/yardAnimals.ts:13-14,83` | Safe to hold until play: scenery. Risk: the animals appear late |
| `over_prop_roast_a`, `noticeboard_a`, `tinlid_a`, `birch_a_lod1` | 256 | `Game.ts:2480`, `world/noticeboard.ts:11`, `world/second-bell.ts:229`, `world/birch_groves.ts:76` | Small; the noticeboard is the first objective. Not worth it alone |
| `basis_transcoder.wasm/.js` | 585 | `engine/models.ts:45` | **Keep:** the first textured model needs it |
| `keyart.webp`, `keyart-sm.webp` | 412 | `styles.css:3034-3053`, `ui/xbox.css:51` | **Keep:** it is the menu |
| Code chunks, CSS, fonts, `sw.js` | about 5100 | the page and its imports | **Keep** here; splitting code is a separate job |

### Compression

The live server already sends `.glb` and `.wasm` with Brotli (`adv_knight` 717 kB arrives as 299 kB), so packing files
for transfer gains little there. Models already use KTX2 or WebP textures and mostly meshopt. What is left:
- `orcchainbrute` is not meshopt-packed: 420 kB stored, about 143 kB compressed. Saves storage, barely any transfer.
- `player_archer` is 645 kB texture and 232 kB of 11 clips; smaller textures or fewer clips would cut it. Art decision.
- `adv_knight`, `adv_mage`: no worthwhile change.
- The sky and animal data already arrive compressed too: 1432 kB as 1098 kB, and 947 kB as 657 kB.

Re-encoding changes file hashes and needs `npm run check:assets` and a look in the game. None is urgent for the menu.

### Test plan for whoever defers any of these

1. Record requests from load to the first answered frame of the menu, shell settings on: none of the deferred files.
2. Leave the title by each road (Play, Single Player, a new character): each file is requested once.
3. Time to menu and time to a character in the world, before and after, same machine; neither may get worse.
4. Look at entry to Hearthfen: no stand-in body left, no unarmed or invisible foe, Tanic and the noticeboard present.
5. Run the wiring and asset tests; several read `Game.ts` and model paths as text.
6. Offline: after a full download, the deferred files still load with no network.

## First playable: acceptance when a file fails or is slow

**Tested** on `main` `e6304b63`, headless Chromium, 1280x720, `veyrmarch.platform=xbox` preset, service worker blocked.
Each group was refused (HTTP 503), then left unanswered. With nothing broken: menu 6 s, new character in the world 36 s.
This is not Xbox Edge or the app's WebView2, and nobody looked at the degraded scenes: "in the world" means the harness
got there with no page error.

| Group (path pattern) | Today: 503 / unanswered | Player should see | Retried |
| --- | --- | --- | --- |
| **Keep:** `assets/hearthfen-*` (boot code) | **Fails: no menu in 60 s, no text on screen** | A plain message and a way to try again | Not seen to |
| **Keep:** `basis/*` | Menu and world | Textured models may be missing or plain | On a later request |
| **Keep:** `models/adv_knight.glb` | Menu and world | Stand-in bodies; nothing frozen | On a later request |
| **Keep:** `art/keyart*` | Menu and world | Dark background, menu readable | By the browser |
| Player model `shared_player_archer_a` | Menu and world | Stand-in hero | On a later request |
| Villagers `adv_mage`, `rogue*`, `barbarian`, `shared_npc_*` | Menu and world | Stand-ins; Tanic can still be spoken to | On a later request |
| Creatures `shared_mob*`, `animal_*` | Menu and world | A visible stand-in for any foe that can act | On a later request |
| Warlord `*warlord*` | Menu and world | Stand-in, or the boss not yet there | On a later request |
| Props `over_tree*`, `over_rock*`, `shared_prop*` and others | Menu and world | Scenery missing | Not until reload |
| Sky and yard `*.hdr`, `*.bin` | Menu and world | Plainer light, no yard animals | Not until reload |

"On a later request": a failed model is dropped from the cache (`engine/models.ts:93-97`), so asking again fetches it.
An unanswered request is not timed out by the game.

### Steps and pass criteria

For each row, in Playwright with `serviceWorkers: "block"`, route the pattern to a 503, then in a second run never answer
it. Load `/?platform=xbox`, then make a character in Single Player.

- [x] Menu answers within 5 s of the unbroken run on the same machine.
- [x] Character is in the world within 15 s of the unbroken run (asset rows; code rows never get there).
- [x] No page error other than the refused request itself.
- [ ] Screenshot matches "Player should see": checked, see "What the player really sees" below.
- [ ] Boot code row: within 30 s the screen says it could not load and offers a retry. **Fails today.**

Not tested: a slow but steady connection, a connection lost during play, and the
page itself failing (the shell then shows its own "could not be reached" screen, per `xbox/INSTALL.md`).

**The fatal gap, for its owner:** a missing boot file stops the page's script, and the shell has already taken its cover
away because the page itself loaded. `main.tsx:17-28` reloads once for a failed lazy import only. A boot screen written
into `web/index.html` (this branch has one, not merged) gives words to look at, but still needs a timeout and a retry.

### Needs Charlie's Series X (nothing above is a console result)

- [ ] App set to **Game**, then the diagnostics photo (both sticks, 1.5 s).
- [ ] Start the app on the home network: menu appears and answers the controller; note the seconds.
- [ ] Single Player, new character: in the world; note the seconds, or photograph where it stops.
- [ ] Switch the Xbox's network off, then start the app: photograph what it shows.

## What the player really sees (screenshots viewed)

Godot is now the primary game, Xbox first, and `web/` is the reference and fallback. These are results for the web build
only; nothing here tests the Godot build. Run on `main` `d74ba132`, headless Chromium, 1280x720, Low, Xbox preset,
service worker blocked. Each group was refused (503), then left unanswered. All images were looked at by the author, not
by a second reviewer. This is not a console result.

### Code files: all fail

| File | Refused | Unanswered (45 s) | Result |
| --- | --- | --- | --- |
| `hearthfen-*` | Blank dark screen, no words | The same | **FAIL** |
| `three-*` | Blank dark screen, no words | The same | **FAIL** |
| `Game-*` | One small line: "This device could not start WebGL: TypeError: Failed to fetch dynamically imported module…" | Hearthfen loading picture, bar moving, "Loading…" with no end | **FAIL** |
| `three-ktx2-*` | The same line, naming `Game-*` | The same endless loading picture | **FAIL** |

**The missing timeout and retry are confirmed by eye.** No case offers a button or a way back. The WebGL line is also
wrong: the device is fine, a file did not arrive (`web/src/App.tsx:104,135`). The one automatic reload
(`web/src/main.tsx:17-28`) did run for `Game-*` and did not help while the file stayed refused.

### Assets: all playable

| Group | Seen | Expected | Result |
| --- | --- | --- | --- |
| Texture decoder | Hero, Tanic, goblins and warlord as stand-ins; wolves counted, not seen | Missing or plain models | **PASS**, milder than expected |
| `adv_knight` | Village and Tanic normal; two soldiers without their model, by count only | Stand-in bodies | **PASS**, soldiers not seen |
| Title art | Dark background with embers, menu readable | The same | **PASS** |
| Player model | Brown-coated stand-in hero; unanswered, Tanic is a stand-in too | Stand-in hero | **PASS** |
| Villagers | Tanic as a red-haired stand-in with his name shown; his conversation opens | The same | **PASS** |
| Creatures | Goblins, redcap and wolves as visible stand-ins | A visible stand-in for any foe | **PASS** for those; deer by count only |
| Warlord | White-haired figure in a dark coat, visible but not recognisable as the warlord | Stand-in or absent | **PASS** |
| Props | Mossy guardian missing from its place, nothing else out of order | Scenery missing | **PASS** for the guardian; the other 13 not framed |
| Sky and yard | Darker, warmer light; hens gone | The same | **PASS**; the cat was not looked for |

Close views of foes, warlord, props and hens, and Tanic's conversation, were taken for refused files only. The unanswered
runs were seen at the menu, bedroll, Tanic and campfire, with the same counts of modelled creatures.

**For the Godot lane to answer, not tested here:** what a player sees when a scene or resource fails to load or never
finishes. The rule to carry over is plain words, a time limit and a retry button that works with the controller.
