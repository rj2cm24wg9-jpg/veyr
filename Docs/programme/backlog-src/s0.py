from model import T
W = 'web/src/game/'
# ---------------- Stage 0 ----------------
T('P0-02', pri='P0', stage=0, lane='QA',
  outcome='None directly; every blocked task knows whether it may start',
  problem='Decisions D1–D21 exist only as recommendations in the plan; `Docs/programme/DECISIONS.md` does not exist yet',
  behaviour='`DECISIONS.md` lists D1–D21 with status (open / approved / rejected), the owner\'s choice, date and reason; the plan §6 links to it',
  approach='Create the file from the plan §6 register with every status **open**. Only the owner changes a status (a commit by the owner, or a PR the owner approves with the text "approved D<n>").',
  new=['Docs/programme/DECISIONS.md'], files=['Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md'],
  accept='Every decision row exists; all start "open"; a CI check (`web/scripts/check-decisions.mjs`) fails if a task card cites a decision missing from the file',
  tests='The decision check script in CI', visual='—', device='—', perf='—', saves='—', security='—', flag='—',
  done='Merged; the handover links it')
T('BENCH-01', pri='P0', stage=0, lane='QA',
  outcome='None directly (it makes every graphics and performance claim checkable)',
  problem='No repeatable benchmark. V4 counts were taken in one traversal session; Medium counts are suspect because `renderer.info` resets per render call on multi-pass frames',
  behaviour='`node web/scripts/bench.mjs --run cold|warm|traversal|disposal --tier low|medium|high --viewport <w>x<h> --views 1-12` writes the report in `Docs/perf/README.md` §8 format',
  approach='Generalise `web/scripts/tour.mjs` and the reference `Docs/perf/bench-reference-2026-11-29.mjs`. Add `?bench=1` (pins the tier, disables the auto step-down, enables test hooks), `?seed=N`, `?freeze=1`. Implement the per-pass counting of README §3 (`info.autoReset=false`, a wrapper around `renderer.shadowMap.render`, labelled composer passes). Add test hooks `__veyr.spawnTest(kind,n)` and `__veyr.fakePeers(n)` (bench mode only). Freeze view coordinates in `web/scripts/bench/views.json`. Resolve Playwright from a dev dependency; block fonts.googleapis until P0-05.',
  files=['web/scripts/tour.mjs', W + 'Game.ts', W + 'engine/post.ts', 'web/package.json'],
  new=['web/scripts/bench.mjs', 'web/scripts/bench/views.json'],
  deps=['T-00'],
  accept='(1) The method-validation scene in README §3 reports exact expected counts. (2) Two runs on one commit agree exactly. (3) The Low traversal of views 1–6 at 1280×720 reproduces the 2026-11-29 baseline within ±2%. (4) Cold runs exist for all twelve views × three tiers × four viewports (HEADLESS or DESKTOP) and are filed as `Docs/perf/BENCH_BASELINE_<date>.md`',
  tests='The validation scene as a CI test; a CI job runs Low cold views 1–6 at 844×390 on every PR touching `engine/`, `world/` or `Game.ts`',
  visual='The run\'s own screenshots', device='Open `?bench=1&view=1` once on a phone and download the JSON (proves the device path works; not a performance claim)',
  perf='Bench mode adds no cost when the flag is absent (verified: identical counts with and without the build flag)', saves='None', security='Test hooks compiled in but active only with `?bench=1`; they never touch realm RPCs',
  flag='URL flag `?bench=1`', done='A.1 + the baseline file filed and linked from `Docs/perf/README.md` §9')
