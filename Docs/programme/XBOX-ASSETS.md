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
| `shared_boss_warlord_ironclad_lod1` | 414 | `engine/beasts.ts:10`, `play/mobs.ts:1043`; `spawnZoneBosses` is awaited at `Game.ts:2540` | **Keep** unless the owner separates the await: boot waits on the bosses |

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
