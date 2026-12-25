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

## Full download (Xbox)

On the Xbox title screen the whole game is fetched once (`web/src/update/offline.ts`), about 149 MB, each file checked
against its hash in `/version.json`. It can be stopped and resumed from the controller; after a release only the changed
files are fetched. A device takes one sound format, so the other (`.m4a` where Opus plays) and the `.woff` fonts are left.
`npm run check:bundle` fails if the listed files pass 200 MB (170 MB now).

Offline means Single Player. Shared worlds, sign-in and checking for updates need the network.

**Not verified:** a real console, or WebView2. Tested in Chromium with a simulated controller.