T('BENCH-02', pri='P0', stage=0, lane='QA',
  outcome='None directly; tells Stage 2 exactly what to cut',
  problem='The causes of 254 calls / 779k triangles and of 36 vs 108 programs are unattributed',
  behaviour='A report per view: calls and triangles by pass and by category (terrain, foliage, building, prop, actor, fx, water, sky, ui); the 20 heaviest meshes; the program list with cache keys and which material created each',
  approach='Tag `userData.cat` and `userData.owner` where meshes are built (`engine/kit.ts` `ChunkBatch`, `Scatter`, `Batch`; zone builders; `engine/models.ts`; `engine/fx.ts`, `engine/particles.ts`). Extend `__veyr.heavy` to aggregate by tag. Hash `program.cacheKey` and map back to material constructors.',
  files=[W + 'engine/kit.ts', W + 'engine/models.ts', W + 'engine/fx.ts', W + 'engine/particles.ts', W + 'world/overworld.ts', W + 'world/zones/index.ts', W + 'Game.ts'],
  new=['Docs/perf/BUDGET_ATTRIBUTION_<date>.md'], deps=['BENCH-01'],
  accept='≥ 95% of calls and triangles attributed to a category; every program mapped to a constructor; the P0-12, PERF-04, G-13 and G-12a cards are updated with their expected savings from this data',
  tests='Unit: tagging helper', visual='—', device='—', perf='Tags are plain object fields; no runtime cost', saves='None', security='None', flag='—',
  done='Report filed; the four cards updated in the same PR')
T('T-00', pri='P0', stage=0, lane='GP',
  outcome='None (enables behaviour-identical refactors and deterministic benchmarks)',
  problem='`Game.ts` calls `Math.random` 32 times, including damage spread, crit and loot visuals, so two runs cannot be compared',
  behaviour='`rng()` from `engine/rng.ts` everywhere gameplay draws randomness; seeded by `?seed=N` (mulberry32), `Math.random` otherwise',
  approach='Add `engine/rng.ts` exporting `rng()` and `seedRng(n)`. Replace gameplay `Math.random` in `Game.ts`, `play/mobs.ts`, `play/boss.ts`, `play/bosses/*.ts`. Purely visual randomness (particles) may stay, listed in a comment. Add a combat event log hook `__veyr.combatLog()` (test mode).',
  files=[W + 'Game.ts', W + 'play/mobs.ts', W + 'play/boss.ts', W + 'play/bosses/boe.ts', W + 'play/bosses/finlay.ts', W + 'play/bosses/graveking.ts'],
  new=[W + 'engine/rng.ts'],
  accept='With `?seed=1` two scripted runs of the existing `web/scripts/qa.mjs` produce identical combat logs; without a seed, behaviour is statistically unchanged (unit test: mean of 10k draws 0.5 ± 0.01)',
  tests='Unit for `rng`; the harness log comparison', visual='—', device='—', perf='—', saves='None', security='Seed accepted only in test mode', flag='Seed only with `?seed=`', done='A.1')
T('P0-04', pri='P0', stage=0, lane='QA',
  outcome='None (licences and provenance are clean before any new asset lands)',
  problem='14 GLB files (KayKit Adventurers and Skeletons, Quaternius animals; CC0), 12 painted WebP images, fonts and libraries have no register',
  behaviour='`THIRD_PARTY_NOTICES.md` and `Docs/art/ASSET_REGISTER.csv` (path, source URL, licence, author, version/date, modifications, AI-assisted y/n with tool and clean-up); CI fails on an unregistered file under `web/public`',
  approach='Script `web/scripts/check-assets.mjs` walks `web/public` and compares with the CSV; also checks `package.json` licences with `license-checker`-style output. Where provenance of the painted key art cannot be established from the repository, mark "provenance: ask owner" — never guess. Also covers former P0-14.',
  files=['.github/workflows/ci.yml', 'web/public/models', 'web/public/art'],
  new=['THIRD_PARTY_NOTICES.md', 'Docs/art/ASSET_REGISTER.csv', 'web/scripts/check-assets.mjs'],
  accept='Every file under `web/public` has a row; adding an unregistered file fails CI; no "unknown" licence for a dependency',
  tests='The check script in CI', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='A.1', supersedes='P0-14')
