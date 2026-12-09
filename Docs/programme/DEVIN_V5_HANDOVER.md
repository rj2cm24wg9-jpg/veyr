# Veyrmarch V5 handover — start here

Prepared 29 November 2026 against production `eb6ca56` (deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, branch `devin/veyrmarch-overhaul`, re-verified today).

- **No game code, database, deployment, branch, setting or credential was changed in preparing V5.**
- Everything below is a plan. Nothing in it is implemented.
- Every owner decision is unapproved.

## 1. The V5 direction in one page

Veyrmarch becomes a polished stylised-real RPG in its own **Painted Dusk** identity. It stays on the existing web stack: React, TypeScript, Vite and three.js, with Supabase and PGlite. V5 is about doing fewer things, in the right order, with proof.

1. **Measure first.**
   - A corrected, per-pass benchmark (`Docs/perf/README.md`).
   - Save fixtures from today's build.
   - A seeded RNG.
   - The campaign simulator in CI.
2. **Make combat excellent before building on it.**
   - One timing contract (CB-00), so blades, hits, trails, sound and multiplayer share one clock.
   - Swept hits.
   - Three distinct weapon families.
   - Poise, parry and riposte.
   - A clean input map for keyboard and mouse, pad and touch.
   - A human feel gate (CB-08) before anything else is built on top.
3. **Win back the performance budget, then light the world.**
   - Foliage is already batched, so V5 cuts buildings, props and actors, LODs the forest chunks, fixes numeric shader keys and adds zone disposal.
   - Then IBL, PBR materials through one factory, per-tier shadows and post, splat terrain and grass, all inside per-pass budgets.
   - Low is designed to look good.
4. **Bosses that teach.**
   - Cookie: parry and spacing.
   - Boe: roll *through*, then punish the dizzy dog.
   - Finlay: don't mash into his guard.
   - The Grave King, rebuilt as his own fight: a seated court, braziers, sweeping commands, a mass call, and fewer courtiers for every grave you named.
   - Everything uses **approved canon only** by default.
5. **A campaign without grinding.**
   - Main-quest level gates become recommendations (CP-08). The simulator proves no main-path profile is short.
   - Rewritten main quests, curated places, uniques that stay useful, an ending.
6. **Honest multiplayer.**
   - Private worlds with friends.
   - Every change tested at 1–4 players.
   - Stages A and B reduce cheating but are not cheat-proof.
   - Public matchmaking only after an authoritative host (R3, D10).

## 2. What V5 changed from V4

| Area | Change |
| --- | --- |
| Source of truth | One authoritative copy of every document. V4's plan, backlog and handover were moved to `Docs/programme/history/` with a "not active" banner. The loose files in the supplied outer zip were older V2–V4 drafts and were not used |
| Backlog | Regenerated from structured data: 239 active tasks, 166 of them P0/P1 with all 18 fields. Checked for unique IDs, existing dependencies, no cycles, stage order and real file paths. Retired and deferred IDs mapped |
| Progression | Re-simulated with a reproducible script. V4's "263 XP short" was wrong (it omitted `q_oath`). The real shortfalls are 760–1,438 XP for typical and light main-path players. EC-07 withdrawn; CP-08 sets recommended levels 10 and 14 |
| Bosses | Fight-start levels corrected (L3 / L8 / L11 / L16). Current damage tables read from code. The Grave King split into approved content (default) and D18 extras (flagged) |
| Movement | One table from the code. Roll costs 20 stamina, not 9. Run is 4.2 (misnamed `walk`), and `cap 7` is dead. Animation blends at the controller's speeds |
| Controls | A complete action map with no conflicts, pointer lock, combat-safe interact, rebinding and "Classic controls" (D20) |
| Graphics | Per-pass budgets, a material factory with no numeric cache keys, the Low-tier design, NPC variety, environment briefs, production routes for all 15 assets (8 fully by Devin with no spending, plus the Grave King arena and edits of existing foe models) |
| Benchmark | One package: 12 views, 3 tiers (+ optional Ultra), 4 viewports, cold/warm/traversal/disposal runs, evidence labels. The V4 Medium counts were found unreliable |
| Multiplayer | Every RPC and event re-checked in code. A protected versus client-trusted table. Normal-foe XP goes to the last hitter only (new finding). The party-size 1–4 rule. Releases R0–R3. Chapter II's live-schema theory relabelled unverified, with a read-only checklist |
| Tests | Controls CL-07..11, progression PM-06/07, story RT-10, performance PF-07, audio AU-T1..5, evidence rules |

## 3. Exact order

The backlog Part A.2 gives the full lanes and exits.

| Stage | Purpose | Start with | Exit proof |
| --- | --- | --- | --- |
| 0 | Verification, safety, benchmarks, save fixtures | P0-02, P0-07, T-00, BENCH-01 | Baseline and attribution filed; fixtures; CI; CP-08 |
| 1 | Core movement, input and combat | T-02 → CB-00 → N-02 → CB-01 | **CB-08 human feel gate** |
| 2 | Resources, rendering, character, animation | P0-12, PERF-03, PERF-04, G-13, G-12a | Every view inside its Low per-pass budget |
| 3 | Enemies and bosses | BS-00 → BS-01 | Every boss's tests at n = 1–4 |
| 4 | World, campaign, progression, endgame | CP-03, EX-01, EC-02 | Bot completes the campaign, no level lock |
| 5 | Interface, audio, presentation, co-op content | U-06, AU-01, CO-02 | UI, controls, audio and access tests green |
| 6 | Full verification | E2E-05/06, MP-T5, Q-02 | Game-complete gate |

