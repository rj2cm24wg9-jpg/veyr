# V5 package consistency report

29 November 2026. Covers the V5 planning package on branch `docs/aaa-upgrade-plan`, built against production `eb6ca56`.

## 1. Source of truth: what was inspected and what is authoritative

**The supplied archive** (`Veymarch_plan__4.zip`):

- 13 loose Markdown files;
- `Veyrmarch_plan_v4.zip` and `Veyrmarch_plan_v3.zip`;
- patches 0001–0004;
- a Git bundle;
- the benchmark baseline and its script;
- `DEVELOPMENT_LOG.md`.

| Finding | Evidence | Consequence |
| --- | --- | --- |
| The nested V4 zip is byte-identical to the V4 delivery, and its documents are byte-identical to commit `8444c3b` on `docs/aaa-upgrade-plan` | `cmp` of every file | The repository branch is the V4 source of truth |
| The **loose** outer files are older drafts | Each matches commit `7acb8e0`, `ae1c018` or `c6eec6c`, or an intermediate V4 draft (`ASSET_AND_GRAPHICS_PIPELINE.md`) | Not used |
| The Git bundle requires a base commit | `git bundle verify`: it needs the `devin/veyrmarch-overhaul` history | It is not a standalone copy of the game. The game source was inspected from the real repository |

**The repository was inspected directly.**

- `git fetch`: all branches. `devin/veyrmarch-overhaul` = `eb6ca56`; `main` = `fac5197`. `claude/lucid-rubin-95ao1j` is an old ancestor, fully contained.
- GitHub API: PR #1 is open, head `eb6ca56`.
- Vercel API: production is `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN` @ `eb6ca56`.
- Checks run: `tsc --noEmit` clean; `npm test` 80/80 pass; `npm run build` OK.

**Authoritative V5 documents** (everything else in `Docs/programme/history/` is history):

| Document | Location |
| --- | --- |
| Master plan | `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` |
| Backlog | `Docs/programme/TRANSFORMATION_BACKLOG.md` |
| Mandate | `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md` |
| Handover | `Docs/programme/DEVIN_V5_HANDOVER.md` |
| Graphics specification | `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` |
| Gameplay and campaign | `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md` |
| Quests and progression | `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md`, `Docs/design/sim/` |
| Multiplayer | `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` |
| Tests | `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md`, `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` |
| Audit | `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md` |
| Benchmark package | `Docs/perf/README.md`, `Docs/perf/BENCH_BASELINE_2026-11-29.md`, `Docs/perf/bench-reference-2026-11-29.mjs` |
| Library research | `Docs/programme/REUSABLE_CODE_RESEARCH.md` (V3 content; IDs updated) |

**Moved to history:**

- `history/AAA_QUALITY_UPGRADE_PLAN_V4.md`
- `history/TRANSFORMATION_BACKLOG_V4.md`
- `history/DEVIN_V4_HANDOVER.md`

**Older programme files that still exist and are not part of V5:**

- `GAME_DIRECTION.md`
- `CLAUDE_IMPLEMENTATION_PROGRAMME.md`
- `OVERHAUL_NOTES.md`
- root-level `PROJECT_AUDIT.md`
- `TECHNICAL_DEBT.md` TD-010

These predate the programme. They are context only. P0-01 marks them superseded once D2 is decided.

**Referenced but not yet existing** (created by the tasks named):

| File | Created by |
| --- | --- |
| `Docs/programme/DECISIONS.md` | P0-02 |
| `THIRD_PARTY_NOTICES.md` | P0-04 |
| `Docs/art/ASSET_REGISTER.csv` | P0-04 |
| `Docs/ops/RELEASE_CHECKLIST.md` | Q-01 |
| `Docs/perf/DEVICE_PROTOCOL.md` | P0-09 |
| `Docs/art/SKELETON_SPEC.md` | A-01 |
| `data/bossTables.ts` | BS-00 |