T('P0-05', pri='P0', stage=0, lane='UI',
  outcome='The game\'s fonts load offline and with no third-party request',
  problem='Cinzel and Alegreya Sans load from Google Fonts; in headless runs this request even hangs page loads',
  behaviour='Fonts served from `web/public/fonts`, cached by the service worker',
  approach='Download the OFL font files (woff2, Latin subset), add `@font-face` in `web/src/styles.css`, remove the Google link from `web/index.html`, add the files to `web/public/sw.js` precache, register in P0-04.',
  files=['web/index.html', 'web/src/styles.css', 'web/public/sw.js'], new=['web/public/fonts/'], deps=['P0-04'],
  accept='Zero requests to `fonts.googleapis.com`/`gstatic` (network log); text renders with the network blocked after the first load', tests='A.1 + a Playwright network-block check', visual='Title and HUD screenshots identical within 1% (README §7)', device='—', perf='Download before title does not grow by more than the font files (≤ 120 kB)', saves='—', security='Removes a third-party request', flag='— (revert)', done='A.1')
T('P0-07', pri='P0', stage=0, lane='QA', outcome='Agent branches get CI', problem='CI push triggers are `main`, `claude/**`, `slice/**`; `devin/**` pushes run nothing',
  behaviour='CI runs on pushes to `devin/**` and `feature/**`', approach='Add the patterns to `.github/workflows/ci.yml` `on.push.branches`.', files=['.github/workflows/ci.yml'],
  accept='A push to a `feature/` branch shows a CI run', tests='The run itself', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='A.1')
T('P0-06', pri='P0', stage=0, lane='QA', outcome='Fewer broken builds reach players',
  problem='No browser test runs in CI', behaviour='Title → new solo character → world → one swing that damages a wolf (via `teleport`) → save → reload → position and inventory restored',
  approach='Playwright script using the BENCH-01 setup and `__veyr` hooks; runs headless in CI.', files=['.github/workflows/ci.yml', W + 'Game.ts'], new=['web/scripts/smoke.mjs'], deps=['P0-07', 'BENCH-01'],
  accept='< 10 min in CI; a deliberately broken save field makes it fail', tests='Itself', visual='Final screenshot attached as an artefact', device='—', perf='—', saves='It is the first save check', security='—', flag='—', done='A.1')
T('P0-08', pri='P0', stage=0, lane='UI', outcome='Developers and testers can see performance on any device',
  problem='No in-game performance readout', behaviour='Settings > Developer toggle: fps, frame p50/p95/p99, calls and triangles by pass, programs, textures, geometries, heap; `__veyr.perfLog(60)` downloads JSON',
  approach='Reuse the BENCH-01 per-pass counters; overlay in `App.tsx`; ring buffer of frame times in `Game.ts`.', files=[W + 'Game.ts', 'web/src/App.tsx'], deps=['BENCH-01'],
  accept='Values match BENCH-01 output for the same view; a phone can download the log', tests='Unit for the percentile maths', visual='Screenshot of the overlay at 390×844', device='One phone download', perf='Overlay off: zero cost; on: ≤ 0.2 ms (DESKTOP)', saves='Setting stored in `veyrmarch.settings`, additive', security='—', flag='Off by default', done='A.1')