## 4. The first twelve tasks (none needs an owner decision)

1. **P0-02.** Create `DECISIONS.md` with D1–D21, all open.
2. **P0-07.** CI on `devin/**` and `feature/**`.
3. **T-00.** Seeded RNG and the combat log hook.
4. **BENCH-01.** The per-pass benchmark harness. Validate the method on the test scene, reproduce the 2026-11-29 Low traversal within ±2%, then file cold runs at all tiers and viewports.
5. **P0-04.** Asset register and notices. Mark "provenance: ask owner" where the source is unknown.
6. **P0-05.** Self-host the fonts.
7. **P0-06.** The smoke test in CI.
8. **E2E-02.** Capture save fixtures from today's build. **Do this before any data, quest or SQL change.**
9. **P0-11.** Fixture tests in `npm test`.
10. **EC-00.** Port the simulator; CI must print the same tables as `Docs/design/sim/RESULTS_2026-11-29.md`.
11. **BENCH-02.** Attribute calls, triangles and programs.
12. **MP-T0 → MP-T1**, then **CP-08** (soft gates) and **CP-02** (ending text).

## 5. Blocked tasks and what continues

Full index: backlog A.4; register: plan §6.

| Decision | Blocks | Continue meanwhile |
| --- | --- | --- |
| D3 branch | P0-03b, P0-03c | All work on feature branches |
| D4 / D5 art | A-01..A-08 | All route-D assets (buildings, terrain, trees, rocks, weapons, props, arena, impostors); KayKit variety (A-24) |
| D6 devices | P0-09, Q-02, Stage 2 device exit, gate item 7 | All counts-based work |
| D7 errors | P0-10, Q-06 | — |
| D8 identity | MP-04 | MP-01..MP-03, MP-05 |
| D9 test project | MP-T2, MP-T4, MP-T5, MP-10e, E2E-05 | The local realm |
| D10 host | MP-30S, public matchmaking | Private worlds |
| D11 co-op numbers | MP-12 split weights, MP-51 finals | MP-30..MP-34 on Config A |
| D12, D13 | MP-14 final values, MP-06 | — |
| D14 Chapter II | MP-10d scope, MP-10f | MP-10a..MP-10c |
| D15–D18 canon | Story lines only: BS-03, BS-04, BS-06, CP-05, CP-07, EG-02 | **All mechanics**, with approved or shipped text |
| D16, D17 | CP-04; CP-01, E2E-08 | CP-02's interim ending |
| D19 cuts | EC-01, EX-02, GX-01b | — |
| D20 pad layout | IN-01's default pad layout | All of IN-01 except the default |
| D21 Medium shadows | G-03's Medium fallback choice | All other rendering |

## 6. External costs (none committed; nothing spent)

| Item | Decision | Kind | Amount |
| --- | --- | --- | --- |
| Player base mesh, rig, armour sets | D5 | One-off commission | Not quoted. Get quotes against the graphics spec §2 and §7.1 |
| Boss models (four) | D5 | One-off, after mechanics are playable | Not quoted |
| Reference devices (five) | D6 | Buy or borrow | Not quoted; borrowing is acceptable |
| Supabase Pro | D9 | Monthly | Check the current price at decision time |
| Supabase test project | D9 | Free tier | £0 within free limits |
| Error reporting | D7 | Free tier | £0 at expected volume; confirm limits |
| Authoritative host | D10 | Monthly | Unknown until MP-30S |
| Playtesters | CB-08, E2E-07, MP-51 | Time | Charlie + at least two others per milestone |
| CC0 assets and MIT libraries | — | Free | £0; registered in P0-04 |

## 7. What the finished game must achieve (the game-complete gate, short form)

The full gate is the backlog Part C. In short, the game is finished when **all** of these hold:

- Stages 0–5 are complete.
- Private-world multiplayer passes release R2: the security tests and a 60-minute four-player soak.
- A bot plays from the title to the epilogue with no level lock. Act-end levels are within the simulated bands.
- Every combat and boss test passes at 1–4 players. Humans have rated combat and bosses.
- Every benchmark view is within its per-pass budget on every tier and viewport.
- Every reference phone meets p95 ≤ 33.3 ms and the desktop meets 16.7 ms on real hardware. This needs D6.
- Every old save loads and nothing stored is reduced.
- The controls, accessibility and audio tests pass.
- The asset register is complete.
- At least three people have finished the game and filed reports.
- No P0 or P1 issue is open.

## 8. What V5 did not do

- No real-device measurement.
- No Medium/High or extra-viewport counts.
- No live multiplayer session.
- No live-database inventory.
- No implementation of any task.
- No decision assumed.

What V5 did run: `tsc --noEmit` (clean), `npm test` (80 of 80 pass), `npm run build` (succeeds) and the campaign simulator. All are reproducible.

## 9. Documents

The plan §0 maps every question to its document. The consistency report is `V5_PACKAGE_CONSISTENCY_REPORT.md`.
