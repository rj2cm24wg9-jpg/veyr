# Prep C — gameplay test coverage map

Audited 21 Dec 2026 on `main` 6ad524ee (PR #174 merged), branch
`muse/prep-c-gameplay-tests` (branch-only; no PR while #175/#176 hold the
slots). 330 test files (incl. this slice): 313 unit under `web/src`, the rest under
`web/server` and `web/scripts`. `npm test` in `web/` auto-discovers
`src/**/*.test.ts`, `server/**/*.test.mjs` and `scripts/**/*.test.mjs` —
a new test file in those trees runs in CI with no registration step.

CI (`.github/workflows/ci.yml`) runs: all unit tests, asset/decision/bundle
checks, campaign sim, and these browser scripts — `smoke`, `endings`,
`ui-sheet`, `music`, `music-fight`, `zone-loading`, `zone-notice` + `map`,
`ui-layout`, `death-screen`, `black-frame` — plus bench validation and the
MP-T0 gate. Everything else below is script-only: it exists, but nothing
runs it unless a lane remembers to.

## Per-flow map

| Flow | Unit tests (CI via `npm test`) | Browser script | In CI? |
|---|---|---|---|
| Mining | `src/game/data/mining.test.ts`, `src/game/world/mineLayout.test.ts` (+ integrity twins) | `scripts/mining.mjs`, `camera-mining.mjs`, `w02-excavation.mjs` | No |
| Crafting | `src/game/systems/base-craft.integrity.test.ts`, `recipe-book.test.ts`, `src/net/solo-crafts.test.ts`, `src/ui/craftSeg.test.ts` | `scripts/crafting-depth.mjs`, `homestead-forge.mjs` (both need Vite **dev** for the funding hook) | No |
| Inventory / backpack / hotbar | `src/game/systems/hotbar.test.ts`, `src/ui/hotbarKey.test.ts`, `hotbarSeg.test.ts`, `bagCategory.test.ts`, `bagItemLabel.test.ts`; overflow: `src/game/play/terrain-pickups.test.ts`, `server/exchange.test.mjs`, `server/terrain-overflow-migration.test.mjs` | `scripts/hotbar-ui.mjs`, `terrain-overflow.mjs`; bag add/restore inside `smoke.mjs` | Smoke only |
| Combat | 45 files in `src/game/systems/combat/*.test.ts` (weapons, charged/run, crit, finisher, impact…) | Swing-hurts-wolf inside `smoke.mjs`; `scripts/qa.mjs`, `play.mjs`, `boss.mjs` (tour-based, no asserts) | Smoke only |
| Building / homestead | `src/game/systems/homestead.test.ts`, `settlement.test.ts`, `src/ui/buildHelp.test.ts`, `homesteadGlyphs.test.ts` | `scripts/homestead.mjs`, `homestead-forge.mjs`, `w01-protected-volumes.mjs` | No |
| Boss | `src/game/data/bosstune.test.ts`, `src/game/play/bosses/bram.test.ts`, `stevie.test.ts` (no Cookie/Boe/Finlay/GraveKing unit test) | `scripts/endings.mjs` (Finlay, GraveKing at two sizes), `bossfight.mjs` (Boe), `bram-spawn.mjs` | Endings only |
| Save / reload / Continue | `src/net/solo-save.test.ts`, `solo-characters.test.ts`, `food-save.test.ts`, `solo-db-port.test.ts` | `smoke.mjs`: reload restores position/bag/cache, offline reload, `.veyrsave` import fixtures; `map.mjs` survey survives reload | Yes |
| Mobile viewports / touch | none named mobile/touch | `ui-layout.mjs` (390×844, 844×390, 568×320, 480×280 + desktop), `death-screen.mjs`, `black-frame.mjs` (Low/Med/High × 3 profiles), `map.mjs` touchscreen taps at phone sizes; `bram-spawn.mjs --profile touch` | Layout/frames/map only |
| Multiplayer | `server/rpc.test.mjs`, `exchange.test.mjs`, `scripts/mp/forge.test.mjs` | `scripts/mp/scenarios.mjs` MPT-01…23 (join, shared boss, zones, reconnect, revive, spoofing, persistence) | Gate only: `expected.json` must-pass = MPT-02, 03, 06, 10, 14 |

Starter/open-world flows (`starter-flow.mjs`, `open-world-loop.mjs`,
`chapter2-flow.mjs`) also exist script-only.

## Gaps, ranked by player impact

1. **No CI gameplay flow beyond smoke.** Mining, crafting, building, boss
   fights and inventory manipulation can break on main and CI stays green;
   the scripts that would catch it are manual, and crafting/forge need a
   dev server (funding hook), so they cannot run against a preview build
   as-is. Fix direction: one preview-runnable flow script per system on
   the shared runner (`web/scripts/lib/flow.mjs`), added to CI with its
   own timeout step like the existing browser steps. Prep C slice 5 added
   the first: `scripts/mining-flow.mjs` (copper seam: no-pick refusal,
   Stone Pick equipped through the bag UI so `vm_equip` syncs, four hits,
   ore only on break) — preview-runnable, not yet in CI, not yet
   browser-run. Crafting/building/boss flows still owed; crafting needs a
   preview-safe funding route or a real gather-then-craft path.
2. **Touch gameplay is script-only.** Prep C slice 3 added the named
   `scripts/touch-gameplay.mjs` (844x390: stick move, drag look, Attack-button
   swing damages a wolf, prompt-button tap opens the mill cache; real pointer
   events for the verbs, teleports only as setup like smoke). It is not in CI
   yet — adding it as its own timed step is the remaining half of this gap.
   `perspective-check.mjs` phone branch already covered move+look.
3. **Continue path is only covered inside smoke's reload in CI.** Prep C
   slice 2 added the named regression script `scripts/save-reload.mjs`
   (bounded ~2-minute re-entry, explicit no-Continue FAIL line, position/
   zone/bag restore checks on the shared runner); it is not in CI yet —
   adding it as its own timed step is the remaining half of this gap.
   First preview run 21 Dec (branch build, SwiftShader, ~15 min wall):
   Continue/zone/bag restored, no page errors, but restored position
   (-7.4, -11.3) sat ~10 m from the (1.5, -16) teleport target. The script
   now logs the actual pre-save position and asserts restore fidelity
   against it, so landing drift vs restore relocation is distinguishable
   on the next run; smoke keeps the stricter target assertion.
4. **MP gate is 5 of 23 scenarios.** The rest are baseline-only because
   their time limits flake on CI runners (`scripts/mp/expected.json`);
   shared-boss/reconnect/revive regressions can land unnoticed.
5. **Boss unit coverage is Bram + Stevie only.** Cookie (#175) mechanics
   land with no boss unit test beside `bram.test.ts`/`stevie.test.ts`.

## How to run

```sh
cd web
npm test                                   # all unit tests (CI job: browser, step npm test)
node --test scripts/lib/flow.test.mjs      # one targeted file, no install needed for lib tests
npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
node scripts/smoke.mjs --url http://127.0.0.1:4173/ --out smoke-out
node scripts/hotbar-ui.mjs --url http://127.0.0.1:4173/ --out hotbar-out  # script-only flows likewise;
# mining.mjs / homestead.mjs default to the dev server (5173), pass --url to override
npm run dev                                # crafting-depth / homestead-forge need dev (funding hook)
npm run mp                                 # MP-T0 scenarios against local realm
```

New flow scripts: build on `web/scripts/lib/harness.mjs` (`open`, `tap`,
`enter`, `V`) for the browser and `web/scripts/lib/flow.mjs`
(`createFlow`, `bagEqual`, `bagGained`) for checks, page-error/font
closing checks and exit code — do not copy-paste another check runner.