T('E2E-02', pri='P0', stage=0, lane='QA', outcome='Existing players never lose progress',
  problem='Upcoming gameplay, quest and SQL changes can strand in-progress saves; no fixtures exist from the current build',
  behaviour='Fixtures from **today\'s build**: solo PGlite exports and realm SQL dumps at new character; each main-quest step of `q_bell`…`q_wasteland`; after each boss; with every unique owned; with Codex fields (`tal`, `fd`, `b`, `bn`, marks) populated; local codex JSON for each',
  approach='Drive the game with the harness and test hooks; export via the existing "save to file"; dump the local realm with `pg_dump` of `vm_*`; commit under `web/server/fixtures/e2e/`.', files=['web/server/fixtures'], new=['web/server/fixtures/e2e/', 'web/scripts/e2e/capture.mjs'], deps=['P0-06'],
  accept='Every fixture loads in today\'s build and continues to its next step (scripted)', tests='Loader test over all fixtures', visual='—', device='—', perf='—', saves='Defines the compatibility baseline', security='Fixtures contain no real player data (synthetic characters only)', flag='—',
  done='Merged **before** any task that changes quests, items, progression, Codex or SQL (enforced by those cards\' dependencies)')
T('P0-11', pri='P0', stage=0, lane='QA', outcome='Save breaks are caught before players see them', problem='Only `web/server/fixtures/v1-*` exist and the solo loader is not tested',
  behaviour='`npm test` loads every E2E-02 fixture and the v1 fixtures through PGlite and the client loader', approach='Extend `web/server/rpc.test.mjs` (or a new `fixtures.test.mjs`) to load each fixture and call `vm_enter`/`vm_heartbeat`; add a client-loader unit test for `loadCodex` with each codex JSON.',
  files=['web/server/rpc.test.mjs', W + 'data/codex.ts'], new=['web/server/fixtures.test.mjs'], deps=['E2E-02'],
  accept='Removing or renaming any save field fails CI', tests='Itself', visual='—', device='—', perf='—', saves='Core purpose', security='—', flag='—', done='A.1')
T('MP-T0', pri='P0', stage=0, lane='SV', outcome='None (multi-client testing possible)',
  problem='No way to run several clients against one realm in CI', behaviour='Four browser contexts against the local realm in one CI job; `__veyr.net()`, `encounter()`, test-only `forge()`; driver library',
  approach='As `MULTIPLAYER_TEST_SPECIFICATION.md` §2.1: render-light test mode, local realm via `web/server/dev-server.mjs` and `web/server/db.mjs`, Playwright contexts.', files=['web/server/dev-server.mjs', 'web/server/db.mjs', W + 'Game.ts', 'web/src/net/realm.ts', 'web/src/net/room.ts'], new=['web/scripts/mp/driver.mjs'], deps=['P0-06'],
  accept='Four contexts run in one CI job in < 15 min', tests='Itself', visual='—', device='—', perf='—', saves='—', security='`forge()` exists only in test builds; a unit test asserts it is absent from production bundles', flag='Test mode only', done='A.1')
T('MP-T1', pri='P0', stage=0, lane='SV', outcome='None (an honest multiplayer baseline)', problem='Nobody knows which MPT scenarios pass today',
  behaviour='MPT-01…MPT-22 run against today\'s code; each marked pass or fail', approach='Implement the scenarios in the MP-T0 driver; failures filed as issues, not fixed here.', files=['web/scripts/mp/driver.mjs'], new=['Docs/perf/MP_BASELINE_<date>.md'], deps=['MP-T0'],
  accept='Report filed with the failing list', tests='Itself', visual='—', device='—', perf='—', saves='—', security='SEC results recorded as "today fails" where expected', flag='—', done='Report filed')
T('MP-T3', pri='P0', stage=0, lane='SV', outcome='Boss scaling is tested at every party size', problem='`rpc.test.mjs` boss tests skip the 3-fighter case and the per-n multiplier',
  behaviour='Tests for n = 1, 2, 3, 4 of `vm_boss_reset` scaling and `vm_boss_hit` pricing; plus the movement check (a 9 m/s roll for 0.46 s is accepted)', approach='Extend `web/server/rpc.test.mjs`.', files=['web/server/rpc.test.mjs'],
  accept='Tests pass at n = 1–4 against today\'s SQL', tests='Itself', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='A.1')
