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
--out PATH`. Both runs printed:

```text
ok   new solo character reaches the world
ok   a swing damages the wolf
ok   the mill cache opens
ok   the cache adds to the bag
ok   position is written to the device's world
ok   position restored after reload (1.5, -16.0)
ok   bag restored after reload
ok   opened cache stays open after reload
```

These lines establish the fresh-start result, not a full-suite pass.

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

## Scope and validation

`npx tsc --noEmit -p .` exited 0; `npm test` reported 1925 tests, 1925
passed, 0 failed, 0 skipped; builds printed `✓ built in 13.61s` (current
main) and `✓ built in 48.93s` (comparison). No product code, tests, timeout
settings, save schema, live database, or Slot #7 changes. No PR or deployment.

Drive upload unavailable: the connector returned `Error listing tools on
server 'google-drive'. Please try again.` No upload is claimed.
