# Xbox integration: merge order, conflict map, PR text

Snapshot of 25 Dec 2026, main at `9b6b446e`, last branch push seen 13:51 UTC. Nothing here has been merged,
deployed or opened as a pull request by this lane. Branches were still moving: compare heads first.
No real Xbox has run any of it.

## Do this first

**Merge the controller branch (`upbeat-darwin`) before any more hint lines that name a button.** It swaps two
buttons (View = backpack, D-pad up = equipment) and moves `isWork` to `input/padWork.ts`. Grok hint branches
written against the old layout make 8 unit tests fail once both are in, and any that reach main first make
PR B fail until its tests are updated.

## Branches and heads

| Track | Branch | Head | Against the rest |
| --- | --- | --- | --- |
| Shell + pipeline | `claude/eager-ritchie-ur8szf` | `1b1f3c23` | clean |
| Shell test bridge | `claude/xbox-dev-shell` | `9b063c02` | clean (first commit already inside eager-ritchie) |
| Validation | `claude/affectionate-dirac-55qgkx` | `12cd851c` | clean |
| Guides | `claude/focused-ptolemy-ohwatr` | `785102dd` | clean |
| Controller | `claude/upbeat-darwin-ydseuf` | `c91b6f86` | clean |
| Building + crafting | `claude/dreamy-rubin-87rm8a` | `8914bffb` | clean |
| Dialogue + audio cues | `claude/friendly-bohr-p29tqq` | `76ac76f6` | clean |
| TV HUD | `claude/sharp-brahmagupta-o9cao9` | `5f13d58f` | 1 trivial conflict |
| Auth + saves | `claude/tender-bell-dq359w` | `77015279` | clean |
| Offline + assets | `claude/focused-hamilton-yx8hu0` | `8fcfadc9` | clean |
| Edge fallback QA | `claude/wonderful-noether-9f0a2n` | `b29f75d8` | **conflicts** |
| Multiplayer, voice, diagnostics | `claude/sharp-fermat-gjchrd` | `ade081f1` | **conflicts** |
| Performance | none seen | | |
| Hint lines | 19 `grok/xbox-*-guide` | [#286](https://github.com/rj2cm24wg9-jpg/veyr/pull/286) merged, [#287](https://github.com/rj2cm24wg9-jpg/veyr/pull/287) (osk) open | 2 conflict |

Xbox mode itself ([#283](https://github.com/rj2cm24wg9-jpg/veyr/pull/283)) is already on main.

## Merge order (never more than two feature PRs open; #88 stays held)

**PR A, the package.** `web/scripts/xbox.mjs` is the only file it touches under `web/`.

```sh
git switch -c xbox/package origin/main
git merge --no-ff origin/claude/eager-ritchie-ur8szf
git merge --no-ff origin/claude/xbox-dev-shell
git merge --no-ff origin/claude/affectionate-dirac-55qgkx
git merge --no-ff origin/claude/focused-ptolemy-ohwatr
```

**PR B, the game** (after A: `--bridge 1` reads `xbox/Veyrmarch/Bridge/bridge.js`). In this order:
`upbeat-darwin`, `dreamy-rubin`, `friendly-bohr`, `sharp-brahmagupta`, `tender-bell`, `focused-hamilton`,
then the fixes below.

**Then, each rebased by its own lane onto B:**

| Branch | Conflicts with | Files |
| --- | --- | --- |
| `wonderful-noether` | `upbeat-darwin` | `ui/PadLayer.tsx` |
| `wonderful-noether` | `tender-bell` | `net/solo.ts`, `ui/Online.tsx` |
| `sharp-fermat` | `tender-bell` | `main.tsx` |
| `grok/xbox-homestead-pad-guide` | `dreamy-rubin` | `ui/Homestead.tsx` |
| `grok/xbox-padlayer-guide` | `upbeat-darwin` | `ui/PadLayer.tsx` (move its text into `input/padPrompts.ts`) |

The other hint branches merge cleanly and can go through the queue one at a time after B.

### Fixes PR B needs

1. `web/src/App.tsx`: keep both imports, `PadHotbar` and `padText`.
2. `web/scripts/xbox-build.mjs`: its backpack steps press `Up`, which is now Equipment. Press `View` in the
   `await press("Up"); await until(() => has(".vm-item")...` lines (three at this head). Tested on the earlier
   head, which had one: 3 failures became 11/11.
3. `web/src/ui/xbox.css`: delete the television `.vm-bossline` block, `.vm-talk-wrap { padding-bottom }` and
   `.vm-talk p { font-size }`. The dialogue branch now styles these; with both, a boss line gets a plate inside
   a plate. Keep the `.vm-toast` offset.
4. `Docs/xbox/controller.md`: D-pad up = Equipment, View = Backpack.
   `Docs/programme/XBOX-BUILD-CRAFT.md` should not say the button map is unchanged.
5. Only for hint branches that are in by then: in `firstLoopPadGuide`, `mealPadGuide`, `padGuideLine` and
   `padGlyphGuide` tests, read `isWork` from `input/padWork.ts` and expect the new View / D-pad up names.
   These edit expected values to match a deliberate remap; no check is removed.

## Paused branches (measured on an earlier, smaller tree; expect no fewer)

| Branch | Conflicts |
| --- | --- |
| `claude/sharp-ritchie-gqzoaf` (mining) | `App.tsx`, `input/pad.ts`, `pad.test.ts`, `padPlay.ts`, `ui/PadLayer.tsx`, `scripts/xbox.mjs` |
| `claude/great-heisenberg-2wyst2` (voice) | `App.tsx`, `game/Game.ts`, `styles.css` |
| `claude/vibrant-mayer-bxok4k` (graphics) | `App.tsx`, `CREDITS.md` |
| `claude/busy-bohr-4zvn3y` (character) | none textual |

## Test results

**Current heads**, everything except `wonderful-noether`, `sharp-fermat` and the two conflicting hint branches:

- Types, build, bundle (Game 330.87 kB gzip), asset gate, seed (no diff): pass.
- `node --test xbox/test/*.mjs xbox/validate/*.test.mjs`: 274 pass.
- `npm test`: 8,814 pass, **8 fail**, 1 skipped. All 8 are fix 5. After the path and label edits, 3 expected
  strings in the four files still showed the old names (that targeted run: 19 pass, 3 fail).
  They were not edited further or re-run.
- **No browser checks on these heads.**

**Earlier heads** (about 12:50 UTC: controller `8844e145`, building `a29e11f1`, dialogue `7b866fb3`, HUD
`5f13d58f`, auth `9e279e9b`, six hint branches), Chromium, software renderer, simulated controller:

- `npm test` with fixes 3 and the glyph test applied: 8,724 pass, 0 fail, 1 skipped.
- `xbox.mjs` through the shell bridge (start, play, bag, places, save): all pass. One stall step failed once
  and passed on a second run.
- `xbox-build.mjs` 11/11 with fix 2; `mp/xbox-link.mjs` 9/9.
- `tv-hud.mjs` at 720p, 1080p, 1440p, 4K: passes; one talk check failed once and passed on re-runs.
- Boss plate fix: confirmed from computed styles, not from a picture.

The repo's Playwright expects a newer Chromium than the cloud image has; these runs set
`PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs`.

## PR A description

**Title:** Xbox Developer Mode package: shell, build workflow, package checks, guides

## What changed
A small Xbox app (`xbox/`) that opens the live game full screen and hands the console's controllers to it,
a free `xbox` workflow that builds and signs the package, a package and console-report checker, and
install, troubleshooting and release guides. The web game players run is unchanged.

## Backlog tasks
Xbox first package.

## How it was checked
`node --test xbox/test/*.mjs xbox/validate/*.test.mjs`. The `xbox` workflow last passed at `8165b2c2`: it built,
signed, installed and started the package on Windows and read its renderer report. **The workflow has changed
since, in commits marked `[skip ci]`: it must pass on this pull request before merge.** **Not run on a console.**

## Saves and database
- [x] No save field renamed or removed
- [x] No change to `web/server/schema.sql`

## Release
The package is downloaded from the workflow run. The workflow's push filter names
`claude/eager-ritchie-ur8szf`; drop it after the merge.

## PR B description

**Title:** Xbox in play: controller buttons, building and crafting, subtitles, TV layout, phone-to-TV code, updates

## What changed
View opens the backpack and D-pad up the equipment (a saved remap that would clash keeps the old pair).
Build mode says what is short; Y sets quantity and the hotbar. Spoken lines and sound cues are readable.
The television layout holds from 720p to 4K, and touch buttons hide while a controller is in use. A character
can be fetched from a phone with a short code. The game shows when an update is ready and what works offline.

The player key crosses a public realtime channel only encrypted (ECDH + AES-GCM), after both screens show the
same four digits and the sender confirms. Nothing is stored and there is no server change for it.

## Backlog tasks
Xbox controller, HUD, dialogue, building, sign-in and updates.

## How it was checked
Fill in from a fresh run on the pull request's own head (see "Test results"). Simulated controller and software
renderer only: **no real Xbox or phone, no frame-rate measurement.**

## Saves and database
- [ ] No save field renamed or removed (confirm on the final head; the save-health work touches `net/solo.ts`)
- [x] No change to `web/server/schema.sql` (no branch listed above touches `web/server/` or any SQL file)

## Release
Game code and the service worker change, so copy `Docs/ops/RELEASE_CHECKLIST.md` here. The merge queue deploys
`veyrmarch` and verifies it live.