T('E2E-01', pri='P0', stage=0, lane='QA', outcome='None (a bot that plays the campaign)', problem='No route-driven campaign bot exists',
  behaviour='Route files, combat and boss routines, checkpoints and a report (E2E spec §1)', approach='Build on the MP-T0 driver and `__veyr` hooks; routes per quest in `web/scripts/e2e/routes/*.json`.', files=['web/scripts/mp/driver.mjs'], new=['web/scripts/e2e/bot.mjs', 'web/scripts/e2e/routes/'], deps=['MP-T0', 'T-00'],
  accept='The bot completes Act I from the title on today\'s build', tests='Itself', visual='Checkpoint screenshots', device='—', perf='—', saves='Uses fresh characters', security='—', flag='—', done='A.1')
T('E2E-03', pri='P0', stage=0, lane='QA', outcome='None (a measured campaign baseline)', problem='Bottlenecks are known only from simulation',
  behaviour='Test A bot runs today\'s build to the Grave King with the four main-path profiles of the quest map §5.1 (50%, 75%, 100% of foes)', approach='Run E2E-01 with kill-share parameters; record XP at each gate, refusals and grind time.', files=['web/scripts/e2e/bot.mjs'], deps=['E2E-01'],
  accept='Report filed; the bot\'s XP at each gate agrees with the simulator (`Docs/design/sim/`) within 10%; at 50% it is refused `q_keep` and `q_wasteland` as predicted', tests='Itself', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='Report filed')
T('EC-00', pri='P0', stage=0, lane='QA', outcome='Balance changes are predictable', problem='The simulator exists only as reference Python in `Docs/design/sim/`',
  behaviour='`node web/scripts/sim/campaign.mjs` reproduces `Docs/design/sim/RESULTS_2026-11-29.md` exactly from the data files and prints it in CI; adds caches, walls and bounties to crowns',
  approach='Port the reference model (parse `seed.sql`, import the TS data directly). Keep the five profiles.', files=['web/server/seed.sql', W + 'data/quests.ts', W + 'data/bosses.ts', W + 'data/progression.ts', W + 'data/explore.ts', W + 'data/mining.ts'], new=['web/scripts/sim/campaign.mjs'],
  accept='Output equals the reference results for `eb6ca56`; CI prints the before/after table on every PR touching XP, loot, quests or prices', tests='Snapshot test of the output', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='A.1')
T('CP-02', pri='P0', stage=0, lane='UI', outcome='The game ends with the right words',
  problem='After the Grave King the ending shows Finlay\'s text and "TO BE CONTINUED"',
  behaviour='After `q_wasteland`: "The Grave King has fallen. The salt road waits." (approved facts only; gameplay design §9A). After `q_keep` online without Chapter II: Finlay\'s text as today',
  approach='`App.tsx` `Ending` takes an `ending: "finlay" | "graveking"` prop; the two triggers in `Game.ts` (`mode = "end"` at ≈ lines 3534 and 4789) pass it.', files=['web/src/App.tsx', W + 'Game.ts'],
  accept='The harness reaches both endings through test hooks; screenshots of both', tests='A.1 + harness', visual='Both ending screens at 844×390 and 1280×720', device='—', perf='—', saves='None (no stored field)', security='—', flag='— (revert)', done='A.1')
T('CP-06', pri='P1', stage=0, lane='GP', outcome='Hearthfen villagers are no longer confused with story characters',
  problem='Hearthfen villagers v1–v3 are called Holt, Elspeth and Old Maree, the same names as story NPCs elsewhere',
  behaviour='v1 Holt → Harl, v2 Elspeth → Edda, v3 Old Maree → Old Mabry', approach='Edit `play/npcs.ts`; add a unit test that no NPC name repeats across all NPC tables.', files=[W + 'play/npcs.ts'],
  accept='The uniqueness test passes', tests='Unit', visual='—', device='—', perf='—', saves='NPC names are not saved', security='—', flag='—', done='A.1')
