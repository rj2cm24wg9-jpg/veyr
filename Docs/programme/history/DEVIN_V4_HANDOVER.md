> **HISTORY — NOT ACTIVE.** Superseded by `Docs/programme/DEVIN_V5_HANDOVER.md`.

# Veyrmarch V4 handover — start here

Prepared 29 November 2026 against production `eb6ca56`: deployment `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, branch `devin/veyrmarch-overhaul`. **No game code, database, deployment, branch or setting was changed in preparing V4.** Every statement below is labelled either *measured* (run in this session) or *read* (from code or data). Nothing here is reported as implemented or tested unless it was.

## 1. What changed in V4

| Area | V3 | V4 |
| --- | --- | --- |
| Order of work | Phases 1–6 plus Workstreams MP and G, and a week-by-week list | **Stages 0–6**, one stage map (backlog A.2) and exit criteria (plan §10.0) |
| Tasks | One-line rows | **18-field cards** for every Stage 0–1 task and the critical Stage 2–3 tasks. Other rows inherit stated defaults (backlog A.1). ID history in backlog Part E |
| Performance | Two conflicting counts | **One measured baseline** of six named views: Low at 1280×720 and 844×390, Medium at 1280×720 (`Docs/perf/BENCH_BASELINE_2026-11-29.md`) |
| Decisions | §11 plus a §11B re-audit | **One register, D1–D19, all unapproved.** Each row lists options, a recommendation, benefits and drawbacks, the tasks it blocks and the work that can continue (plan §11) |
| Graphics | Pipeline document | A full graphics specification. It covers identity per region and actor, the player character spec, environment kits, a per-tier feature table with cost and test, the animation system with `clips.json` markers, Low-tier effect fallbacks, 15 asset briefs, and the benchmark procedure (`ASSET_AND_GRAPHICS_PIPELINE.md`) |
| Movement | Targets that contradicted the code | Values taken from the code, plus the tuning to add (gameplay design §13.1) |
| Combat | Six families at once | **MVP first:** swept hits, sword, mace and spear, poise, parry and riposte, reactions, then a feel gate (CB-01..08). Expansion follows (CB-09..16) |
| Bosses | Redesign sheets | Attack tables for all four bosses. BS-00 records the current numbers before anything changes. The Grave King is a new class, not a reskinned Finlay (BS-01) |
| Progression | Estimated | **Simulated from data.** The main path misses `q_wasteland`'s hard gate by 263 XP. Fix: soft gates for main quests (CP-08) and Wasteland XP smoothing (EC-07) |
| Multiplayer | §4.3 contradicted the code | §4.3 corrected. New **authority matrix** (MP design §12) showing what each stage can honestly enforce. MP-06 is now bounded HP persistence |
| Tests | E2E A–F | Added combat (CT), boss (BT), regression (RT, PM), controls (CL), visual (VR), performance (PF) and accessibility (AX) tests (E2E spec §6–§12) |
| New findings | — | <ul><li>**Zone resources are never released.** Textures go from 292 to 785 across six zones (PERF-03).</li><li>**Medium triples shader programs.** 36 at Low become 108 at Medium.</li><li>**32 `Math.random` calls in `Game.ts`.** A seeded RNG (T-00) is needed before refactors.</li><li>**Material counts corrected.**</li></ul> |

## 2. The ten improvements that matter most to players

1. **Hits that match the blade** (CB-01). A visible miss will never land.
2. **Weapons that feel different** (CB-02). Sword, mace and spear get their own timing, reach and stagger.
3. **Poise, parry and riposte** (CB-03, CB-04). Fights get a rhythm you can learn.
4. **A real final boss** (BS-01). The Grave King gets a court, braziers, a mass call broken by names, and a duel.
5. **No forced grinding on the main path** (CP-08, EC-07).
6. **A correct ending** (CP-02 now, CP-01 after D17).
7. **Smooth on phones** (P0-12, G-13, PERF-03). This means getting inside the draw-call and triangle budgets and keeping memory flat across long sessions.
8. **Better light and materials** (G-01, G-02, G-03/G-04), added only once there is budget for them.
9. **Fair co-op** (MP-01..15, MP-30..34). This covers personal rewards, validated revive, encounter scaling and no leeching.
10. **A HUD that doesn't overlap on phones** (U-20) and objectives that say why (U-21).

## 3. Exact order

Order follows the backlog stage map (Part A.2). In summary:

| Stage | Tasks (in order) |
| --- | --- |
| **Stage 0** | BENCH-01 → BENCH-02 · P0-04, P0-05, P0-07, P0-06, P0-08 · **E2E-02** · P0-11 · T-00 · MP-T0 → MP-T1, MP-T3 · E2E-01 → E2E-03 · EC-00 · CP-02, CP-06, CP-08 · P0-03a (P0-03b needs D3) |
| **Stage 1** | T-01, T-02 → N-00 → N-02 → CB-01 → CB-02 → CB-03 → CB-04 → CB-05 → GX-01 → CB-06 → CB-07 → **CB-08 feel gate**, with MP-01..03 in parallel |
| **Stage 2** | P0-12 → G-13 → PERF-03 → G-01 → G-02 → G-03/G-04 → terrain and grass; N-01; art as D4/D5 allow, with MP-04..08 and MP-10a..e in parallel |
| **Stage 3** | EN-01..03; BS-00 → BS-01 → BS-02..05; CB-09..16, with MP-11..15 and MP-30..34 |
| **Stage 4** | Campaign, regions, economy, exploration; MP-10f (owner rollout) |
| **Stage 5** | UI, audio, cinematics, effects, co-op campaign, endgame; MP-20..24, MP-50/51 |
| **Stage 6** | Full verification → **game-complete gate** |

## 4. First ten tasks for Devin

These need no owner decision. Each has a full card in the backlog, Part A.3.

1. **BENCH-01.** Benchmark and screenshot harness. Reproduce this session's Low baseline within ±2%, then measure Medium and High at all four viewports on hardware with a GPU.
2. **P0-07.** CI on `devin/**` and `feature/**`.
3. **P0-04.** Asset register and third-party notices. Mark "provenance: ask owner" wherever the source can't be established.
4. **P0-05.** Self-host the fonts.
5. **P0-06.** Smoke test in CI.
6. **E2E-02.** Capture save fixtures from today's build. **Do this before any gameplay, quest, item or SQL change.**
7. **P0-11.** Save-compatibility tests.
8. **T-00.** Seeded RNG.
9. **MP-T0 / MP-T1.** Multi-client harness and baseline on the local realm.
10. **BENCH-02, then CP-02 and CP-08.**

## 5. Blocked tasks (waiting on unapproved decisions)

| Decision | Blocks | Continue meanwhile |
| --- | --- | --- |
| D3 branches | P0-03b, P0-03c | Work on feature branches based on `devin/veyrmarch-overhaul` |
| D4 / D5 art direction and budget | A-01..A-03, A-05..A-08, G-14 | Placeholders on the KayKit rig; all code |
| D6 devices | P0-09, device PF runs, Stage 2 performance exit, gate item 6 | Counts-based optimisation |
| D7 error reporting | P0-10 | — |
| D8 identity | MP-04 onward | MP-T*, MP-01..03 |
| D9 Supabase plan | MP-T2 test project, release gate | Local realm |
| D10 host | Public matchmaking | Private-world co-op |
| D11 co-op numbers | Final values (MP-51) | MP-30..34 with Config A as data |
| D13 HP | MP-06 | — |
| D14 Chapter II scope | MP-10f scope | MP-10a..e |
| D15, D18 canon | Specific dialogue and ending lines in BS-01, BS-03, BS-04, CP-05 | All mechanics, using existing text |
| D16 campaign order | CP-04 | Other CP tasks |
| D17 ending and telemetry | CP-01, E2E-08 | CP-02 interim text |
| D19 cuts | EC-01, EC-02, errand and status-effect cuts | — |
| D1 Disciplines | R-01, R-02 | Stages 0–3 |
| D2 platform | P0-01 wording | Everything (web either way) |

## 6. External costs (none committed; nothing has been spent)

| Item | Decision | Nature | Amount |
| --- | --- | --- | --- |
| Player base mesh and rig commission | D5 | One-off | **Not quoted.** Get quotes from the briefs in graphics spec §7 |
| Four boss models | D5 | One-off, after their mechanics are playable | Not quoted |
| Reference devices (5) | D6 | Purchase or loan | Not quoted. Borrowing is acceptable |
| Supabase Pro (production) | D9 | Monthly | Check Supabase's current pricing page at decision time |
| Separate Supabase test project | D9 | Free tier | £0 if it stays within the free limits |
| Error reporting | D7 | Free tier recommended | £0 at the expected volume; confirm the limits |
| Stage C host | D10 | Monthly | Unknown until the MP-30S cost study |
| Human playtesters | CB-08, E2E-07, MP-51 | Time | Charlie plus at least two others per milestone |
| CC0 assets (KayKit, Quaternius, Poly Haven, ambientCG) | — | Free | £0. Licences must be recorded in P0-04 |

## 7. Game-complete gate

The full gate is in the backlog, Part D. In short, the game is complete only when all of the following hold, each backed by a filed report:

- Stages 0–5 are merged.
- The multiplayer release gate is met.
- The bot plays the campaign start to finish without a level lock.
- The combat feel gate and every boss's tests pass, solo and in co-op.
- Every benchmark view is within budget at every viewport.
- Every reference device passes the performance tests on real hardware.
- Every save fixture loads.
- Human runs by at least three people are filed.
- Accessibility and controls tests pass.
- The asset register is complete.
- No P0 or P1 known issue remains open.

## 8. What V4 did not do

- **High-tier benchmark and other viewports.** These were not measured: the High run, and the 390×844 and 1920×1080 viewports, did not complete under SwiftShader.
- **Frame times.** None was measured on any device.
- **Multiplayer.** No live multiplayer session was run.
- **Implementation.** No task in any document is implemented. All designs are proposals.
- **Decisions.** No owner decision was assumed.

## 9. Documents

| Document | Use it for |
| --- | --- |
| `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` | Strategy, budgets (§8.3), stages (§10.0), decision register (§11), corrections (§13) |
| `Docs/programme/TRANSFORMATION_BACKLOG.md` | Every task: cards (A), rows (B), gate (D), ID history (E), V1–V3 history (C) |
| `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md` | How to work, authority, when to stop |
| `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` | Graphics specification, asset briefs, benchmark procedure |
| `Docs/perf/BENCH_BASELINE_2026-11-29.md` | Measured renderer counts |
| `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md` | Player journey; §13 movement, combat, enemy and boss specs |
| `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` | Quests, progression simulation (§5.1), quest data contract (§10) |
| `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md` | System scores; V4 re-verification (§10) |
| `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` | Trust model, stages, co-op, authority matrix (§12) |
| `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` | Multiplayer scenarios and security assertions |
| `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` | Campaign and V4 test sets |
| `Docs/programme/REUSABLE_CODE_RESEARCH.md` | Libraries and assets, with licences |