## 2. Red-team review of V4 (major recommendations)

Verdict key:

| Key | Meaning |
| --- | --- |
| **R** | Correct and ready |
| **U** | Correct but under-specified |
| **Q** | Technically questionable |
| **X** | Too expensive for the benefit |
| **A** | Too ambitious for the architecture |
| **P** | A performance or compatibility risk |
| **N** | Unnecessary |
| **C** | Conflicts with another document |
| **B** | Blocked by a decision |
| **T** | Missing a test |

| V4 recommendation | Verdict | Consequence if left | V5 fix |
| --- | --- | --- | --- |
| Stage 0–6 structure | R | — | Kept. Added entry criteria, lanes and file ownership |
| BENCH: six views, single session | Q, T | Medium counts unreliable; textures and programs mix zones; no disposal test | Per-pass method with a validation scene; cold, warm, traversal and disposal runs; twelve views; evidence labels (`Docs/perf/README.md`) |
| Budgets 120 / 250k, with shadows and post on top | Q, P | Shadows and post cannot fit, so the budgets would quietly be raised | Per-pass budgets; shadows a precondition of recovery; D21 fallback order; budgets not weakened |
| G-13 "instance and merge foliage" | Q | Effort aimed at already-batched foliage | Retargeted to buildings and props; G-12a LOD on chunk forests |
| G-02 fixes shader programs | U | Numeric cache keys keep multiplying programs | PERF-04 + "no number in a cache key" rule; program targets |
| Ultra in tables without a definition | C | Undefined work | Optional G-17, last; the gate never depends on it |
| Movement targets 2.2 / 5.2 / 7.0 (graphics spec) | C | Foot sliding, or a controller retuned to fit a stale document | One table from the code; animation blends at controller speeds; clip rates scaled |
| Roll "9 stamina", touch dead zone 0.08 | Q | Wrong tuning baseline | Corrected from code (20 stamina; 0.12) |
| Controls table | C, T | Q and E double-bound; J is both attack and journal; mouse bindings that don't exist | The full action map; CL-07 conflict test; D20 |
| CB-01..CB-08 combat MVP | R, U | Each consumer invents its own timing | CB-00 shared contract; DPS and stamina parity rules validated against real HP numbers |
| Boss tables as % of HP at L5/L10/L14/L20 | Q | Bosses tuned 2–4 levels too high, so they would be too hard on the real path | Fight-start levels from the simulation; current absolute damage recorded; per-phase tests |
| Grave King depending on naming "lore" | Q, B | Either blocked, or shipped with unapproved lines | The bible already approves the naming pay-off; spoken lines and dais naming flagged (BS-06); the default fight is complete |
| EC-07 Wasteland XP −20% | N | Lowers XP and changes no gate | Withdrawn |
| CP-08 soft gates | R, U | Recommended levels unset | Values 10 / 14 from the simulation |
| "263 XP short" | Q | Wrong diagnosis | Re-simulated: +37 / −760 / −1,438 by profile |
| MP trust model and authority matrix | R | — | Kept; §13.2 makes each outcome's status explicit per stage |
| MP-06 text in the backlog (HP reset) | C | Contradicted D13 | Bounded persistence everywhere |
| Normal-foe XP in co-op | T (missing) | Parties level slower than designed; no test | Documented; MP-12 split; PM-07 test |
| Chapter II "live DB lacks schema" | Q | Treated as fact | Labelled an unverified hypothesis; read-only checklist (MP §13.6) |
| Soak duration 2 h (V4 MP release text) vs 60 min (test spec) | C | Ambiguous gate | 60 min everywhere (test spec authoritative) |
| Backlog Parts A/B/C overlap | C | Two definitions of the same task | One generated backlog; V4 tables moved to history; retired IDs mapped |
| Six weapon families | X until proven | Content built on unproven combat | MVP three families, gate, then CB-09..CB-16 |
| 15 asset briefs | U, B | Everything appeared blocked on budget | Routes D/P/C; 8 route-D assets need no spending and cover the whole visible world |