T('CP-08', pri='P0', stage=0, lane='SV', outcome='No forced grinding on the main path',
  problem='`vm_quest` refuses main quests below their level; simulation: a main-path player killing 50% of foes is 88 XP short of `q_keep` and 1,438 short of `q_wasteland`; 75% is 760 short',
  behaviour='Main quests (`main: true`) start below their `level`; the offer shows "The road ahead is dangerous. You are level N; level M is advised." Side quests keep their hard gate. Recommended levels: `q_keep` 10, `q_wasteland` 14 (quest map §5.1)',
  approach='Server: in `vm_quest` start, skip the level check when `def->>\'main\' = \'true\'` and return `warn: true`. Client: `systems/quests.ts` `canStart` mirrors it. Data: `q_keep.level` 11 → 10, `q_wasteland.level` 15 → 14 in `data/quests.ts`; regenerate the seed with `web/server/gen-seed.mjs`. Replace the objective text at `Game.ts` ≈ line 1083 so it no longer tells the player to grind.',
  files=['web/server/schema.sql', 'web/server/seed.sql', 'web/server/gen-seed.mjs', W + 'systems/quests.ts', W + 'data/quests.ts', W + 'Game.ts', 'web/server/rpc.test.mjs', W + 'systems/quests.test.ts'], deps=['E2E-02', 'P0-11', 'EC-00'],
  accept='A level-9 character can start `q_keep` with the warning; a level-13 character can start `q_wasteland` with the warning; a level-10/14 character sees no warning; side quests still refuse below level; EC-00 shows no XP change',
  tests='RPC test + quests unit test; E2E PM-02', visual='Offer screenshot with the warning', device='—', perf='—', saves='No stored change; fixtures refused today can now start', security='Server still validates prerequisites and steps', flag='— (data and SQL; rollback = revert, realm migration only with the next approved migration)', done='A.1')
T('P0-03a', pri='P0', stage=0, lane='QA', outcome='None (evidence before the branch decision)',
  problem='PR #1 (`devin/veyrmarch-overhaul` → `main`, head `eb6ca56`, open) has no recorded CI result on its head',
  behaviour='The PR carries a green CI run on its head commit, the smoke and harness outputs, and the rollback deployment id', approach='Re-run CI on the PR head; attach artefacts. **No merge.**', files=['.github/workflows/ci.yml'], deps=['P0-06', 'P0-07'],
  accept='The PR shows the check, the artefacts and the rollback deployment id recorded (the last production on a different commit is `dpl_Gid31SjZcZ6ZRnfgBn3qfVfcSGtk` at `e8bc3ff`; re-check at the time)', tests='—', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='Evidence posted on the PR')
T('P0-03b', pri='P0', stage=0, lane='QA', decisions=['D3'], outcome='Production is built from `main`',
  problem='Production deploys from `devin/veyrmarch-overhaul`; `main` is 98 commits behind',
  behaviour='`main` fast-forwards to `eb6ca56`; the owner switches Vercel\'s production branch to `main`', approach='Owner action in GitHub and Vercel. Devin only prepares the checklist (Q-01).', files=[], deps=['P0-03a'],
  accept='The production deployment\'s `githubCommitRef` is `main` at the same commit; live asset hashes unchanged', tests='—', visual='—', device='Owner opens the live site', perf='—', saves='No data change', security='—', flag='Rollback: promote the previous deployment', done='Owner confirms')
T('P0-03c', pri='P0', stage=0, lane='QA', decisions=['D3'], outcome='Nobody can break production with a direct push',
  problem='No branch protection', behaviour='`main` requires PRs and green checks; no force push', approach='Owner sets branch protection; feature branches deploy as previews only.', files=[], deps=['P0-03b'],
  accept='A direct push to `main` is refused', tests='—', visual='—', device='—', perf='—', saves='—', security='Core purpose', flag='—', done='Owner confirms')
