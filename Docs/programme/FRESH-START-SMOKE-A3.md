# A3 fresh-start smoke evidence

Base: fetched `origin/main` at `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.
Branch: `devin/devin-a3-fresh-start-smoke`.
Early evidence commit: `408ef92`; the following commit records the comparison.

## Classification

**No confirmed fresh-start product regression.** The W01 caveat reports a
main-menu **Begin** timeout and a toast that never clears. Both tested
revisions rendered **Play**, **Single Player** and **Settings** on the title;
neither exposed a button named exactly **Begin**. A locator for that button
cannot match on either revision. This does not establish that the original run
used that locator: the originating script, command and stack are still
missing. The main CI smoke and shared `enter()` do not search for that button.
They select **Single Player**, create or select a character and world, and wait
for play. The shared harness also seeds `veyrmarch.hint=1` by default, so a stock
smoke does not exercise the first-play hint.

The actual **Tap to begin** target is an overlay in `App.tsx`, rendered only
after reaching play. It dismisses on pointer-down or after 12 seconds, and
saves the dismissal to local storage. The separate HUD toast in `Play`
is non-interactive (`pointer-events: none`). `Game.ts`'s `say()` issues a fresh
`toastId` for each message, restarting `Play`'s 3.2-second timer. One desktop
run observed the entry announcement replace the no-remedy message, then
the DOM toast became empty 3.19 seconds later. Mobile on current main showed
the hint disappear unaided, and both an initial `Speak to Tanic` toast and
a forced no-remedy toast independently detach. A stream of changing toast
text is not evidence that one toast is stuck.

`cb866a3fe6b39af73717a909012827a72ee5b993` has the same title, hint, toast,
shared harness and CI smoke code. The intervening changes touch the solo DB
message transport and a separate location-notice smoke. Both revisions
entered a fresh solo world in the unchanged smoke and in the focused probe;
neither reproduced a stuck toast. A timing-dependent W01-only issue is not
ruled out. The next step if it recurs is to record the exact revision and
command, failing selector/stack, and whether the toast text/ID changes during
the wait. No evidence warrants a product or harness edit or a new regression
assertion for the unspecified original failure.

## Reproduction and measurements

Serve each production build with `npx vite preview --host 127.0.0.1
--port PORT --strictPort` from `web/`: 4291 for current main (branch has the
same code) and 4292 for the detached comparison. Run the unchanged CI smoke
from each worktree with `node scripts/smoke.mjs --url http://127.0.0.1:PORT/
--out PATH`. The **two runs on `0dc5edd` and one on `cb866a3` completed,
with byte-identical stdout: 30 OK lines and no failures**. The stock script
hardcodes a 960×540 desktop context, briefly changes to 540×960 to verify
the portrait note, then goes back to 960×540. It provides no touch/mobile
or viewport flag, so the emulated mobile evidence below comes from the
separate focused probe, not a modified CI smoke. Complete output:

```text
ok   reduced-motion title stays still
ok   title parallax resumes when motion is allowed
ok   landscape note hidden on a landscape screen
ok   landscape note shown on a portrait screen
ok   landscape note hidden again on a landscape screen
ok   new solo character reaches the world
ok   a wolf is alive in the forest edge
ok   a swing damages the wolf
ok   the mill cache opens
ok   the cache adds to the bag
ok   position is written to the device's world
ok   position restored after reload (1.5, -16.0)
ok   bag restored after reload
ok   opened cache stays open after reload
ok   offline reload draws with Cinzel and Alegreya Sans (true, true)
ok   01-mill-cache.veyrsave: over at (1.5, -16); expected over at (1.5, -16)
ok   01-mill-cache.veyrsave: exact bag restored
ok   01-mill-cache.veyrsave: saved progression restored
ok   03-after-q_cookie.veyrsave: castle at (1198.27, 100.6); expected castle at (1198.27, 100.6)
ok   03-after-q_cookie.veyrsave: exact bag restored
ok   03-after-q_cookie.veyrsave: saved progression restored
ok   04-after-q_gate.veyrsave: kingdom at (3002.19, 38.74); expected kingdom at (3002.19, 38.74)
ok   04-after-q_gate.veyrsave: exact bag restored
ok   04-after-q_gate.veyrsave: saved progression restored
ok   the Royal Kennels load directly
ok   the Hunting Grounds are not loaded before waking
ok   the player dies in the Royal Kennels
ok   waking at the Royal Kennels entrance loads the Hunting Grounds
ok   no page errors
ok   no requests to Google Fonts
```

Raw logs: `~/veyr-a3-fresh-ci-main.log`, `~/veyr-a3-fresh-ci-main-2.log`,
and `~/veyr-a3-fresh-ci-cb.log`. Captures are in the `ci-main/`,
`ci-main-2/`, and `ci-cb866a3/` evidence directories, respectively. No smoke
failure stack or failure screenshot was produced. I inspected
`ci-main-2/smoke-reloaded.png` (play restored in Hearthfen).
`ci-main/smoke-01-mill-cache.png` is a dark frame, not visual proof of the
import; the unchanged smoke's position, inventory and progression assertions
all passed for that fixture.

The focused probe is archived at
`~/veyr-a3-fresh-start-evidence/fresh-start-probe.mjs`. Run
`node ~/veyr-a3-fresh-start-evidence/fresh-start-probe.mjs --url http://127.0.0.1:PORT/
--device desktop|mobile --flow tap|auto --out PATH` (use `--dpr .5` for
the lower framebuffer cost; CSS viewport sizes stay the same). Playwright
used a new Chromium profile/context each run, local PGlite only, low quality,
and a one-time override of the shared harness's hint preference to expose the
real first-play UI. Menu controls dispatched DOM clicks through Playwright;
the focused desktop hint check used pointer input. The probe creates a solo
character/world through the normal UI, observes DOM hint/toast transitions
and uses the existing `press("heal")` hook to produce a real game toast.

| Revision | Playwright viewport | Entered play | Hint | Toast DOM |
|---|---|---:|---|---|
| Current main | 1280×720 desktop, DPR 0.5 | 80.5 s | Pointer dismissal | No-remedy was replaced by entry announcement; last toast detached 3.19 s later |
| Current main | 844×390 emulated touch, DPR 0.5 | 86.5 s | Auto-dismissed after 12.42 s | Initial toast detached after 3.24 s; no-remedy after 3.20 s |
| `cb866a3` | 1280×720 desktop, DPR 1 | 131.6 s | Auto-dismissed after 12.62 s | No-remedy detached after 3.20 s |
| `cb866a3` | 844×390 emulated touch, DPR 0.5 | 67.3 s | Auto-dismissed after 12.20 s | No-remedy detached after 3.20 s |

Entry times are wall clock from probe startup under a shared SwiftShader
environment, not product performance comparisons. Passing runs had no
page errors or console errors. Warnings included RGBELoader deprecation,
multiple KTX2 loaders and an unused key-art preload. Preliminary runs hit a
45-second `New Character` wait on mobile while `Opening your worlds on this
device…` was actually on screen, or screenshot waits on both viewports;
subsequent runs reached play. The mobile wait was not a missing **Begin** or
a toast failure, and its exact cause was not established.

An additional desktop pointer run on `cb866a3` dismissed the hint but did
not observe the forced no-remedy text before the probe timed out. Its DOM
log still shows both startup toast messages disappearing. The same revision
did show and clear the forced message in its desktop auto-dismiss run.

Inspected screenshots and logs are under `~/veyr-a3-fresh-start-evidence/`:

- `main-tap-desktop/01-title.png` and `main-tap-mobile/01-title.png`: the
  respective 1280×720 and 844×390 menus, with no **Begin** button.
- `main-tap-mobile/99-failure.png`: the unrelated solo opening wait.
- `main-mobile-auto/99-failure.png`: continued mobile play with the hint and
  toast absent. The run hit a screenshot timeout after observing the hint;
  the later `cdp-main-mobile-auto/result.json` captures both detachments.
- `ci-main/smoke-wolf.png`: the unchanged CI smoke reached in-world combat.

The 12-second hint capture itself was not reliably obtainable in the
software-rendered runs; the hint and toast timings are from the recorded DOM
transitions. Physical mobile and the original W01 command remain unverified.

## W01 origin audit

`git ls-remote --heads origin 'refs/heads/*w01*' 'refs/heads/*anchor*'`
returned `devin/devin-a1-w01-anchors` at
`5baa3923d9349bf48e72700bbff96cf9ef6ad67f`, forked from `cb866a3`.
The branch changes only `layout.ts`, `protectedAnchors.ts` and
`protectedAnchors.test.ts`. Its shared harness and both smoke entry points
are byte-identical to `0dc5edd`.

I fetched and searched all 271 advertised origin heads (including 32
`codex/*` heads), checking smoke/harness changes since the merge base with
`cb866a3` and searching `web/scripts` and `.github` for **Begin** selectors,
the first-play hint selector and toast waits. The two non-merge harness
changes were the zone-offset table on `claude/relaxed-turing-9oooya` and
the optional device pixel ratio on `devin/1797185000-black-frame-test-wip`;
neither changed the entry flow. For example, the wait in
`claude/backpack-storage`'s `storage.mjs:255` expects a toast to **appear**
after interacting with the backpack full. The progression check waits for
HUD text during its ore scenario, and the dialogue check records toast text
from conversations. None checks fresh-start toast dismissal. The **Begin**
matches were a variable and an assertion message, not selectors. Neither
W01 commit has a separate smoke script or recorded
failure stack in its tree.

No candidate reproducer was found to run against both checkouts. Without its
command or trace, there is no A1 patch to propose and no demonstrated
game-code bug to fix. Audit outputs are in
`~/veyr-a3-fresh-start-evidence/origin-smoke-branches.tsv` and
`origin-plain-begin-toast-grep.txt`.

## Scope and validation

`npx tsc --noEmit -p .` exited 0; `npm test` reported 1925 tests, 1925
passed, 0 failed, 0 skipped; builds printed `✓ built in 13.61s` (current
main) and `✓ built in 48.93s` (comparison). No product code, tests, timeout
settings, save schema, live database, or Slot #7 changes. No PR or deployment.

Drive upload still unavailable after one follow-up retry: the connector
returned `Error listing tools on server 'google-drive'. Please try again.`
No upload is claimed.