## 3. Contradictions fixed

| # | Contradiction | Resolution | Where |
| --- | --- | --- | --- |
| 1 | Animation speeds 2.2 / 5.2 / 7.0 against code 4.2 / 6.4, and "cap 7" | Controller values from the code; nodes idle / walk 1.6 / run 4.2 / sprint 6.4; `cap` dead | Gameplay §13.1, graphics §5.4 |
| 2 | Q and E double-bound; J clash; mouse bindings | V5 action map | Gameplay §13.2 |
| 3 | Benchmark: six vs ten scenes; Ultra; Medium counts | Twelve views, three tiers + optional Ultra, per-pass method | `Docs/perf/README.md` |
| 4 | Resource growth vs fresh counts | Run types and owner tags; PERF-03 acceptance | README §5 |
| 5 | XP shortfall and EC-07 | Re-simulated; EC-07 withdrawn; CP-08 values | Quest map §5.1 |
| 6 | Boss levels | Fight-start levels | Gameplay §13.6 |
| 7 | Grave King lore | Approved vs proposal classified | Gameplay §9A, §13.6 |
| 8 | MP-06 reset vs bounded | Bounded | Backlog, MP design |
| 9 | Soak length | 60 min | All |
| 10 | Tell minimum 300 ms vs 0.35 s | 0.35 s | Gameplay §13.5 |
| 11 | Thermal 20 vs 30 min | 30 min | Plan §4, README §6, PF-04 |
| 12 | Program target "≤ 12 world" vs §4.3 | §4.3 targets | Graphics spec |
| 13 | Stage order in plan, mandate and handover | One source (backlog A.2); the others point to it | All |
| 14 | Old IDs (K-*, I-03..I-06, E-01..E-03, GX-02, G-12, EC-06, R-03, P0-14, T-08) in active documents | Replaced by successors; mapping in backlog Part D | All |
| 15 | Decision blocks in plan vs cards | Reconciled by script (plan §6 vs backlog A.4) | Both |

## 4. Automated checks run on the package

The backlog generator checks:

| Check | Result |
| --- | --- |
| Active tasks | 239 (166 P0/P1) |
| Duplicate IDs | 0 |
| Missing dependencies | 0 |
| Cycles | 0 |
| A dependency in a later stage than its task | 0 |
| P0/P1 cards with an empty field | 0 |
| A cited file that neither exists at `eb6ca56` nor is created by a dependency | 0 |
| A file listed as "new" that already exists | 0 |

A cross-document scan checked that every task ID mentioned in an active document exists in the backlog, or is shown as retired or deferred where it appears. Generic sub-IDs such as `G-02a` are named in G-02's card.

**Simulator.** The simulator reproduced its results from a clean run (`diff` empty).

## 5. Issues that remain unresolved

1. **No real-device evidence exists** (D6). No frame-time budget can be passed or failed yet.
2. **Some benchmark counts are missing.**
   - Medium and High counts, the 390×844 and 1920×1080 viewports, and views 7–12 are unmeasured.
   - The V4 Medium numbers are unreliable.
3. **The causes of the draw-call and program excess are not yet attributed** (BENCH-02). §4.6 of the graphics spec is a reading of the code, not a measurement.
4. **The live database has never been inventoried.** The Chapter II hypothesis is untested.
5. **No live multiplayer session has been run.** MP-T1 will establish the baseline.
6. **All 21 decisions are open.** The pad layout (D20) and the Medium shadow fallback (D21) are new.
7. **Human judgements do not exist yet.** That covers feel, boss distinctness and the quality of the Low tier.
8. **The provenance of the 12 painted WebP images is unknown.** P0-04 must ask the owner.
9. **`REUSABLE_CODE_RESEARCH.md` was not re-researched in V5.** Its library versions and licences must be re-checked at the time of use (mandate §5).
