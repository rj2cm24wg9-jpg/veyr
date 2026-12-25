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
