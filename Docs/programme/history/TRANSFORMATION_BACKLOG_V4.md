> **HISTORY — NOT ACTIVE.** This is the V4 backlog, kept for reference. The active backlog is `Docs/programme/TRANSFORMATION_BACKLOG.md` (V5). Do not implement anything from this file. Retired IDs are mapped in V5 Part D.

# Veyrmarch transformation backlog (V4)

Companion to `AAA_QUALITY_UPGRADE_PLAN.md`. Written 29 November 2026 against `eb6ca56`; **V4 the same day**. Production re-verified: deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, commit `eb6ca56`, no newer commits on any branch.

**Structure.**

| Part | Contents |
| --- | --- |
| **A** | The stage map, inherited field defaults, and **full task cards** for every Stage 0 and Stage 1 task and the critical Stage 2–3 tasks |
| **B** | All other tasks as compact rows. They inherit the Part A defaults for any field not shown |
| **D** | Game-complete gate |
| **E** | ID history |
| **C** | V1–V3 detailed tables, retained for history, with supersession notes (placed last) |

**Priorities.**

- **P0:** foundation or blocker.
- **P1:** transforms the game.
- **P2:** content and polish.

(V3's P3 items are now P2, deferred to after the gate.)

**Effort** is in agent-days, with uncertainty L (±25%), M (×2) or H (×3).

---

# Part A

## A.1 Inherited defaults

Every task inherits these unless its card says otherwise.

| Field | Default |
| --- | --- |
| Automated tests | `npx tsc --noEmit`, `npm test`, `npm run build`, smoke test (P0-06), E2E Test B fixture load (E2E-04) when the task touches saves, quests, items or SQL |
| Screenshots | Before/after at 844×390 and 1280×720 for any visible change; graphics tasks: benchmark scenes at Low and High (graphics spec §8) |
| Device / human | None, unless the card says so |
| Performance | No benchmark scene may exceed its tier budget by more than it did before the task; no new shader programs beyond the card's allowance; JS heap within 5% |
| Save compatibility | Additive fields only; old saves (localStorage codex, PGlite solo world, realm SQL fixtures) load and play unchanged |
| Security | No new client-decided outcome; any outcome RPC is idempotent with an intent id (MP design §2.3) |
| Rollback / flag | Visible or feel-changing behaviour sits behind a `localStorage` flag `veyrmarch.ff.<name>` (default **off** until accepted, then on); rollback = flag off or revert the PR |
| Definition of done | Acceptance met; defaults met; merged to `main` (or to `devin/veyrmarch-overhaul` before P0-03b); `DEVELOPMENT_LOG.md` entry with what was and was not tested |

## A.2 Stage map (the order of work)

Arrows show hard dependencies. **Bold** = full card in A.3. MP tasks run inside each stage as shown.

| Stage | Purpose | Tasks in order |
| --- | --- | --- |
| **0 — Verification and safety** | Baselines, fixtures, CI, quick fixes | **BENCH-01** → **BENCH-02**; **P0-04**, **P0-05**, **P0-07**, **P0-06**; **P0-08**; **E2E-02**; **P0-11**; **T-00**; **MP-T0** → **MP-T1**, **MP-T3**; **E2E-01** → **E2E-03**; **EC-00**; quick fixes **CP-02**, **CP-06**, **CP-08**; **EC-01** once D19 is decided; then **P0-03a** → P0-03b (owner) → P0-03c |
| **1 — Core gameplay foundations** | Movement, swept hits, timing, identity, poise | **T-01** (net glue) and **T-02** (combat) extraction → **N-00** → **N-02** (markers) → **CB-01** (swept hits) → **CB-02** (MVP movesets) → **CB-03** (poise) → **CB-04** (parry, riposte, guard break) → **CB-05** (reactions) → **GX-01** (movement) → **CB-06** (lock switching) → **CB-07** (feedback) → **CB-08** (MVP feel gate); MP-01, MP-02, MP-03 in parallel |
| **2 — Visual foundations** | Budget recovery, lighting, materials, terrain, animation, character | **P0-12** → **G-13** → **PERF-03** → **G-01** → **G-02** → G-03, G-04 → A-10 → A-11 → G-10 → G-11 → G-12; **N-01** → N-03; A-01 → A-02 (D5) → A-03; A-20..A-23 (art) → G-14; G-05, G-15, G-16 later; MP-04..MP-08, MP-10a..e in parallel |
| **3 — Enemies and bosses** | Roles, behaviour, four bosses | EN-01, EN-02 → EN-03; **BS-00** → **BS-01** (Grave King) → BS-02, BS-03, BS-04 → BS-05; CB-09..CB-16 (expansion); MP-11..MP-15, MP-30..MP-34 |
| **4 — Campaign and world** | Quests, regions, progression, economy, exploration | CP-09 → CP-10; CP-01 (D17); CP-03, CP-04 → CP-05; RG-01..RG-04; EX-01..EX-03; EC-02..EC-07; R-01 (D1); MP-10f (owner rollout) |
| **5 — Presentation and co-op** | UI, audio, cinematics, co-op, endgame | U-01 → U-06, U-07, U-08, U-15, U-10, U-04, others; AU-01..AU-06; C-01..C-05; F-01..F-08; CO-01..CO-07; MP-20..MP-24, MP-50, MP-51; EG-01..EG-05 |
| **6 — Full quality verification** | Prove it | E2E-04..E2E-09, MP-T4, MP-T5, MP-T6, PF-01..06 runs, Q-01..Q-07 → **game-complete gate** (Part D) |

Also in Stage 0:

- **Owner-recorded tasks:** P0-01 (after D2) and P0-02 (`DECISIONS.md`, which now records the plan §11 register).
- **Decision-blocked tasks:** P0-09 (real-device baseline, blocked on D6) and P0-10 (error reporting, blocked on D7). Stage 0 can close without them; Stage 2's performance exit cannot.
- **P0-14** is folded into the P0-04 card.
- **P0-13** (chunk split) moves to Stage 2.

**Not blocked by owner decisions:** everything in Stages 0–1, and Stage 2 except A-02/A-03/A-05..A-08 commissions (D5). Stage 3 is unblocked except P1/P3 presentation details (BS-03, BS-04) and P2 (the Grave King's last line). See the plan §11 for the decision register.

## A.3 Task cards

Card fields:

1. ID
2. Priority
3. Player-visible outcome
4. Problem
5. Intended behaviour
6. Approach
7. Files (verified to exist at `eb6ca56` unless marked *new*)
8. Assets
9. Dependencies
10. Acceptance
11. Automated tests
12. Screenshots
13. Device/human
14. Performance
15. Saves
16. Security
17. Flag/rollback
18. Done

Rows marked "default" inherit A.1.

### Stage 0

**BENCH-01 — Benchmark and screenshot harness** · P0

| Field | Content |
| --- | --- |
| Outcome | None (enables every graphics claim) |
| Problem | V3 quoted two conflicting counts from different scenes; no repeatable procedure |
| Behaviour | `node web/scripts/bench.mjs --quality low|medium|high --viewport 390x844|844x390|1280x720|1920x1080` runs the ten scenes in graphics spec §8. It records `__veyr.perf()` and `heavy(20)` and screenshots with the HUD hidden, writing to `Docs/perf/bench/<date>-<commit>/` |
| Approach | Generalise the existing `web/scripts/tour.mjs` (same hooks `setHour`, `loadZone`, `teleport`, `face`, `perf`, `heavy`). Resolve Playwright from a local dev dependency (not the hard-coded `/home/ubuntu/...` path); block `fonts.googleapis.com` until P0-05; add `?bench=1` so devices can run the same scenes with `perfLog` |
| Files | `web/scripts/tour.mjs`, *new* `web/scripts/bench.mjs`, `web/package.json` (dev dep `playwright`), `web/src/game/Game.ts` (`__veyr` hooks, `?bench`) |
| Assets | None |
| Dependencies | — |
| Acceptance | Two consecutive runs on the same commit give identical counts per scene |
| Tests | Self-check in CI (counts stable) |
| Screenshots | The run's own output |
| Device | `?bench=1` opened once on a phone and the JSON downloaded |
| Performance | n/a |
| Saves / security | default |
| Flag | n/a (test tooling) |
| Done | `Docs/perf/BENCH_BASELINE_<date>.md` filed with Low/Medium/High × four viewports; this session's Low baseline (2026-11-29) is reproduced within ±2% |

**BENCH-02 — Attribute the budget gap** · P0

| Field | Content |
| --- | --- |
| Outcome | None |
| Problem | Hearthfen square at Low is 254 calls / 779k triangles against a 120 / 250k budget; the cause is unattributed |
| Behaviour | A report listing the top 20 meshes by triangles and the draw calls by category (terrain, grass, buildings, props, actors, effects) per benchmark scene |
| Approach | Extend `__veyr.heavy` to tag meshes by builder (`userData.cat`) |
| Files | `Game.ts` (`heavy` hook), `world/overworld.ts`, `engine/kit.ts` (tagging) |
| Dependencies | BENCH-01 |
| Acceptance | ≥ 90% of calls and triangles attributed to a category |
| Done | `Docs/perf/BUDGET_ATTRIBUTION_<date>.md`; P0-12, G-13 and G-11 cards updated with expected savings |

**P0-04 — Asset register and third-party notices** · P0

| Field | Content |
| --- | --- |
| Outcome | None (legal hygiene) |
| Problem | 14 GLBs (KayKit and Quaternius, CC0), 12 painted WebPs, fonts and libraries have no register |
| Behaviour | `THIRD_PARTY_NOTICES.md` and `Docs/art/ASSET_REGISTER.csv` (path, source URL, licence, author, version or date, modifications, AI-assisted y/n with tool). CI script fails on an unregistered file in `web/public` |
| Approach | Script `web/scripts/check-assets.mjs` walks `web/public` and compares with the CSV |
| Files | *new* `THIRD_PARTY_NOTICES.md`, *new* `Docs/art/ASSET_REGISTER.csv`, *new* `web/scripts/check-assets.mjs`, `.github/workflows/ci.yml` |
| Acceptance | Every file under `web/public` registered; the CI check fails when a file is added unregistered. Where the provenance of the painted key art cannot be established from the repository, mark it "provenance: ask owner" rather than guessing |
| Done | Default |

**P0-05 — Self-host fonts** · P0. Cinzel and Alegreya Sans (SIL OFL) move into `web/public/fonts`. Edit `web/index.html` and `web/src/styles.css`; cache them in `web/public/sw.js`. **Acceptance:** zero requests to Google Fonts; text renders offline after the first load (harness with network blocked). Otherwise default.

**P0-07 — CI on agent branches** · P0. Add `devin/**` and `feature/**` to the push triggers in `.github/workflows/ci.yml`. **Acceptance:** a push to a feature branch runs CI.

**P0-06 — Smoke test in CI** · P0

| Field | Content |
| --- | --- |
| Outcome | Fewer regressions reach players |
| Behaviour | Title → new solo character → world → one swing that damages a wolf (via `teleport` near a wolf spawn) → save → reload → position and inventory restored |
| Files | *new* `web/scripts/smoke.mjs`, `.github/workflows/ci.yml` |
| Dependencies | P0-07; BENCH-01 (shared Playwright setup) |
| Acceptance | < 10 min on CI; a deliberately broken save makes it fail |
| Done | Default |

**P0-08 — Performance HUD and perfLog** · P0. A toggle in Settings > Developer shows fps, frame p50/p95/p99, calls, triangles, textures, programs and heap. `__veyr.perfLog(60)` downloads JSON. Files: `Game.ts` (perf block near the frame loop), `App.tsx` (Settings). **Acceptance:** values match `renderer.info`; a phone can download the log.

**E2E-02 — Save fixtures from today's build** · P0

| Field | Content |
| --- | --- |
| Outcome | Existing players never lose progress |
| Problem | Gameplay changes risk stranding in-progress quests and items |
| Behaviour | Solo PGlite world exports (existing "save to file") and realm SQL dumps (local realm) at: new character; each main-quest step of `q_bell`…`q_wasteland`; after each boss; with every unique owned; with Codex fields (`tal`, `fd`, `b`, `bn`, marks) populated |
| Approach | Drive the game with the harness plus test hooks; commit as `web/server/fixtures/e2e/*.json` and `*.sql` |
| Files | *new* fixtures; `web/scripts/e2e/capture.mjs` |
| Dependencies | MP-T0 driver helpers (or the smoke-test helpers) |
| Acceptance | Every fixture loads in today's build and continues the next step |
| Done | **Must be merged before any task that changes quests, items, progression, Codex or SQL** |

**P0-11 — Save-compatibility tests** · P0. Load the E2E-02 fixtures plus the existing `web/server/fixtures/v1-*` in `npm test` (PGlite) and in the solo loader. **Acceptance:** breaking a save field fails CI.

**T-00 — Seedable randomness for behaviour-preserving refactors** · P0

| Field | Content |
| --- | --- |
| Outcome | None (enables safe extraction) |
| Problem | `Game.ts` calls `Math.random` 32 times (damage spread, crits, loot visuals), so refactors cannot be compared run to run |
| Behaviour | A single `rng()` in `web/src/game/engine/rng.ts` (*new*), seeded in test mode (`?seed=N`), `Math.random` in production |
| Files | `Game.ts`, `play/mobs.ts`, `play/boss.ts`, `play/bosses/*.ts` (gameplay calls only; visual-only randomness may stay) |
| Acceptance | With `?seed=1` two identical scripted runs produce identical combat event logs |
| Saves | None |
| Done | Default |

**MP-T0, MP-T1, MP-T3** · P0. As specified in Part C (Workstream MP) and in `MULTIPLAYER_TEST_SPECIFICATION.md` §2.1. Cards are in Part C.

**E2E-01 — Campaign driver** and **E2E-03 — bot baseline on today's build** · P0. As in Part C, Workstream G0. E2E-03 must record:

- where the main-path-only bot is refused `q_wasteland` (expected near 10,237 XP, from the simulation);
- the time spent grinding to reach level 15.

**EC-00 — Campaign simulator in CI** · P0

| Field | Content |
| --- | --- |
| Outcome | Balance changes are predictable |
| Behaviour | `web/scripts/sim/campaign.mjs` reproduces the quest map §5.1 table from the data files (quests, bosses, progression, `seed.sql` spawns and loot, finds, veins) and prints it in CI |
| Files | *new* script; reads `web/src/game/data/*.ts`, `web/server/seed.sql` |
| Acceptance | Output equals the §5.1 table for `eb6ca56` |
| Done | Default; every PR touching XP, loot, quests or prices shows the before/after table |

**CP-02 — Correct ending text** · P0. File `web/src/App.tsx` (`Ending`) plus the two triggers in `Game.ts` (`mode = "end"` at ≈ lines 3534 and 4789). After `q_wasteland`, show an interim Grave King text until CP-01 lands. After `q_keep` online without Chapter II, keep the Finlay text. **Acceptance:** harness reaches both endings via test hooks; screenshots.

**CP-06 — Rename duplicate Hearthfen villagers** · P1. In `web/src/game/play/npcs.ts`, v1 Holt → Harl, v2 Elspeth → Edda, v3 Old Maree → Old Mabry. **Saves:** NPC names are not saved. **Acceptance:** a unit test asserts no duplicate NPC names across all NPC tables.

**CP-08 — Main-quest level gates become recommendations** · P0

| Field | Content |
| --- | --- |
| Outcome | No forced grinding on the main path |
| Problem | `vm_quest` raises "You need to be level % for that" and the objective line says "Reach level N … foes on the roads give experience"; simulation shows `q_wasteland` locked 263 XP short on the main path |
| Behaviour | Main quests (`main: true`) start below their `level` with a warning line in the offer ("The dead out there are older than you. Go carefully."); side quests keep the hard gate |
| Approach | Server: in `vm_quest` start, skip the level check when `def->>'main' = 'true'` and return `warn: true`. Client: `systems/quests.ts` `canStart` mirrors this; the objective text in `Game.ts` stops recommending grinding |
| Files | `web/server/schema.sql` (`vm_quest`), `web/src/game/systems/quests.ts`, `web/src/game/Game.ts` (objective ~line 1154), `web/server/rpc.test.mjs`, `web/src/game/systems/quests.test.ts` |
| Dependencies | E2E-02, P0-11 |
| Acceptance | A level-10 character can start `q_keep` and a level-12 character can start `q_wasteland`; a warning is shown; side quests unchanged |
| Tests | RPC test plus quests unit test; E2E PM-02 |
| Saves | None (no stored change) |
| Security | Server still validates every step |
| Flag | Server change is data-driven; rollback = revert |
| Done | Default; database migration applied with the next approved realm migration (no production change in this task) |

**EC-01 — Iron Pick leaves Holt's stock** · P1 · **blocked on D19 (unapproved)**. Remove `wpn_iron_pick` from `hv_holt` in `web/src/game/data/shops.ts` and regenerate the seed. **Saves:** owned picks stay. **Acceptance:** shop test; the pick is still craftable at the forge **only after `cookie`**. That needs a recipe gate (`requires_flag`) in `vm_craft` with a test.

**P0-03a — Evidence for PR #1** · P0. As in Part C. Record the result of workflow run 45140857376 (or a fresh run) on the PR head, attach all harness outputs and record the rollback deployment id. **No merge in this task.**

### Stage 1

**T-01 — Extract net glue from `Game.ts`** · P0

| Field | Content |
| --- | --- |
| Outcome | None (enables MP work without touching the game loop) |
| Problem | The multiplayer paths live inside the 5,377-line `Game.ts` closure |
| Behaviour | Identical behaviour |
| Approach | Move verbatim: `livePeers`, `netHurt`, `rpc`, `netError`, `setItems`, `lootDrops`, `charFlag`, `memberFlag`, `worldFlag`, `applyWorldFlag`, `claimKill`, `bossHit`, `finishBoss`, `netState`, `worldSnap`, `onBundle`, `onEvent`, `syncPeers`, `heartbeat`, `runnerDuties`, `applyRole`, `netFrame` (`Game.ts` ≈ lines 4021–4475) into *new* `web/src/game/systems/net/` (`events.ts`, `heartbeat.ts`, `runner.ts`, `index.ts`). They receive a typed `NetHost` interface exposing exactly the state they read or write today (`P`, `mobs`, `bosses`, `worldFlags`, `items`, `say`, …). No logic edits in the same PR |
| Files | `web/src/game/Game.ts`, *new* `web/src/game/systems/net/*` |
| Dependencies | T-00, P0-06, MP-T0 |
| Acceptance | `onEvent` handlers unit-tested in Node with a fake host (one test per event kind); harness and MP baseline (MP-T1) scenarios produce identical logs before and after with `?seed=1` |
| Tests | New unit tests; MPT baseline re-run |
| Done | Default |

**T-02 — Extract combat resolution** · P0

| Field | Content |
| --- | --- |
| Behaviour | Identical |
| Approach | Move `attack`, `marked`, `resolveSwing`, `onMobHit`, `killHeal`, `castEmber`, `launchBolt`, `updateBolts`, `hurtPlayer`, `softLock`, `lockPos`, `lockCandidates`, `toggleLock`, `updateLock` (≈ lines 2233–2675) into *new* `web/src/game/systems/combat/` (`attack.ts`, `hit.ts`, `hurt.ts`, `lock.ts`), behind a `CombatHost` interface |
| Files | `Game.ts`, *new* `systems/combat/*` |
| Dependencies | T-00, P0-06 |
| Acceptance | Combat event logs identical with `?seed=1` across the existing `qa.mjs`, `bossfight.mjs` and `lock.mjs` harnesses; new unit tests for damage, crit, opening and block maths |
| Done | Default |

**N-00 — Animation façade** · P0. *New* `web/src/game/engine/anim/` with `ActionSlot` wrapping today's `ModelActor.pose()` (`engine/models.ts`) and `Poser` (`engine/rig.ts`); no behaviour change. **Acceptance:** frame captures of the player, a skeleton and a wolf identical before and after (harness, `?seed=1`).

**N-02 — Clip markers** · P0

| Field | Content |
| --- | --- |
| Outcome | Hits, trails and sounds line up with the blade |
| Behaviour | `clips.json` beside each humanoid GLB (graphics spec §5.3); `markers.ts` accessor with today's `hitAt` values as fallback |
| Files | *new* `web/public/models/*.clips.json`, *new* `engine/anim/markers.ts`, `systems/combat/attack.ts` (after T-02) |
| Assets | Hand-authored marker files for the 18 KayKit clips used by the player and foes |
| Dependencies | T-02, N-00 |
| Acceptance | CT-02 passes: the damage frame is inside `active` for every clip; a missing file falls back with no error |
| Done | Default |

**CB-01 — Swept weapon hits** (replaces K-01) · P0

| Field | Content |
| --- | --- |
| Outcome | A swing that visibly misses never hits; a swing that visibly connects always does |
| Problem | `resolveSwing` tests every foe at one instant (`P.hitAt`) against a radius and arc |
| Behaviour | Gameplay design §13.2 item 1 |
| Approach | Weapon segment from `handslot.r` world position to tip (`ITEMS[w].range` as length), sampled at the previous and current frame during `active`. Capsule-vs-capsule test against each foe's hurt capsule (`MOBS[kind].radius`, `height`). Per-swing hit set. For procedural rigs (Cookie, rocking horse), use the existing arc test as fallback. Boss hits still go through `vm_boss_hit` (online), now called once per connecting swing |
| Files | `systems/combat/hit.ts`, `systems/combat/attack.ts`, `engine/models.ts` (bone world position helper), `play/mobs.ts` (hurt capsule data) |
| Dependencies | N-02 |
| Acceptance | CT-01: 0 false hits in 200 swings per test placement; all existing combat harnesses pass |
| Tests | Unit tests for the capsule sweep maths; harness |
| Screenshots | Frame-strip of three swings (hit, near miss, arc miss) |
| Human | Feel check by Charlie in CB-08 |
| Performance | ≤ 0.2 ms per frame with 10 foes in range (measured in Node microbenchmark plus `perfLog`) |
| Security | Online boss hits unchanged server-side; MP-07 later adds swing-rate checks |
| Flag | `veyrmarch.ff.sweep` (old test when off) |
| Done | Default + CB-08 feel gate |

**CB-02 — MVP movesets: sword, mace, spear** (part of K-02) · P0

| Field | Content |
| --- | --- |
| Outcome | Sword, mace and spear feel different within one fight |
| Behaviour | Gameplay design §6.2 rows (sword, mace, spear) and §13.2 schema; other families temporarily map (dagger → sword, axe → mace, greatsword → mace with greatsword stamina) |
| Approach | `Moveset` data in `web/src/game/data/items.ts` (*new* `MOVESETS` keyed by family); `attack.ts` reads it; clips: KayKit `1H_Melee_Attack_*` for sword, `2H_Melee_Attack_Chop` + `1H_Melee_Attack_Chop` for mace, `1H_Melee_Attack_Stab` for spear (until A-01 clips arrive) |
| Files | `data/items.ts`, `systems/combat/attack.ts`, `engine/anim/*`, `web/server/schema.sql` (`vm_boss_hit` uses `dmgMul` by attack: MP-07 later; in this task heavy/light multipliers remain 1.6/1.0 server-side and the client estimate matches) |
| Dependencies | CB-01 |
| Acceptance | CT-03 for the three families |
| Human | Three testers identify sword, mace and spear by feel (CB-08) |
| Flag | `veyrmarch.ff.movesets` |
| Saves | None |
| Done | Default |

**CB-03 — Poise and stagger** (= K-03, shares MP-32) · P0. Poise values per foe in `play/mobs.ts`, per boss in the boss modules and per weapon attack in `MOVESETS`; regeneration after 3 s. Bosses use immunity windows (MP design §4.5). **Acceptance:** CT-05; unit tests. Flag `veyrmarch.ff.poise`.

**CB-04 — Parry → riposte, guard break** · P0. The existing parry (0.22 s + Still Hand) opens a 0.8 s riposte window: the next light attack becomes the riposte (×2 sword). Guard break at 0 stamina staggers the player for 0.9 s. Files `systems/combat/hurt.ts`, `attack.ts`. **Acceptance:** CT-04.

**CB-05 — Directional hit reactions** · P1. Additive offsets for front/back/left/right on KayKit `Hit_A`, stagger and knockdown states. Real clips replace them when A-01 delivers. Files `engine/anim/ActionSlot.ts`, `play/mobs.ts`. **Acceptance:** a hit from behind plays the back reaction (frame capture).

**GX-01 — Movement tuning** · P1

| Field | Content |
| --- | --- |
| Outcome | Sharper starts and stops, a real walk, committed attacks |
| Behaviour | Gameplay design §13.1 table (walk band, acceleration 0.25/0.15 s, turn 6 rad/s during wind-up and 0 during active, equip-load roll later in CB-12) |
| Files | `web/src/game/Game.ts` `playerUpdate` (or the extracted controller), `web/src/game/content.ts` (`SPEEDS` unchanged for run and sprint) |
| Acceptance | Harness measures time to 95% speed and stop distance; unit test of the speed curve |
| Human | Feel check in CB-08 |
| Security | Run and sprint unchanged, so the server speed check is unaffected |
| Flag | `veyrmarch.ff.move2` |
| Done | Default |

**CB-06 — Target switching** · P1. Right-stick flick, swipe on the lock button, Q/E. Files `systems/combat/lock.ts`, `ui/Controls.tsx`. **Acceptance:** CL-06.

**CB-07 — Feedback by family** · P1. Hit-stop, shake, sound and haptics per family (gameplay design §6.5). Files `attack.ts`, `engine/audio.ts`, `engine/fx.ts`. **Acceptance:** CT-08 values.

**CB-08 — Combat MVP feel gate** · P0

| Field | Content |
| --- | --- |
| Outcome | Proof that the new combat is better before content is built on it |
| Behaviour | Charlie plus two testers play Act I and Cookie twice with flags on and off (A/B, order randomised) |
| Acceptance | ≥ 4/5 "more satisfying" with flags on; testers identify sword, mace and spear by feel; no new "I got hit but shouldn't have" reports; CT-09 solo regression within ±10% |
| Done | Flags default on; result in `Docs/perf/GAMEPLAY_QUALITY_<date>.md` |

### Stage 2 (critical cards)

**P0-12 — Culling for skinned actors** · P0. Precomputed per-template bounds (backlog Part C, P0-12). **Acceptance:** BENCH counts drop in scenes with off-screen actors; a 360° sweep shows no popping.

**G-13 — Instancing and static merging** · P0. Merge static village geometry per material per 32 m chunk; instance repeated props. Files `world/overworld.ts`, `world/zones/*.ts`, `engine/kit.ts`. **Acceptance:** Hearthfen square at Low ≤ 160 calls (interim) with screenshots identical within 1% pixel difference. Savings are attributed in BENCH-02.

**PERF-03 — Zone resource lifecycle** · P0

| Field | Content |
| --- | --- |
| Outcome | No slowdown or crash after long play on phones |
| Problem | Measured: texture count grows from 292 to 785 and programs from 36 to 54 across six zone visits; no zone unload code exists |
| Behaviour | Zones not adjacent to the current zone and not visited for 120 s are disposed (geometries, materials, textures); shared kit resources reference-counted |
| Files | `Game.ts` `ensureZone` (≈ line 1286), `world/zones/index.ts`, `engine/kit.ts` |
| Acceptance | PF-03: revisiting a zone restores counts within 10%; no visual difference on return |
| Device | 30 min zone-hopping on a phone without a crash |
| Done | Default |

**G-01 — Image-based lighting** · P1. Graphics spec §4.2. Files `engine/sky.ts`, `Game.ts` lighting. **Acceptance:** PMREM regeneration amortised (no frame spike > 5 ms on desktop), screenshots at four hours. Flag `veyrmarch.ff.ibl`.

**G-02 — Material unification** · P1. One factory in `engine/materials.ts` producing `MeshStandardMaterial` with the painted noise chunk (from `engine/kit.ts`). Zones migrate one per PR (G-02a over, G-02b castle, …). **Acceptance:** world programs ≤ 12; BENCH screenshots approved per zone. Flag per zone.

**N-01 — Locomotion blending** · P1. Graphics spec §5.4 `Locomotion` using KayKit `Idle`, `Walking_A`, `Running_A`, plus sprint as `Running_A` at 1.25× until clips arrive. **Acceptance:** foot sliding < 5 cm (frame capture), CT-07 unaffected.

### Stage 3 (critical cards)

**BS-00 — Record current boss tables** · P0. Read the current attack names, tells, active and recovery times, damage and phases from `play/boss.ts`, `play/bosses/boe.ts` and `play/bosses/finlay.ts` into *new* `web/src/game/data/bossTables.ts`, with tests that the modules read their numbers from it (behaviour identical). **Acceptance:** boss harnesses identical with `?seed=1`.

**BS-01 — Rebuild the Grave King** · P0

| Field | Content |
| --- | --- |
| Outcome | The final boss is a different fight: court, braziers, a slow commanding duel, a mass call broken by names |
| Problem | `play/bosses/graveking.ts` (23 lines) constructs a `Finlay` with new colours |
| Behaviour | Gameplay design §13.4 Grave King table and §7.4 sheet |
| Approach | *New* `GraveKing` class implementing `Boss` (`play/bossapi.ts`) with its own state machine (`throne`, `rollcall`, `descend`, `duel`, `masscall`, `ward`, `lastroll`, `dying`). Courtiers are `Mob` instances of kind `skeleton` with a `courtier` flag. Niches, braziers and dais are interactables built in `world/zones/citadel.ts`. Naming integration reads laid names from the Codex (solo) or server state (MP-10d). Placeholder art: KayKit `skeleton_warrior.glb` with the crown (today) until A-08 |
| Files | `play/bosses/graveking.ts` (rewrite), `world/zones/citadel.ts`, `data/bossTables.ts`, `data/bosses.ts` (unchanged id, HP, rewards), `Game.ts` hooks for the ward interact |
| Assets | Arena kit pieces (graphics spec §7 #8; placeholder primitives allowed) |
| Dependencies | BS-00, CB-01, CB-03, MP-30 (for co-op), EN-01 (courtier behaviour) |
| Acceptance | BT-GRAVEKING-01..06; human: "different from Finlay" ≥ 4/5 for every tester |
| Automated | Boss harness solo and n = 2, 4; unit tests of phase triggers and courtier caps |
| Screenshots | Each phase at 844×390 and 1280×720 |
| Performance | Arena ≤ Medium budget with 4 courtiers |
| Saves | Worlds where `grave_king` is set stay finished; rewards unchanged |
| Security | Online: hits priced by `vm_boss_hit` (id `grave_king`, unchanged) |
| Flag | `veyrmarch.ff.gk2` (old Finlay-based fight when off) |
| Done | Default + human test filed |

---

# Part B — Other tasks (compact)

Fields not shown inherit A.1. Files are verified paths at `eb6ca56`.

## B.1 Combat expansion (Stage 3)

| ID | Pri | Outcome | Behaviour / approach | Files | Deps | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| CB-09 | P1 | Daggers play close and sneaky | Dagger moveset, quickstep, backstab ×2.0 | `data/items.ts`, `systems/combat/*` | CB-02 | CT-03 dagger |
| CB-10 | P1 | Axes break groups and shields | Axe moveset, cleave ignores 40% frontal guard | same | CB-02 | CT-03 axe |
| CB-11 | P1 | Greatswords trade through hits | Greatsword moveset, hyper-armour, shieldless block | same | CB-02, CB-03 | CT-03 greatsword |
| CB-12 | P1 | Armour weight matters | Equip load bands; roll timing by load | `play/gear.ts`, combat | CB-02 | Unit + harness |
| CB-13 | P1 | Charged and running attacks | Per family | combat | CB-09..11 | CT-03 |
| CB-14 | P1 | Crits break poise; backstabs | Crit as poise hit; back attacks | combat | CB-03 | Unit |
| CB-15 | P2 | Finishers | Staggered humanoid < 30% HP | combat, `play/mobs.ts` | CB-03, CB-05 | CT-06 |
| CB-16 | P1 | Weapon swap | Two quick slots; `alt_uid` saved (additive) | combat, `App.tsx`, `schema.sql` | CB-02 | CT-07 |
| K-11 | P2 | Mastery shows | Earlier tell cue at bestiary "Mastered" | `data/renown.ts`, `play/mobs.ts` | — | Unit |
| K-12 | P2 | Fights adapt | Within-fight adaptation (gameplay design §13.3) | `play/mobs.ts` | EN-01 | Human |

## B.2 Enemies and bosses (Stage 3)

| ID | Pri | Outcome | Behaviour / approach | Files | Deps | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| EN-01 | P1 | Fights vary by foe | Roles and new behaviours (gameplay design §6A, §13.3) as data | `play/mobs.ts` | CB-03 | Each region ≥ 3 roles; each behaviour has a tell; unit tests per rule |
| EN-02 | P1 | Foes see, hear, search, patrol, ambush; night variants | §13.3 rules | `play/mobs.ts`, `world/collide.ts` (line of sight) | EN-01 | Harness per rule |
| EN-03 | P2 | Mix-ups | ≥ 3 patterns per family | `play/mobs.ts` | EN-01 | Logs |
| I-01 | P1 | Foes path round obstacles indoors | recast-navigation in interiors and towns | *new* `engine/nav.ts` | — | Kennels, Keep harness |
| BS-02 | P1 | Cookie upgrades | §13.4 Cookie | `play/boss.ts`, `world/dungeon.ts` | BS-00, CB-03 | BT-COOKIE-01..06 |
| BS-03 | P1 | Boe upgrades | §13.4 Boe; ending per D18/P3 (if undecided: current outcome) | `play/bosses/boe.ts`, `world/zones/kennel.ts` | BS-00 | BT-BOE-01..06 |
| BS-04 | P1 | Finlay upgrades | §13.4 Finlay; floor loss; ending per D15/P1 (if undecided: current kneel) | `play/bosses/finlay.ts`, `world/zones/keep.ts` | BS-00 | BT-FINLAY-01..06 |
| BS-05 | P1 | Boss moments land | Intros, defeat sequences, reward cards, world changes | bosses, `App.tsx`, *new* `engine/shots.ts` (C-01) | C-01 | Screenshots of each beat |

## B.3 Graphics (Stage 2)

V3 tasks G-03, G-04, G-05, G-10, G-11, G-12, G-14, G-15, G-16, A-01..A-08, A-10, A-11, A-20..A-22, N-03..N-07 stand as in Part C. They are clarified by `ASSET_AND_GRAPHICS_PIPELINE.md` V4 §§2–8; each graphics task's acceptance adds VR-01 and PF-01. Additions:

| ID | Pri | Outcome | Behaviour / approach | Files | Deps | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| A-23 | P2 | Lived-in interiors and props | Props and interior kit (graphics spec §3.2) | zones | A-11 | VR-01 |
| F-09 | P1 | Impacts read on Low | Low-tier variants for every effect (graphics spec §6) | `engine/fx.ts`, `engine/particles.ts` | F-01 | Low screenshots |

## B.4 Audio (Stage 5)

| ID | Pri | Outcome | Behaviour / approach | Files | Deps | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| AU-01 | P1 | Footsteps by surface | Recorded foley for grass, dirt, stone, wood, water and ash; uses the existing `surfaceAt` | `engine/audio.ts` | P0-04 | Every zone surface has a sound |
| AU-02 | P1 | Impacts by material | Flesh, bone, wood, metal, shield, toy | `engine/audio.ts`, combat | CB-01 | — |
| AU-03 | P1 | Every tell has a sound | Per foe and boss attack | `engine/audio.ts`, `play/*` | BS-00, EN-01 | AX-02 checklist |
| AU-04 | P2 | Armour movement | Leather, mail, plate by worn set | `engine/audio.ts`, `play/gear.ts` | — | — |
| AU-05 | P2 | Region ambience | Base, wildlife and weather layers | `engine/audio.ts`, `engine/music.ts` | — | — |
| AU-06 | P1 | Victory and reward stings | Stings | `engine/music.ts` | — | — |

## B.5 UI additions (Stage 5)

V3 U-01..U-19 stand. Additions:

| ID | Pri | Outcome | Acceptance |
| --- | --- | --- | --- |
| U-20 | P0 | HUD overlaps fixed (vitals panel, hint banner over the objective, interact prompt over the action cluster) | CL-03 bounding-box test at 390×844 and 844×390 |
| U-21 | P1 | Objective line says why | Text for every main step |
| U-22 | P1 | Quick-slot bar (main, alt, Ember, heal) | CL-03 |
| U-23 | P1 | Bag uses its space: item card with art, stat deltas, family move preview | VR-02 |

## B.6 Campaign, world, economy, co-op, endgame, tests (Stages 4–6)

As in Part C (Workstream G and MP), with these V4 changes:

| ID | Pri | Outcome | Behaviour / approach | Files | Deps | Acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| EC-07 | P1 | The last act paces like the others | Wasteland `MOB_XP` −20% and `q_wasteland` reward 3,200 XP (quest map §5.1) | `data/progression.ts`, `data/quests.ts`, `web/server/seed.sql` via `gen-seed.mjs` | EC-00, CP-08, E2E-02 | Values exactly as quest map §5.1. The EC-00 before/after table is attached to the PR; the resulting act-end levels have **not** been simulated yet and must be reported, not assumed. XP already earned is never reduced (fixture test) |

- **CP-03** acceptance adds the quest data contract (quest map §10).
- **EC-03** reforging: crown costs 200/400/800/1,600 per tier.
- **MP-30** default party config is Config A; **MP-51** tests A and B (MP design §4.2).
- **E2E-05/06** include tests CT, BT, RT, PM, CL, VR, PF, AX (E2E spec §6–§12).


---

# Part D — Game-complete gate (V4)

This replaces the V3 gate in Part C. The game is complete only when **every** item holds and each is backed by a filed report. A proposal, a design or a single run on one device does not count.

1. **Stages 0–5 exit criteria met.**
   - Each stage's tasks are merged.
   - Each stage's flags are default-on, or removed with the owner's agreement.
2. **Multiplayer release gate met** (Part C, MP release gate), including the MP-T5 soak report accepted by the owner.
3. **Campaign.**
   - The E2E Test A bot completes title → Grave King → epilogue with no main-path level lock.
   - Every main-quest step has an objective line that says why.
4. **Combat.**
   - The CB-08 feel gate passed.
   - CT-01..CT-09 pass in CI.
   - Every boss passes its BT set, solo and at n = 2 and 4.
5. **Graphics.**
   - Every benchmark scene (graphics spec §8) meets its tier budget at all four viewports.
   - VR-01..VR-03 approved by the owner.
6. **Real devices.**
   - Every reference device in plan §8.3 has completed PF-01..PF-06, so P0-09 must have run.
   - Frame time p95 is ≤ 33.3 ms on the Low reference phone and ≤ 16.7 ms on the desktop reference.
   - The 30-minute thermal run gives no forced crash.
   - Real-device evidence is required; headless runs do not count.
7. **Saves.** E2E Test B passes for every fixture captured in E2E-02 and for the V1 fixtures.
8. **Humans.**
   - E2E Tests C–F pass, both bot and human.
   - A full human run by at least three people is filed (E2E spec §5).
   - The latest gameplay quality report shows every area inside its band, or the owner has accepted each deviation in writing.
9. **Accessibility and interface.**
   - AX-01..AX-05 pass.
   - CL-01..CL-06 pass at 390×844 and 844×390.
10. **Legal.** The P0-04 register is complete, with no "provenance: ask owner" entries left.
11. **No open P0 or P1** in `KNOWN_ISSUES.md`.

# Part E — ID history

| Old ID | Now | Note |
| --- | --- | --- |
| K-01 | CB-01 | Swept hits; same scope |
| K-02 | CB-02 (sword, mace, spear) + CB-09 (dagger), CB-10 (axe), CB-11 (greatsword), CB-13 (charged/running) | MVP first, then expansion |
| K-03 | CB-03 | Shares MP-32 |
| K-04 | AU-03 + EN-01 | Telegraph audit: every tell has a sound (AU-03) and a ≥ 300 ms wind-up (EN-01 acceptance) |
| K-05 | CB-04 | Guard break and parry stagger, now with riposte |
| K-06 | CB-06 | Target switching |
| K-07 | CB-15 | Finishers |
| K-08 | EN-03 | Mix-ups (already noted in G2) |
| K-09 | CB-12 | Equip load |
| K-10 | CB-14 + CB-15 | Crits/back attacks; finishers split out as P2 |
| K-11, K-12 | unchanged | Part B.1 |
| GX-02 | CB-07 | Merged |
| BS-01 | BS-01 | Preceded by the new BS-00 (current tables to data) |
| P0-12 | P0-12 | Raised to P0 and moved to Stage 2 behind BENCH-02 |
| P0-14 | P0-04 | Folded in |
| M-01..M-09 | MP-* | Mapping in Part C, MP release gate |
| Phases 0–6, Workstreams MP and G | Stages 0–6 (Part A.2) | Phases and workstreams remain in Part C for history; the stage map decides order |

**New IDs in V4:** BENCH-01, BENCH-02, T-00, EC-00, EC-07, N-00, CB-01..CB-16, BS-00, PERF-03, A-23, F-09, AU-01..AU-06, U-20..U-23. Each has been checked against Part C: none was used before.

---

# Part C — V1–V3 detailed tables (history; still valid unless superseded)

Supersession rules:

- Where a Part A card or a Part B row covers the same work, **A or B wins**.
- Part C's order of work (Phases, Workstreams) is replaced by the stage map in A.2.
- Part C's "Global definition of done" is replaced by A.1.
- Part C's game-complete gate is replaced by Part D.

## Phase 0 — Foundations

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P0-01 | P0 | Rewrite the top of `README.md`, close TD-010, PROJECT_AUDIT superseded note, KNOWN_ISSUES P2-2 closed, numbers in OVERHAUL_NOTES corrected — **after** D2 is decided | D2 | Root docs | 0.5 (L) | A new reader learns in the first screen that the web build is the production game and where the plan lives | Doc review by Charlie |
| P0-02 | P0 | Record decisions D1–D19 (plan §11 register) in `Docs/programme/DECISIONS.md` with date and owner | Charlie | Docs | 0.5 (L) | Every decision has an outcome or is marked open | — |
| P0-03a | P0 | **Evidence before merging PR #1.** Pushes to `devin/**` do not trigger CI (push triggers are `main`, `claude/**`, `slice/**`); CI does run on pull-request events: PR #1's checks page lists a `ci on: pull_request` workflow run (id 45140857376, jobs "sim, server, client core, Unity compile checks" and "browser reference client") and a Vercel check, but their pass/fail status could not be read in this session and none is recorded in the repository. Note that the sim job needs .NET and has never been confirmed green. On the PR head: get a green CI run (.NET + web build + `npm test`); run every harness in `web/scripts` plus the new smoke test (P0-06) and attach the output; record the current production deployment id as the rollback point; list the 98 commits by area in the PR description | P0-06, P0-07 | CI, PR #1 | 1 (M) | PR shows a green check on its head commit; harness log and rollback id in the PR | CI |
| P0-03b | P0 | **Merge PR #1 to `main`** (fast-forward, so `main` becomes byte-identical to production `eb6ca56`), then **owner** switches Vercel's production branch to `main`. Verify the first production build from `main` serves identical asset hashes for the CSS and the same app behaviour; if anything differs, promote the recorded rollback deployment | P0-03a, D3 | Git, Vercel (owner) | 0.5 (L) | Production deployment's `githubCommitRef` = `main`, same commit; live CSS hash unchanged; smoke test against the live URL passes | Deployment check + live smoke |
| P0-03c | P0 | Branch protection on `main`: required CI checks, PR required, no force push. Feature branches deploy as Vercel previews only | P0-03b | GitHub settings (owner) | 0.25 (L) | A direct push to `main` is refused | Manual |
| P0-04 | P0 | Create `THIRD_PARTY_NOTICES.md` and `Docs/art/ASSET_REGISTER.csv` covering all 14 GLB files (KayKit, Quaternius), the fonts, three.js addons, PGlite, Supabase JS, and any generated art (provenance tool and date) | — | `web/public/models`, `web/public/art`, `package.json` | 1 (L) | Every file under `web/public` has a row with source URL, licence, version/commit, date fetched, modifications | Script `web/scripts/check-assets.mjs` fails CI if a public file lacks a row |
| P0-05 | P0 | Self-host Cinzel and Alegreya Sans (SIL OFL) under `web/public/fonts`, cache in the service worker | P0-04 | `index.html`, `sw.js`, `styles.css` | 0.5 (L) | No request to `fonts.googleapis.com`; fonts render offline | Harness with network blocked after first load |
| P0-06 | P0 | Smoke test in CI: title → new solo character → world → one swing that damages a wolf → save → reload → position and inventory restored. Uses Playwright with SwiftShader | — | `web/scripts/smoke.mjs`, `.github/workflows/ci.yml` | 2 (M) | Runs on every PR and on pushes to `main`, `devin/**`; < 10 min | CI green, deliberate break makes it red |
| P0-07 | P0 | Add `devin/**` and `feature/**` to CI push triggers | — | `ci.yml` | 0.1 (L) | CI runs on agent branches | — |
| P0-08 | P0 | Performance HUD (toggle in Settings > Developer): fps, frame-time p50/p95, draw calls, triangles, textures, geometries, JS heap where available, quality tier, thermal downgrade events; plus `__veyr.perfLog()` that records 60 s to JSON | — | `Game.ts` (perf block), `ui/` | 2 (L) | Numbers match `renderer.info`; JSON downloadable on a phone | Harness reads the JSON |
| P0-09 | P0 | Baseline measurement on real devices: 13 harness views + 5-minute Hearthfen walk + Boe fight, on each reference device, all tiers. Store in `Docs/perf/BASELINE_2026-12.md` | D6, P0-08 | — | 2 + device time (M) | Table filled with measured values, device model, browser version, temperature note | Device |
| P0-10 | P0 | Error reporting (D7): capture uncaught errors and WebGL context loss with build hash, tier, zone; no personal data; opt-out | D7 | `main.tsx`, Settings | 1 (L) | Test error appears in dashboard from a preview deploy | Manual |
| P0-11 | P0 | Save-compatibility fixture tests: commit a v-current local codex, solo PGlite dump and realm SQL fixture; tests load them on every PR | — | `web/server/fixtures`, tests | 1.5 (M) | Breaking a save field fails CI | `npm test` |
| P0-12 | P1 | Re-enable culling for skinned glTF actors. A skinned mesh's geometry bounds come from the bind pose, which is why culling was switched off. Fix: at template load, sample every clip the template uses at 12 points, compute the union of bone-transformed bounds once (verify `SkinnedMesh.computeBoundingSphere` behaviour in three r186; otherwise transform bone positions plus the largest skin radius), store it on the template, and use that fixed sphere for each instance. No per-frame recomputation | P0-08 | `engine/models.ts` | 1 (M) | Draw calls drop when actors are off-screen; zero visible popping in a scripted 360° camera sweep around every animated model during its widest clip | Harness counts before/after; popping sweep screenshots |
| P0-13 | P1 | Split the 1.2 MB `Game` chunk: lazy-load bosses, music themes and zone builders already split; move the procedural texture and music generators behind dynamic import | — | Vite config, imports | 1 (M) | `Game-*.js` < 900 kB minified; no load-time regression | Build output check in CI |
| P0-14 | P1 | Asset licence check in CI (P0-04 script) | P0-04 | CI | 0.25 (L) | — | — |

## Workstream MP — Multiplayer foundation (starts in Phase 0, runs in parallel)

Design: `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` (cited as "design §n"). Tests: `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` (MPT-*, SEC-*). This replaces the old Phase 5 tasks M-01..M-09, which are mapped at the end of this section.

**Already built, kept and extended, not rebuilt:** server-priced shared boss pool (`vm_boss_hit`), one-time boss grants and the soulbound unique index, party-size boss health (`vm_boss_reset`), zone runners and takeover (`room.ts`), remote action replay (`NetPlayer.a/at/du/ac`), interpolation buffer (`remote.ts`), door-checked zone changes, server quests, the local realm (`dev-server.mjs`), the migration test (B14).

### MP stage 1 — Verify and measure what exists

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-T0 | P0 | Multi-client harness: render-light test mode, `__veyr.net()` / `encounter()` / test-only `forge()`, driver library, report JSON (test spec §2.1) | P0-06 | `web/scripts/mp/*`, `Game.ts` test hooks | 4 (M) | Four contexts run in one CI job in < 15 min | Self-test scenario |
| MP-T1 | P0 | Baseline run of MPT-01…MPT-22 against **today's** code on the local realm; mark each pass or fail and file failures as issues. Record solo boss baselines (time to kill, damage, deaths) for MPT-26 | MP-T0 | — | 2 (M) | `Docs/perf/MP_BASELINE_<date>.md` with the failing list | L3 |
| MP-T2 | P0 | Supabase **test project**: create (owner, decision D9), seed, reset script with production guard, CI secrets | Owner | `web/scripts/mp/reset-test-project.mjs` | 1 + owner (L) | Reset refuses the production ref; L4 run possible | L4 smoke |
| MP-T3 | P0 | Add the 3-fighter case and the per-n damage multiplier to `rpc.test.mjs` boss tests | — | `server/rpc.test.mjs` | 0.5 (L) | Tests for n = 1, 2, 3, 4 | L1 |
| MP-T4 | P0 | CI wiring: L1 and L2 on every PR; L3 on PRs that touch multiplayer paths; nightly L3 + L4 against the test project | MP-T0, MP-T2 | `.github/workflows/*` | 1 (L) | Nightly report artefact | CI |
| MP-T5 | P0 | 60-minute four-player soak with two real phones (test spec §5) | MP release items 1–6 | — | 1 + people (M) | `Docs/perf/MP_SOAK_<date>.md` accepted by the owner | L5 |
| MP-T6 | P1 | Bot balance runs, 10 per boss per party size (test spec §6) | MP-30..34, MP-50 | `web/scripts/mp` | 1.5 (M) | Report shows the configured multipliers applied | L3 |

### MP stage 2 — Authority and security (private-world release)

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-01 | P0 | Receiver-side rules: `hurt`, `hz`, `kill`, `breset`, `bmax`, snapshots only from the current runner; `revive` and `flag` ignored from peers; `parry` and `hit` checked for reach and recent swing; runner recomputes hit damage from the sender's broadcast weapon (design §2.3 A3) | MP-T0 | `Game.ts` `onEvent` (or the extracted net system, T-01) | 2 (M) | SEC-02, SEC-05, SEC-13 pass | L2, L3 |
| MP-02 | P0 | Sequence numbers and event ids on bundles and events; stale and duplicate drop | MP-T0 | `room.ts`, `remote.ts` | 1.5 (L) | SEC-11 passes; MPT-04 jitter-free under reordering | L2 |
| MP-03 | P0 | Runner lease on the server (`vm_claim_runner`, lease renewal in heartbeat, snapshot accepted only from the lease holder) | MP-02 | `schema.sql`, `room.ts` | 3 (M) | SEC-06, MPT-14 pass; never two runners beyond one lease period | L1, L2, L3 |
| MP-04 | P0 | Private channels: Supabase Auth (anonymous sign-in or minted JWT) linked to device keys; RLS on `realtime.messages`; `private: true`; existing keys keep working | D8 | `supabase.ts`, `schema.sql`, Supabase settings (owner) | 4 (H) | SEC-01 passes on L4; an existing device key plays its characters unchanged | L4 |
| MP-05 | P0 | Session-bound sender ids (`vm_enter` issues the session; presence `cid` = session) | MP-03 | `room.ts`, `schema.sql` | 1 (L) | Bundles from unknown sessions dropped | L2 |
| MP-06 | P0 | **V4 revised (D13):** `vm_heartbeat` stops trusting client HP: **bounded persistence** (MP design §2.3 B: the server accepts any decrease, and rises only up to `hp_last + regen × Δt + heals consumed via vm_use`, never above `max_hp`; it clamps and logs the rest). This is not health authority (MP design §2.0) instead of the V2 full reset | D13 | `schema.sql`, `Game.ts` | 1 (L) | SEC-10 passes; a client reporting a heal above the bound is clamped; old clients still work | RPC test + SEC-10 |
| MP-07 | P1 | `vm_boss_hit` hardening: heavy limited by weapon recovery; `behind` from server bearing; `dizzy` only inside runner-reported windows | MP-03 | `schema.sql`, boss code | 2 (M) | SEC-09 passes; legitimate play unchanged in the boss harness | L1, L3 |
| MP-08 | P0 | Threat model sign-off: update KNOWN_ISSUES MP-2 and MP-7 with what Stage A and Stage B close and what remains for Stage C | MP-01..07 | Docs | 0.5 (L) | Owner reads and accepts | — |

### MP stage 3 — Rewards, revive, progression

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-11 | P0 | `vm_mob_engage` + `vm_engagements` with spawn generations | MP-03 | `schema.sql`, mobs | 2 (M) | Engagement rows written once per foe per character per spawn | L1 |
| MP-12 | P0 | `vm_mob_killed` (lease, minimum time to kill) + `vm_mob_reward` (personal XP split, personal roll, kill credit); `vm_loot` kept as a deprecated wrapper for old clients during the rollout and then removed | MP-11, D11 | `schema.sql`, `Game.ts` `claimKill` | 3 (M) | MPT-09, MPT-21, SEC-07, SEC-08 pass | L1, L3 |
| MP-13 | P0 | Boss eligibility rules (≥ 3% damage, or a revive, or 60% arena time); grants still idempotent; cross-world unique test | MP-12 | `schema.sql` | 1 (L) | SEC-14; standing still no longer pays | L1 |
| MP-14 | P0 | Downed state and server-validated revive (`vm_down`, `vm_revive_start/finish/cancel`), bleed-out, cooldowns, invulnerability, Shaken; UI ring, prompt, progress bar | D12, MP-05 | `schema.sql`, `Game.ts`, `App.tsx` | 4 (M) | MPT-17, 18, 19, SEC-04 pass; solo death unchanged (MPT-26) | L1, L3 |
| MP-15 | P1 | Party quest credit: kill and boss steps credit each eligible participant | MP-12 | `schema.sql` `vm_quest_met` | 1.5 (M) | Two partners both progress `q_keep` kills | L1, L3 |
| MP-40 | P1 | Server codex: `vm_characters.codex`, server-observed counters, rate-limited client counters, one-time `vm_codex_import` with bounds | D1 | `schema.sql`, `codex.ts`, `Game.ts` | 4 (M) | MPT-25 passes; old local codexes imported once; counters never decrease | L1, L3 |
| MP-41 | P1 | Hidden finds online via `vm_member_flag` (per character per world) | MP-40 | `schema.sql`, `Game.ts` | 2 (L) | Finds visible and paid online | L3 |
| MP-42 | P1 | Mining walls online as world state; hoard pays each participant once | MP-11 | same | 2 (M) | — | L1, L3 |
| MP-43 | P2 | Bounties online, party kills count | MP-12, MP-40 | same | 2 (M) | — | L3 |
| MP-44 | P2 | Boss rematches online in the server boss JSON | MP-13 | same | 2 (M) | — | L3 |

### MP stage 4 — Chapter II online

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-10a | P0 | Read-only inventory of the live database (owner runs or grants read access); commit the report without personal data | Owner | `Docs/ops/LIVE_DB_INVENTORY_<date>.md` | 0.5 + owner (L) | Schema version and content counts known | — |
| MP-10b | P0 | Live-schema fixture + migration test (design §3 step 3); `gen-seed` drift check in CI | MP-10a | `server/fixtures`, `rpc.test.mjs`, CI | 2 (M) | MPT-24 on PGlite | L1 |
| MP-10c | P0 | Content capability: `content_version` in `vm_config`, returned by enter and heartbeat; client opens chapter roads and quest offers by capability; delete `CHAPTER2_ONLINE` | MP-10b | `zones.ts`, `Game.ts`, `schema.sql` | 1 (L) | Old client + new DB works; new client + old DB keeps roads shut | L1, L3 |
| MP-10d | P0 | Naming the dead online (`vm_take_name`, `vm_name_dead`) **or** an owner decision to ship Chapter II online without it (D14) | D14, MP-03 | `schema.sql`, `Game.ts` | 3 (M) | Graves work online, or release notes say they do not | L1, L3 |
| MP-10e | P0 | Scrubbed copy of live data on the test project; apply migration; run MPT-22, MPT-23, MPT-24 with four clients | MP-T2, MP-10b..d | — | 1.5 (M) | Report filed | L4 |
| MP-10f | P0 | **Production rollout** (owner approves the window): backup, migrate, inventory diff, set `content_version`, two-phone check; rollback = set version back | MP-10e, owner | Production DB | 0.5 + owner (L) | Two friends reach the Wasteland online | L6 |

### MP stage 5 — Co-op challenge

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-30 | P0 | Encounter system on top of `vm_boss_reset`: `vm_encounter_join`, `n_locked`, 20 s grace with proportional health, disconnect down-scale rule, `party` config (hp, dmg, poise, adds, revives), `scale` kept for old rows | D11, MP-03 | `schema.sql`, `seed.sql`, `Game.ts` | 3 (M) | MPT-07, MPT-16 pass; MPT-26 bit-identical solo | L1, L3 |
| MP-31 | P0 | Boss damage multiplier and threat table with target switching; one multi-target and one arena-wide attack per phase at n ≥ 2, for all four bosses | MP-30 | `play/boss.ts`, `play/bosses/*` | 5 (M) | Bot runs show the patterns at n ≥ 2 and none at n = 1 | L3 |
| MP-32 | P0 | Poise and stagger immunity for bosses (one stagger per 8 s); `vm_parry` for bosses | MP-30, MP-03 | bosses, `schema.sql` | 2 (M) | SEC-03 passes; four players cannot chain-stagger | L1, L3 |
| MP-33 | P1 | Party-gated boss mechanics (design §4.4): Cookie and Boe first, then Finlay and the Grave King | MP-31 | bosses | 4 per boss (H) | Each mechanic has a tell and sound; absent solo | L3 + L6 |
| MP-34 | P1 | Adds by party size and revive pool on the boss bar | MP-30, MP-14 | bosses, `App.tsx` | 2 (M) | — | L3 |
| MP-35 | P2 | Normal pack scaling and support foes; roles from block threat, Still Hand, Ghoststep, Maker's Hands | MP-30, I-04, D1 | mobs, data | 4 (M) | — | L3 |
| MP-36 | P2 | Two-lever co-op doors (rule type in `vm_world_flag_rules`) | MP-30 | `schema.sql`, zones | 2 (L) | — | L1, L3 |
| MP-37 | P2 | The Long Night scaled by party (with E-06) | MP-30, E-06 | events | 4 (M) | — | L3 |
| MP-38 | P3 | Co-op optional boss: the Twin Wardens | MP-33 | new boss | 8 (H) | — | L3 + L6 |
| MP-39 | P1 | Party frame with Marks and revive pool; down and revive indicators | MP-14, U-06 | `App.tsx` | 2 (L) | Readable at 844x390 | Screenshot |
| MP-45 | P1 | Co-op token ("Shared Oath") and its vendor; daily cap per boss per character | MP-13 | `schema.sql`, shops | 2 (L) | Cannot exceed the cap through reconnects | L1 |
| MP-50 | P0 | Encounter log (`vm_encounters`, phase reports) and `balance-report.mjs` | MP-30, MP-14 | `schema.sql`, scripts | 2 (M) | Report produced from an L3 run | L1, L3 |
| MP-51 | P0 | Human balance sessions: at least three sessions per party size per boss reached; adjust `party` config; solo within ±5% of baseline | MP-31..34, MP-50 | Data | 3 + people (H) | Metric bands in design §9 met or the owner accepts the deviation | L6 |

### MP stage 6 — Synchronisation and scale

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MP-20 | P1 | Urgent action-start events; send-on-change bundles | MP-02 | `room.ts`, `Game.ts` | 1.5 (L) | Remote swing start lag < 120 ms on L4 (p95) | L3, L4 |
| MP-21 | P1 | Sender-time interpolation with 150 ms extrapolation clamp | MP-02 | `remote.ts` | 1.5 (M) | MPT-04 error < 1.5 m p95 at 4 players | L3, L4 |
| MP-22 | P1 | Per-zone topics for player and snapshot traffic | MP-04 | `room.ts`, `supabase.ts` | 2 (M) | MPT-11 shows no cross-zone traffic | L4 |
| MP-23 | P1 | `sync?` resync after gaps; fetch world JSON on reconnect | MP-02 | `room.ts`, `Game.ts` | 1 (L) | MPT-13, MPT-15 pass | L3, L4 |
| MP-24 | P1 | Rate controller with a per-world message cap and a project-level warning (replaces old M-08) | MP-20 | `room.ts` | 1 (L) | Project peak ≤ 80% of quota in the soak | L5 |
| MP-25 | P2 | Mark charms and Talent visuals on remote players | MP-40 | `remote.ts` | 1 (L) | — | Screenshot |
| MP-30S | P3 | **Stage C study**: authoritative room host options and costs (design §2.3 table); prototype one boss on the chosen host | D10 | — | 5 (H) | Written comparison with measured latency and monthly cost at 10 and 100 concurrent worlds | — |

### MP release gate — multiplayer is production-ready only when all of these are done

1. MP-T0, MP-T1, MP-T2, MP-T3.
2. MP-01 to MP-08 (Stage A and Stage B).
3. MP-10a to MP-10f (Chapter II online).
4. MP-11 to MP-15 (rewards, revive, quest credit).
5. MP-30, MP-31, MP-32, MP-34, MP-50, MP-51 (co-op challenge with measured balance).
6. MP-20, MP-21, MP-23, MP-24 (smooth, recoverable sync within quota).
7. Every **Gate** scenario in the test specification passes on L3 and, where listed, L4. The 60-minute soak (MP-T5) passes and its report is accepted by the owner.
8. KNOWN_ISSUES contains no open multiplayer P0 or P1.

Public matchmaking additionally requires Stage C (MP-30S, then its implementation tasks), with SEC-01..SEC-14 re-run against the host.

**Old IDs mapped:** M-01 → MP-10a..f; M-02 → MP-20/21 (remote sync already exists; only latency and ordering remain); M-03 → MP-30/34/14; M-04 → MP-01..07; M-05 → MP-39; M-06 → MP-37; M-07 → MP-38; M-08 → MP-24; M-09 → MP-T5.

## Workstream G — Gameplay foundations, campaign and endgame (third audit)

Design: `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md` ("campaign §n"), `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` ("map §n"). Evidence: `GAMEPLAY_QUALITY_AUDIT.md`. Tests: `END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` (Tests A–F).

**Rule.** Foundations (G1, G2) come before new content (G4–G6). New content must not be built on the single-instant hit test or the shared moveset.

### G0 — Immediate fixes and test baselines (no owner input needed)

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E2E-02 | P0 | **Capture checkpoint save fixtures from today's build** before any gameplay change: solo PGlite exports and realm fixtures at each main-quest boundary (`q_bell` … `q_wasteland`), plus mid-step states | MP-T0 | `fixtures/e2e/*` | 2 (M) | Fixtures load in today's build and are committed | E2E Test B1 |
| CP-02 | P0 | Ending text: stop showing Finlay's text after the Grave King; show the boss-appropriate interim text until CP-01 lands | — | `App.tsx` `Ending` | 0.25 (L) | Correct text after each ending trigger | Harness |
| CP-06 | P1 | Rename the Hearthfen villagers Holt, Elspeth, Old Maree (`npcs.ts` v1–v3) | — | `npcs.ts` | 0.25 (L) | No duplicate NPC names across zones | Unit check over all NPC tables |
| CP-08 | P0 | Soft level gates: `q_keep` and `q_wasteland` offered below their level with a warning; server `vm_quest` start check becomes a recommendation for main quests | — | `quests.ts`, `schema.sql`, `Game.ts` objective text | 1 (L) | No "reach level N" grind prompt on the main path | L1 + E2E A |
| E2E-01 | P0 | Campaign driver: route files, combat and boss routines, checkpoints, report (E2E spec §1) | MP-T0 | `web/scripts/e2e/*` | 5 (H) | Bot completes Act I from title on today's build | Self |
| E2E-03 | P0 | Test A bot run on **today's** build to the Grave King; record bottlenecks as baseline | E2E-01 | — | 2 (M) | Baseline report filed | — |

### G1 — Combat and movement foundations

(extends Phase 2's K-, N- and A- tasks; listed here so the order is explicit)

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| K-01, N-02 | P0 | Swept hits on clip active windows (already defined) | T-02 | 8 (M) | A swing that visually misses never damages (captured frames) | Unit + harness |
| K-02 | P0 | **Revised:** six families with the movesets, timings, stamina and poise in campaign §6.2, as data in `items.ts` | K-01 | 6 (M) | Each family's chain, heavy, charged and running attacks play; family specials work (riposte, quickstep, cleave ignore-guard, slam, brace, hyper-armour) | Harness per family; human feel test |
| K-03 | P0 | Poise and stagger for player and foes (campaign §6.4; shares MP-32) | K-01 | 3 (M) | Poise values in data | Unit |
| K-09 | P1 | Equip load: roll timing by load; HUD indicator | K-02 | 1.5 (L) | Light/medium/heavy rolls differ as specified | Unit + harness |
| K-10 | P1 | Crits as poise hits; back attacks; finishers on staggered humanoids | K-03, N-03 | 3 (M) | — | Harness |
| K-11 | P2 | Bestiary mastery earns an earlier tell cue (+60 ms) | — | 1 (L) | — | Unit |
| K-12 | P2 | In-fight adaptation (packs switch to flanking; parried attacks used less) | I-02 | 2 (M) | Fair and readable in human test | Human |
| GX-01 | P1 | Movement tuning: acceleration, turn rate in attacks, slope speed, vault/drop at authored ledges (no free jump) | N-01 | 3 (M) | Campaign §6.1 numbers; vault prompts only where authored | Harness |
| GX-02 | P1 | Feedback by weapon: hit-stop, shake caps, surface impacts (F-01), haptics (U-19) | K-02 | 2 (L) | — | Human feel test |

### G2 — Enemy roles and AI

(refines I-01..I-06)

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| EN-01 | P1 | Assign roles per kind (campaign §6A) in data; add missing behaviours: croc surface tell, drowned grab, necromancer raise, ghost fade, Standard Bearer aura, Confessor chant, Kennelmaster whip, shield lines | K-03 | 8 (M) | Each region mixes ≥ 3 roles; each new behaviour has a tell |
| EN-02 | P1 | Perception (sight cone, hearing), search state, caster retreat, night variants (= I-03, I-05) | I-01 | 4 (M) | Sneaking up on a camp works; breaking line of sight works |
| EN-03 | P2 | Foe mix-ups per family (= K-08) | EN-01 | 3 (M) | ≥ 3 patterns per family |

### G3 — Bosses

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| BS-01 | P0 | **Rebuild the Grave King** to campaign §7.4: new module, arena niches, braziers, court roll-call, duel, mass call, name ward; solo and co-op | K-01, K-03, MP-30, A-05..08 (placeholder art ok) | 10 (H) | Plays nothing like Finlay; naming reduces the court; all phases have tells and subtitles | Boss harness solo and n = 2, 4; human test |
| BS-02 | P1 | Cookie upgrades (breakable blocks, attack notes, back-stitch from perch, Ember on the box cloth) | K-03 | 3 (M) | — | Boss harness |
| BS-03 | P1 | Boe upgrades (sheathe intro choice, collar weak point, Hound Bell before the fight, sleeps not dies if P3) | P3 decision | 3 (M) | — | Boss harness |
| BS-04 | P1 | Finlay upgrades (ring floor loss between phases, rite against edges, ending as P1) | P1 decision | 3 (M) | — | Boss harness |
| BS-05 | P1 | Boss presentation: intros (C-01/C-02), reward cards, world-change beats per boss | C-01 | 3 (M) | Each world change in campaign §7 visible after the kill | E2E A |

### G4 — Campaign, quests and story

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| CP-01 | P0 | `q_epilogue` and the ending sequence (campaign §8) with village changes from flags; credits; free play | BS-01, D17 | 4 (M) | Ending plays after the Grave King, solo and online | E2E A8, C5 |
| CP-03 | P1 | Main quest rewrites (map §2) with **save mapping table** for in-progress steps | E2E-02 | 5 (M) | Every fixture at every step loads and can finish | E2E B |
| CP-04 | P1 | Side quest keep/rewrite/cut (map §3) with migration (cut quests auto-complete with their old reward) | E2E-02 | 3 (M) | No in-progress quest strands | E2E B |
| CP-05 | P1 | Six authored side stories (map §3) | CP-04, RG-* | 3 each (M) | Each has a place, a person and a turn | Human |
| CP-07 | P2 | Tanic's two reveals (P4) | P4 decision | 1.5 (L) | — | E2E A |
| CP-09 | P1 | Opening flow: Begin / Play with friends; first character skips world creation; 3 taps to control; link-join (campaign §2) | U-01 | 3 (M) | ≤ 3 taps; old worlds still listed | E2E A1 |
| CP-10 | P1 | First ten minutes and first hour sequence (campaign §3, §4): cold open prompts, the sheep-pen wolf, Mara's forge lesson, the Redcap as parry teacher, prompts shown once | CP-09, K-02 | 5 (M) | Human testers use roll, block, parry, lock without reading a manual | E2E A2–A4 human |

### G5 — Regions, exploration, economy

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| RG-01 | P1 | Toy Aggro (Act I) | EN-01 | 3 (M) | Toys wake while Cookie lives; stop after |
| RG-02 | P2 | Law in Harrenvale (warn, fine, `q_oath` salute) | — | 3 (M) | Crowns sink works; never a fail state |
| RG-03 | P1 | Knee-deep water rules and **rot** status; Rot Tonic cures | — | 3 (M) | — |
| RG-04 | P1 | Naming (solo exists; online MP-10d) feeds the Grave King; **dread** fields | BS-01 | 2 (M) | — |
| EX-01 | P1 | Curated exceptional places, three per region (campaign §5); **replaces E-01..E-03's per-zone checklist** | A-20..22 | 2–4 each (M) | Each place has a hint (rumour, stone, view) and a reward with a job |
| EX-02 | P2 | Hunts replace the bounty board (nine named elites with lairs); existing bounty progress converted to crowns on first load | EN-01 | 2 each (M) | — |
| EX-03 | P2 | Rumours bought at Odo's tavern | — | 1 (L) | — |
| EC-01 | P1 | Remove Iron Pick from Holt's stock; Cookie's Pickaxe gates iron | — | 0.25 (L) | Owned picks kept |
| EC-02 | P1 | Weapons for every family at every tier from iron (map §6.1) | K-02, A-11 | 4 + art (M) | — |
| EC-03 | P1 | Reforging uniques (`vm_items.tier`), unlocked by *Maren's Name* | CP-05 | 3 (M) | Old uniques unchanged until reforged |
| EC-04 | P1 | Crown sinks (map §7.2) | EC-03, RG-02 | 2 (L) | Economy band in E2E §4 |
| EC-05 | P2 | Set bonuses that change play; Grave Iron 3-piece; Ruined Banner gets a use or is cut | — | 2 (L) | — |
| EC-06 | P1 | Disciplines (= R-01, D1) | D1 | 3 (M) | Spent points kept |

### G6 — Endgame

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| EG-01 | P2 | Warden Rematches online with variants and modifiers (= MP-44 + content) | BS-01..04 | 4 (M) | — |
| EG-02 | P2 | The Ossuary Deep (five floors) and the Wardens' Rest echoes (P5) | P5 decision, BS-* | 10 (H) | — |
| EG-03 | P2 | Mark "Sworn" rank; weapon mastery moves (R-02) | EC-06 | 4 (M) | — |
| EG-04 | P3 | The Unshriven mode; New Game Plus | EN-02 | 5 (M) | — |
| EG-05 | P2 | Levels 21–25 from endgame content only; verify with the XP model | CP-08 | 1 (L) | E2E level bands met |

### G7 — Co-op across the campaign

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| CO-01 | P1 | Personal cold open for each new online character | CP-10 | 1 (L) | — |
| CO-02 | P0 | Quest credit rules (MP design §11) | MP-15 | 2 (M) | E2E C2 |
| CO-03 | P0 | No soft locks across mixed quest stages and finished worlds | CO-02 | 2 (M) | E2E E3, F5 |
| CO-04 | P2 | Choice consequences in shared worlds | CP-05 | 1 (L) | — |
| CO-05 | P1 | Shared intros; personal skip | C-01 | 1 (L) | — |
| CO-06 | P0 | Epilogue for every participant and late arrivals | CP-01 | 1 (L) | E2E C5 |
| CO-07 | P1 | Pings and audio cues for co-op mechanics (no voice needed) | U-06 | 2 (L) | Human party test completes mechanics without voice |

### G8 — End-to-end tests and quality measurement

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| E2E-04 | P0 | Test B (returning player) on every PR that touches saves, quests, items or the SQL | E2E-02 | 2 (M) | CI |
| E2E-05 | P0 | Tests C and D on L3 nightly and L4 before release | E2E-01, MP-T2 | 3 (M) | Reports |
| E2E-06 | P0 | Tests E and F | E2E-05 | 2 (M) | Reports |
| E2E-07 | P0 | Human playtests at each milestone (E2E §5) | Owner | People | Forms filed |
| E2E-08 | P1 | Opt-in anonymous telemetry (`vm_telemetry`, 90-day retention, Settings toggle) | D17 | 2 (M) | Privacy review by owner |
| E2E-09 | P1 | Gameplay quality report per milestone (audit §9) | E2E-07 | 1 per report | Filed |

### Game-complete gate (V3 — superseded by Part D)

The game can be called complete only when all of these hold:

1. The MP release gate is met.
2. G0–G4 and G7 are done.
3. EX-01 is done for every region, and EC-01..EC-04 are done.
4. EG-01 and EG-02 are done.
5. E2E Tests A–F pass, both bot and human.
6. The latest gameplay quality report shows every area inside its band, or the owner accepts each deviation in writing.

## Phase 1 — Rendering and asset foundation

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-01 | P1 | Image-based lighting: sky dome to 64–128 px cube, `PMREMGenerator`, `scene.environment`, update on zone change and every in-game hour (amortised over frames) | P0-08 | `engine/sky.ts`, `Game.ts` lighting | 2 (M) | Characters and metal pick up sky colour; no frame spike > 5 ms at update on desktop | Harness screenshots at 4 hours; perf log |
| G-02 | P1 | World materials to `MeshStandardMaterial` with the painted noise chunk; one shared material factory; roughness per surface type | G-01 | `engine/materials.ts`, `kit.ts`, zones | 4 (M) | ≤ 10 distinct world shader programs; look matches art bible material table; Lambert count in world code → 0 | `renderer.info.programs` count; screenshot review |
| G-03 | P1 | Cascaded shadow maps via three.js `CSM` addon: 3 cascades High, 2 Medium, Low uses blob shadows under actors | G-02 | `Game.ts` sun | 3 (M) | Trees and walls shadowed to 150 m on High; Medium within budget on reference Android | Device |
| G-04 | P1 | Post on Medium: grade + half-res bloom; Low: grade only (fold grade into the output pass to avoid a full-screen pass) | P0-09 | `engine/post.ts` | 1.5 (M) | Medium within budget; Low keeps colour identity | Device |
| G-05 | P2 | Fog in-scatter tied to sun direction; light shafts gated by fog density | G-01 | fog chunk in `kit.ts` | 2 (M) | "Honey shaft" visible in Giant Forest at 9:00 | Screenshot |
| G-06 | P1 | Light probes for characters from the PMREM cube; interior fill-light plan per interior zone | G-01 | `Game.ts`, zone builders | 2 (M) | Characters never black in interiors | Screenshot of Castle, Kennels, Keep, Citadel |
| G-07 | P2 | Spike: `pmndrs/postprocessing` + N8AO vs current composer + GTAO. Adopt only if ≥ 15% faster on the reference Android at equal look | P0-09 | `engine/post.ts` | 2 (H) | Written comparison in `Docs/perf/` | Device |
| G-10 | P1 | Splat-mapped terrain: 4 layers, weight texture per zone, triplanar on slopes > 35°, macro tint | G-02, A-10 | `engine/terrain.ts`, zones | 5 (M) | Paths, dirt and rock visibly distinct; no visible tiling at 2 m and 50 m | Screenshots |
| G-11 | P1 | Shared GPU grass ring for all outdoor zones (density 0 / 0.5 / 1 by tier), wind sway, terrain-coloured | G-10 | `kit.ts`, zones | 3 (M) | Meadow in Hearthfen, Kingdom, Hunt, Mire edges, Wasteland (ash grass); budget held | Device |
| G-12 | P1 | LOD system: `THREE.LOD` or `@three.ez/instanced-mesh` LOD for trees, rocks, buildings, characters (2 levels + impostor for trees) | A-20..A-22 | `engine/`, zones | 4 (M) | Triangles in Hearthfen at Low ≤ 250 k | Harness counts |
| G-13 | P1 | Instancing and merging audit: every repeated prop instanced; static zone geometry merged per material per chunk | G-12 | zones | 3 (M) | Hearthfen Low ≤ 120 draw calls | Harness counts |
| G-14 | P2 | Horizon impostors: next region's landmark visible from each zone | A-20 | zones | 2 (M) | Screenshot shows landmark from every outdoor zone | Screenshot |
| G-15 | P2 | Weather system: state machine (clear, overcast, rain, fog, ash storm), wetness uniform on materials, rain particles near camera only, audio bed, NPCs shelter | G-02 | new `engine/weather.ts` | 5 (M) | 3 zones use it; tier-scaled; save stores state | Harness + device |
| G-16 | P2 | Interior lighting pass for Castle, Kennels, Keep, Citadel using the kit and visible light sources | A-20, G-06 | zone builders | 4 (M) | Art bible warm key + cool fill rule met; budget held | Screenshots |
| A-10 | P1 | KTX2/Basis texture pipeline: `gltf-transform` + `toktx`/basisu in `tools/assets`, `KTX2Loader` in client | P0-04 | `tools/assets`, `engine/models.ts` | 2 (M) | A test texture loads compressed on iOS Safari and Android Chrome | Device |
| A-11 | P1 | Asset import script: Blender export → `gltf-transform optimize` (meshopt, KTX2, prune, dedupe) → `web/public/models`, with size report and register row | A-10 | `tools/assets` | 2 (L) | One command; output under the per-asset budget | CI size check |
| A-20 | P1 | Modular medieval building kit (timber frame, pale stone, plaster, thatch and slate roofs, doors, windows, trim sheet) | A-11, D5 | Blender sources in `art/source`, zones | Art 15–25 days; agent 4 to integrate (H) | Hearthfen rebuilt from the kit with procedural placement kept | Screenshots, budget |
| A-21 | P1 | Rock and cliff set (6 rocks, 4 cliffs, 2 boulders) with LODs | A-11 | same | Art 5–8; agent 1 (M) | Replaces primitive rocks in all outdoor zones | Screenshots |
| A-22 | P1 | Three hero tree species + two bushes + ground plants with cards and impostors | A-11 | same | Art 6–10; agent 2 (M) | Giant Forest and Blackwood rebuilt | Screenshots, budget |

## Phase 2 — Character, animation and combat

| ID | Pri | Task | Depends | Systems / files | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A-01 | P1 | Shared humanoid skeleton spec (bone names, rest pose, sockets for hands, back, hip, head) compatible with existing KayKit clip names via retarget map | D4 | `Docs/art/`, `engine/models.ts` | 2 (M) | Spec doc + one KayKit clip retargeted to a test rig in the client | Harness |
| A-02 | P1 | Custom player base mesh (two body types), 12–18 k tris, 7–7.5 heads, 1–2 k texture | A-01, D4, D5 | `web/public/models/player_*.glb` | Art 10–20 days (commission) (H) | Matches art bible §11; replaces `adv_*` for the player | Screenshots, budget |
| A-03 | P1 | Modular equipment on the shared skeleton: head, chest, hands, legs, feet, cloak, back weapon; existing armour sets re-made | A-02 | `play/gear.ts`, `syncGear` | Art 10–15; agent 3 (H) | Every current set visible; no clipping in 10 test poses | Harness pose sheet |
| A-04 | P2 | Foe family hero meshes: goblin, wolf, undead soldier, drowned, toy | A-01 | `play/mobs.ts` | Art 15–25; agent 3 (H) | Each family has 2–3 variants | Screenshots |
| A-05..08 | P2 | Boss models: Cookie, Boe, Finlay, Grave King | A-01 | `play/bosses/*` | Art 8–12 each (H) | Bible silhouette rules met; phases visible on the body | Boss harness |
| N-01 | P1 | Locomotion blend: idle/walk/run/sprint by speed, starts, stops, 180° turn, strafe blend under target lock | A-01 | new `engine/anim/locomotion.ts`, `ModelActor` | 4 (M) | No foot sliding > 5 cm at any speed in the harness capture | Harness video frames |
| N-02 | P1 | Clip-driven attack timing. glTF has no standard animation-event field and Blender's glTF exporter does not export action pose markers, so markers live in a sidecar `clips.json` per model (`{ "1H_Melee_Attack_Chop": { "windup_end": 0.21, "active": [0.24, 0.36], "cancel_from": 0.62 } }`, seconds). A Blender script (`tools/assets/export_markers.py`) writes it from pose markers; for KayKit clips it is authored by hand once. The game reads markers through one accessor with the current hard-coded `hitAt` values as fallback | N-01, A-11 | `Game.ts` attack, `engine/models.ts`, `data/items.ts`, `tools/assets` | 4 (M) | Damage frames match blade position in captured frames; a missing marker file falls back without error | Unit test of the accessor; harness |
| N-03 | P1 | Directional hit reactions, stagger, knockdown and get-up, directional deaths for player and humanoid foes | N-01 | `ModelActor`, `mobs.ts` | 3 (M) | Hit from behind plays the back reaction | Harness |
| N-04 | P2 | Upper-body layer (drink, cast, block while moving) | N-01 | `ModelActor` | 2 (M) | Drinking while walking does not freeze the legs | Harness |
| N-05 | P2 | Foot IK on slopes for player and bosses | N-01 | `engine/anim/ik.ts` | 3 (H) | Feet on ground within 3 cm on 20° slopes | Harness |
| N-06 | P2 | Quadruped blend sets for wolves and hounds | A-04 | `mobs.ts` | 2 (M) | — | Harness |
| N-07 | P3 | Blink, look-at, jaw flap for player and named NPCs | A-02 | `ModelActor` | 2 (M) | — | Screenshot |
| K-01 | P1 | Swept hit detection: weapon capsule swept between frames during active window; per-foe hurt capsules; one hit per swing per target | N-02 | `Game.ts` `resolveSwing` → `play/combat/hit.ts` | 4 (M) | All existing combat harnesses pass; a swing that visually misses does not hit | Unit tests for sweep maths; harness |
| K-02 | P1 | Weapon movesets per family (sword, axe, mace, spear, greatsword, dagger): 3 light, heavy, charged, running attack | K-01, N-02 | `data/items.ts`, combat | 5 (M) | Each family feels different (owner playtest), stamina table documented | Harness + owner |
| K-03 | P1 | Poise and stagger for foes and player; heavy breaks poise; "Reeling" bonus tied to poise break | K-01 | `mobs.ts`, `boss*.ts` | 3 (M) | Poise values in data; tested | Unit + harness |
| K-04 | P1 | Telegraph audit: every foe attack ≥ 300 ms body wind-up + audio cue; list in `Docs/design/TELLS.md` | — | `mobs.ts`, `audio.ts` | 2 (L) | Table covers all foes | Review |
| K-05 | P2 | Guard meter and guard break; perfect parry staggers light foes | K-03 | combat | 2 (M) | — | Unit + harness |
| K-06 | P2 | Lock-on target switching and obstruction release | — | lock code | 1.5 (L) | Right stick / swipe switches | Harness |
| K-07 | P2 | Finishers on staggered or downed foes | K-03, N-03 | combat | 3 (M) | — | Harness |
| K-08 | P2 | Foe combos and mix-ups (delayed swings, feints) per family | K-04 | `mobs.ts` | 3 (M) | Wolf fight 10 differs from fight 1 (≥ 3 patterns) | Harness logs |
| C-01 | P1 | Shot system: camera keys, letterbox, hold, skip; data-driven | — | new `engine/shots.ts` | 2 (M) | Existing boss reveals ported to it | Boss harness |
| C-02 | P2 | Boss intros and phase transitions authored with C-01 for all four bosses | C-01 | `play/bosses/*` | 3 (M) | — | Boss harness |
| C-03 | P2 | Region first-entry reveals and landmark first-sight shots | C-01 | zones | 2 (L) | — | Harness |
| C-04 | P2 | Dialogue camera (over-shoulder, DoF on High) | C-01 | dialogue | 2 (M) | — | Screenshot |
| C-05 | P2 | Mark rank-up and boss reward ceremonies | C-01 | UI + camera | 1.5 (L) | — | Screenshot |
| F-01 | P1 | Surface-specific impacts (wood, stone, metal, flesh, bone, toy) with sound and particles | K-01 | `engine/fx.ts`, `audio.ts` | 2 (M) | — | Harness |
| F-02 | P1 | Dust on roll and landing, footstep puffs, prints in mud and snow (decals pooled) | — | `fx.ts` | 2 (M) | — | Screenshot |
| F-03 | P2 | Fire with flicker light on all torches and hearths (light count capped per tier) | G-06 | `fx.ts` | 1.5 (M) | — | Device |
| F-04 | P2 | Ember spell trail, impact light and scorch decal | — | `castEmber` | 1 (L) | — | Screenshot |
| F-05..08 | P2 | Boss signature effects (thread, bell, oath blade, ash) | C-02 | bosses | 4 total (M) | — | Boss harness |
| T-01..08 | P1 | Extract from `Game.ts`, one PR each, no behaviour change: **net glue first** (it carries the multiplayer work), then combat resolution, lock-on, player controller, camera, lighting, codex/marks, shops/dialogue | P0-06 | `Game.ts` → `game/systems/*` | 1–2 each (M) | Each extracted system: (a) has a typed interface and receives its dependencies explicitly, not through the `Game.ts` closure; (b) imports nothing from `ui/` or `three` unless it is a rendering system; (c) has headless Node tests for its logic; (d) no new feature code is added to `Game.ts` after its system exists. Line count is reported but is **not** an acceptance criterion | Full harness before/after each; new unit tests |

## Phase 3 — Interface

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| U-01 | P1 | Design system: tokens, type scale, motion durations, focus ring, controller navigation model, component sheet page (`?ui=sheet`) | P0-05 | 3 (M) | All screens use tokens; sheet page renders every component | Screenshot of sheet at 4 sizes |
| U-02 | P2 | Living title screen (3 parallax layers, embers) | U-01 | 1.5 (L) | ≤ 2 ms per frame on reference phone | Device |
| U-03 | P2 | Character cards with portrait render | U-01, A-02 | 2 (M) | — | Screenshot |
| U-04 | P1 | Creator with live 3D preview, body type, face presets, randomise | A-02 | 3 (M) | Choices persist into the world | Harness |
| U-05 | P2 | Loading screen with zone painting and lore line | U-01 | 0.5 (L) | — | Screenshot |
| U-06 | P1 | HUD redesign; boss bar with phase pips | U-01 | 3 (M) | No overlap at 390x844, 844x390 with notch | Harness at 4 sizes |
| U-07 | P1 | Touch layout editor, size slider, mirror; multi-touch stress test (move + look + attack + dodge) | U-01 | 3 (M) | 4 simultaneous touches handled | Playwright touch + device |
| U-08 | P1 | Bag and equipment with item cards, stat deltas, character preview | U-01 | 3 (M) | — | Harness |
| U-09 | P2 | Crafting recipe book | U-08 | 1.5 (L) | — | Harness |
| U-10 | P1 | Journal two-level navigation | U-01 | 2 (M) | Every tab reachable by pad in ≤ 3 presses | Harness with pad events |
| U-11 | P2 | Painted region map with discovery fog and pins | U-01 | 3 (M) | — | Screenshot |
| U-12 | P2 | Dialogue with portrait and choice layout | C-04 | 2 (M) | — | Screenshot |
| U-13 | P2 | Shops comparison layout | U-08 | 1 (L) | — | Screenshot |
| U-14 | P2 | Online worlds and lobby polish | U-01 | 2 (M) | Every error state has plain text | Harness with local realm |
| U-15 | P1 | Settings: tiers with preview, FPS cap, reduced motion, subtitles, text size, colour-blind tells, remap, haptics | U-01 | 3 (M) | Settings persist; remap works for keyboard and pad | Harness |
| U-16 | P2 | Death and respawn screen | U-01 | 1 (L) | — | Screenshot |
| U-17 | P2 | Reward reveal | C-05 | 1 (L) | — | Screenshot |
| U-18 | P1 | Accessibility pass (contrast ≥ 4.5:1 for text, focus order, aria labels, reduced motion) | all U | 2 (M) | axe-core scan clean on menus | Automated scan |
| U-19 | P2 | Haptics: `navigator.vibrate` on Android for hits and parries (iOS Safari does not support it; document) | U-15 | 0.5 (L) | Toggle in Settings | Device |

## Phase 4 — World and content

| ID | Pri | Task | Depends | Effort (unc.) | Acceptance |
| --- | --- | --- | --- | --- | --- |
| E-01 | — | **Replaced by EX-01** (curated places, not a per-zone checklist) | — | — | — |
| E-02 | — | **Replaced by EX-02** (Hunts) | — | — | — |
| E-03 | — | **Folded into EX-01** (puzzles only where a place needs one) | — | 1.5 each (M) | — |
| E-04 | P2 | Hearthfen NPC day schedules | I-01 | 3 (M) | Villagers sleep, work, eat |
| E-05 | P2 | Roaming merchant on the Kingsroad | E-04 | 1.5 (L) | — |
| E-06 | P2 | World events: goblin raid on the road; night of the dead in the Wasteland (party scaling via MP-30) | I-03, MP-30 | 4 (M) | Both work solo and in realms |
| E-07 | P3 | Hearthfen rebuilds as bosses fall (GAME_DIRECTION idea 14) | A-20 | 6 (H) | — |
| E-08 | P3 | Companion hound from Boe's kennel (idea 28) | A-04, I-01 | 6 (H) | — |
| I-01 | P1 | Navmesh pathing with recast-navigation-js in interiors and towns | — | 4 (M) | Foes path round obstacles in Kennels and Keep |
| I-02 | P1 | Attack tokens (≤ 2 committed attackers), circling and feints | K-04 | 2 (M) | — |
| I-03 | P2 | Perception: sight cone, hearing, search, return home | I-01 | 3 (M) | — |
| I-04 | P2 | Family roles (shield, thrower, shaman healer; wolves flank) | I-02 | 4 (M) | — |
| I-05 | P2 | Night variants and night-only foes | I-03 | 2 (L) | — |
| I-06 | P2 | Named roaming elites that remember you | I-03 | 3 (M) | — |
| R-01 | P1 | Implement D1 (evidence-gated Disciplines) with save migration that keeps spent points (= EC-06) | D1 | 3 (M) | Old saves keep every node; new nodes need evidence |
| R-02 | P2 | Weapon-family Marks unlocking one move each | K-02, R-01 | 3 (M) | — |
| R-03 | P2 | Set bonuses that change play | K-02 | 2 (M) | — |
| R-04 | P2 | Boss uniques that open new ways through old zones | E-01 | 3 (M) | — |
| R-05 | P2 | Hearthfen reputation | E-04 | 2 (M) | — |
| R-06 | P3 | Cooking and timed draughts | — | 2 (L) | — |

## Phase 5 — Multiplayer and stability

Moved forward into **Workstream MP** above. Soak and device runs for multiplayer are MP-T5 (test specification §5).

## Phase 6 — Production quality

| ID | Pri | Task | Depends | Effort | Acceptance |
| --- | --- | --- | --- | --- | --- |
| Q-01 | P0 | Release checklist (`Docs/ops/RELEASE_CHECKLIST.md`) used on every production deploy, including database migration steps and rollback | P0-03b | 0.5 | Signed off in each release PR |
| Q-02 | P1 | Device matrix run before each phase exit | P0-09 | 1 per run + device | Table updated |
| Q-03 | P1 | Visual regression: harness screenshots compared to approved set with tolerance | P0-06 | 2 | CI flags unexpected changes |
| Q-04 | P1 | Memory soak: 30 min zone-hopping, heap growth < 10% | P0-08 | 1 | — |
| Q-05 | P2 | Load-time optimisation pass (preload hints, chunk order, PGlite deferred until Single Player) | P0-13 | 2 | First playable meets budget on reference Android |
| Q-06 | P2 | Crash-free sessions ≥ 99% over 14 days from error reporting | P0-10 | — | Dashboard |
| Q-07 | P3 | Unity re-evaluation report per plan §9 | Phase 1 exit | 2 | Written recommendation with device numbers |