T('Q-01', pri='P0', stage=0, lane='QA', outcome='Releases are repeatable and reversible', problem='No release checklist',
  behaviour='`Docs/ops/RELEASE_CHECKLIST.md` used for every production deploy: build hash, CI links, database migration steps (if any, owner-approved), rollback deployment id, post-release smoke', approach='Write the checklist; reference it from the PR template.', new=['Docs/ops/RELEASE_CHECKLIST.md', '.github/pull_request_template.md'], deps=['P0-03a'],
  accept='The checklist is used in the next release PR', tests='—', visual='—', device='—', perf='—', saves='Lists the save fixtures run', security='No secrets in the checklist', flag='—', done='A.1')
T('P0-01', pri='P1', stage=0, lane='QA', decisions=['D2'], outcome='A new reader learns in the first screen what the production game is',
  problem='README, PROJECT_AUDIT and KNOWN_ISSUES still describe the earlier Unity-first state in places', behaviour='README top rewritten; TD-010 closed; PROJECT_AUDIT marked superseded; OVERHAUL_NOTES numbers corrected to the benchmark package',
  approach='Documentation edit after D2.', files=['README.md', 'TECHNICAL_DEBT.md', 'PROJECT_AUDIT.md', 'KNOWN_ISSUES.md', 'Docs/programme/OVERHAUL_NOTES.md'],
  accept='Owner reads and accepts', tests='—', visual='—', device='—', perf='—', saves='—', security='—', flag='—', done='Merged')
T('P0-09', pri='P0', stage=0, lane='QA', decisions=['D6'], outcome='Real frame-rate evidence on real phones',
  problem='No device has ever been measured', behaviour='DEVICE runs of `Docs/perf/README.md` §6 on every reference device: views 1–12 at each tier, the 30-minute thermal run and a Boe fight',
  approach='Use the BENCH-01 `?bench=1` URL and the P0-08 log. Testers follow `Docs/perf/DEVICE_PROTOCOL.md` (new).', new=['Docs/perf/DEVICE_PROTOCOL.md', 'Docs/perf/DEVICE_BASELINE_<date>.md'], deps=['BENCH-01', 'P0-08'],
  accept='A table with measured values, device model, browser version and thermal notes for every device; nothing estimated', tests='—', visual='—', device='Core purpose', perf='Core purpose', saves='—', security='—', flag='—', done='Report filed; Stage 2 performance exit uses it')
T('P0-10', pri='P1', stage=0, lane='QA', decisions=['D7'], outcome='Crashes are seen and fixed',
  problem='No error reporting', behaviour='Uncaught errors and WebGL context loss reported with build hash, tier and zone; no personal data; opt-out in Settings',
  approach='The provider chosen in D7, loaded lazily; a privacy note in Settings.', files=['web/src/main.tsx', 'web/src/App.tsx'], deps=['P0-08'],
  accept='A test error from a preview deploy appears in the dashboard; opt-out stops it', tests='Unit for the payload scrubber', visual='—', device='—', perf='≤ 15 kB gzip, loaded after first play', saves='Opt-out setting additive', security='No personal data (scrubber test)', flag='Off until D7 approved', done='A.1')
T('MP-T2', pri='P0', stage=0, lane='SV', decisions=['D9'], outcome='Multiplayer can be tested on real infrastructure without touching production',
  problem='No Supabase test project', behaviour='A test project seeded from `schema.sql` and `seed.sql`, with a reset script that refuses the production project reference',
  approach='Owner creates the project (D9); Devin writes `web/server/reset-test.mjs` with a hard-coded production-ref guard; secrets go into CI only.', new=['web/server/reset-test.mjs'], deps=['MP-T0'],
  accept='The reset script refuses the production ref (unit test); an L4 run is possible', tests='Guard unit test', visual='—', device='—', perf='—', saves='Never touches production', security='Production guard', flag='—', done='A.1')
