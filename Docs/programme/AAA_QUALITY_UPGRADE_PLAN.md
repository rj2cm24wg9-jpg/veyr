# Veyrmarch master transformation plan (V5, authoritative)

V5, 29 November 2026. It replaces V1–V4; the V4 text is in `Docs/programme/history/AAA_QUALITY_UPGRADE_PLAN_V4.md`. This is a planning document: nothing in it is implemented, and every owner decision in it is **unapproved** until `Docs/programme/DECISIONS.md` (created by P0-02) records otherwise.

## 0. Read this first: where each authoritative answer lives

| Question | Authoritative document |
| --- | --- |
| What to build, in what order, how to prove it | `Docs/programme/TRANSFORMATION_BACKLOG.md` (V5) |
| How Devin works | `Docs/programme/DEVIN_TRANSFORMATION_MANDATE.md` |
| Where to start | `Docs/programme/DEVIN_V5_HANDOVER.md` |
| Movement, controls, combat, enemies, bosses, story approval | `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md` §13 and §9A |
| Quests, XP simulation, rewards, economy, save mapping | `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` §5.1 and §10; the simulator in `Docs/design/sim/` |
| Visual direction, rendering, budgets per pass, materials, animation, assets | `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` |
| How anything is measured | `Docs/perf/README.md`; baselines in `Docs/perf/` |
| Multiplayer trust, scaling, rewards, revive, release plan | `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` §13 (wins over §12) |
| Tests | `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md`, `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` |
| System scores and evidence | `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md` §11 |
| What changed in V5 and what is still unresolved | `Docs/programme/V5_PACKAGE_CONSISTENCY_REPORT.md` |
| Canon (approved story) | `Docs/design/MASTER_GAME_DESIGN_BIBLE.md`, `Docs/art/ART_DIRECTION_BIBLE.md` |

Anything under `Docs/programme/history/` is history and is never work.

## 1. Where the game stands (verified 29 November 2026)

| Item | State | Evidence |
| --- | --- | --- |
| Production | `dpl_3ByAL6yFN85Dz34oVKUksU7Qd4pN`, commit `eb6ca56`, branch `devin/veyrmarch-overhaul` | Vercel API |
| `main` | `fac5197`, which fast-forwards into the production commit | git |
| PR #1 | Open, head `eb6ca56`, not merged | GitHub API |
| Build and tests | `tsc` clean; `npm test` 80 of 80 pass; `npm run build` succeeds | Run in this session |
| CI | `.github/workflows/ci.yml` triggers on pushes to `main`, `claude/**`, `slice/**` and on PRs. **Not on `devin/**`** | File |
| Stack | React 19, TypeScript, Vite 6, three.js 0.186. Supabase realms (`vm_*` SQL) with PGlite for single player. A client zone runner | Code |
| Rendering | <ul><li>Mostly Lambert and Phong (56 / 15 / 13 / 24 constructions).</li><li>Foliage chunk-merged (`ChunkBatch`).</li><li>Numeric shader cache keys.</li><li>No IBL, LOD or KTX2.</li><li>Skinned culling off.</li><li>No zone disposal.</li></ul> | Graphics spec §0 |
| Measured cost | Hearthfen square at Low: 254 calls / 779k triangles / 36 programs (HEADLESS, traversal run). Medium counts suspect. No device times | `Docs/perf/BENCH_BASELINE_2026-11-29.md` |
| Movement | Run 4.2, sprint 6.4 m/s; roll 0.46 s, 20 stamina; server bound 9.5 m/s | Gameplay design §13.1 |
| Combat | A one-instant arc test; one chain scaled per family | Gameplay design §13.4 |
| Bosses | Cookie, Boe and Finlay are bespoke. The Grave King is a recoloured `Finlay` | Code |
| Progression | Main-path players who kill half the foes are 1,438 XP short of `q_wasteland`'s hard gate | Quest map §5.1 |
| Multiplayer | <ul><li>Server-priced boss damage.</li><li>Client-trusted health, foes and revive.</li><li>Normal-foe XP goes to the last hitter only.</li><li>Chapter II off online (the reason is an unverified hypothesis).</li></ul> | MP design §13 |

## 2. What the player must notice when V5 is done

| Area | Must feel | Delivered by (backlog) |
| --- | --- | --- |
| Character | A recognisable, well-made hero whose gear visibly changes them; varied, memorable NPCs | A-01..A-03 (D4, D5), A-24, N-01, N-03 |
| World | Nine regions that each look deliberately designed, lit and atmospheric, and attractive on Low | G-01..G-04, G-10..G-12b, A-20..A-23, EX-01 |
| Movement | Responsive starts and stops, a walk, committed attacks, natural animation | GX-01, N-01, IN-01 |
| Combat | Weighty and fair; blades hit where they look; weapons play differently; parry pays | CB-00..CB-16, CB-08 gate |
| Enemies | Readable roles and tells, perception, group tactics without unfairness | EN-01..EN-03, I-01, I-02 |
| Bosses | Four distinct fights that each teach something, with a new Grave King | BS-00..BS-05 |
| Exploration | Places worth finding, each with a reward that matters | EX-01..EX-03, R-04 |
| Progression | No grinding; levels, Marks and uniques that matter | CP-08, R-01, EC-02..EC-05 |
| Story | A proper opening, middle and ending using approved canon; proposals optional | CP-01..CP-10, gameplay design §9A |
| Multiplayer | Fun with friends, technically honest, fair rewards | MP-01..MP-51, CO-* |
| Polish | No overlaps on phones; controls that work on every device; sound that carries information | U-*, AU-*, F-*, C-* |

## 3. Strategy (what V5 changes and why)

1. **Measure before changing; fix fixtures before changing data.**
   - Stage 0 makes every later claim checkable: the per-pass benchmark, save fixtures, a seeded RNG and the campaign simulator in CI.
2. **Combat before content, with one contract.**
   - CB-00 defines the timing source and the hit, attack and moveset types once.
   - Hits, trails, sounds, footsteps and multiplayer validation all read the same markers, so a weapon cannot visibly hit outside its window.
3. **Budget recovery before new rendering.**
   - The world is 2–3× over the Low budget.
   - V5 found that foliage is already batched, so the cuts target buildings, props and actors (G-13), LOD on forest chunks (G-12a), shader-key hygiene (PERF-04) and zone disposal (PERF-03).
   - Only then come IBL, PBR, shadows and post. The budgets are split per pass, so shadows and post are planned inside them rather than on top.
4. **Low is designed, not subtracted** (graphics spec §4.5).
5. **Fewer, better systems.** Six weapon families are built only after the three-family MVP passes a human feel gate. EC-07 is withdrawn because the simulation shows it changes no gate.
6. **No unapproved canon in any default.**
   - Every story element is classified as approved, shipped or proposal (gameplay design §9A).
   - Proposals sit behind flags, and the default fight or quest is complete without them.
   - The Grave King's naming pay-off is approved canon (bible §22.5). Its spoken lines and dais-naming are not.
7. **Multiplayer is honest.**
   - Stages A and B reduce cheating but are not cheat-proof.
   - Private worlds only until Stage C.
   - Every change is tested at party sizes 1–4, with solo as the control.
8. **No rewrite.** The web stack stays (D2). `Game.ts` is reduced by behaviour-identical extraction (T-01, T-02, IN-01) proven with seeded logs.

## 4. Performance and evidence standards

**Evidence labels.** Every figure is labelled SIM, HEADLESS, DESKTOP or DEVICE (`Docs/perf/README.md` §1). Headless times are never evidence of device performance.

**Budgets.** Draw calls, triangles, programs and textures, split per pass and per tier, are in the graphics spec §4.3:

| Tier | Total draw calls | Main-pass triangles |
| --- | --- | --- |
| Low | 120 | 250k |
| Medium | 180 | 450k |
| High | 400 | 1.5M |

They are not weakened. If BENCH-02 shows a floor above a target, the evidence goes to the owner (D21 for the Medium shadow fallback).

**Frame, memory and load budgets** (DEVICE only):

| Budget | Phone Low | Phone Medium | Desktop High |
| --- | --- | --- | --- |
| Frame time (30 fps cap on phones, 60 on desktop) | p50 ≤ 30 ms, **p95 ≤ 33.3 ms**, p99 ≤ 50 ms; < 1% of frames over 50 ms | Same | p50 ≤ 14 ms, **p95 ≤ 16.7 ms**, p99 ≤ 25 ms |
| Texture memory | ≤ 96 MB | ≤ 160 MB | ≤ 512 MB |
| JS heap after 30 min | ≤ 250 MB, growth ≤ 10% | ≤ 300 MB | ≤ 600 MB |
| Download before the title is interactive | ≤ 600 kB gzip | Same | Same |
| First playable (4G, cold cache) | ≤ 20 s | ≤ 20 s | ≤ 10 s |
| Zone switch | ≤ 3 s | ≤ 3 s | ≤ 1.5 s |
| Thermal | 30 min traversal (README §6): no crash; last-5-min p95 within 20% of the first 5 | Same | — |

**Reference devices** (D6), to buy or borrow:

- an iPhone 12-class phone with Safari;
- a current iPhone;
- a mid-range 2023 Android with Chrome (Snapdragon 6-series class);
- an integrated-GPU laptop;
- a discrete-GPU desktop.

**Tiers.** Low, Medium and High ship. Ultra is optional and built last (G-17); the gate never depends on it.

## 5. Stage sequence

The detailed entry and exit criteria, lanes and task order are in the backlog Part A.2. That is the single source; the summary here follows the owner's priority order.

| Stage | Covers (priority order) | Key exit evidence |
| --- | --- | --- |
| 0 | Repository verification and safety; benchmark foundations; save fixtures | Baseline + attribution filed; fixtures committed; CI on agent branches; CP-08 merged |
| 1 | Core movement, input and combat | CB-08 human feel gate passed; CT tests green |
| 2 | Resource management and rendering foundations; character and animation | Every view inside its Low per-pass budget in counts; device times when D6 allows |
| 3 | Enemy AI and boss encounters | Every boss passes its tests at n = 1–4 |
| 4 | World and campaign; progression and endgame | Bot completes the campaign without a level lock |
| 5 | Interface, audio and presentation; co-op content and sync | UI, controls, audio and accessibility tests green; MP-51 sessions |
| 6 | Complete multiplayer verification; full human and real-device testing | Game-complete gate (backlog Part C) |

**Parallel lanes.** QA, GP, RN, SV, UI and ART run in parallel with the file-ownership rules in backlog A.3. No unapproved purchase or canon decision blocks unrelated work: each decision row below lists what continues.

## 6. Decision register (D1–D21) — all unapproved

No recommendation below is approval. These items need the owner's explicit written approval in `DECISIONS.md` before any task that depends on them starts:

- new canon or lore (D15–D18);
- paid commissions (D5);
- device purchases (D6);
- significant architectural changes (D2, D8, D10);
- production database changes (MP-10f under D14);
- public matchmaking (D10);
- telemetry (D17);
- production branch changes (D3);
- new recurring service costs (D7, D9, D10).

**Silence is not approval.**

| ID | Question | Options | Recommendation | Advantages / disadvantages | Blocks | Continues without it |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | How do Marks and Talents fit together? | (a) keep both; (b) remove Talents; (c) evidence-gated Disciplines | (c) | + one identity layer, levels matter; − migration of existing picks | R-01, R-02, EG-03, MP-35, MP-40 | All of Stages 0–3 |
| D2 | Which platform is production? | Web / Unity / hybrid | Web; freeze Unity; re-evaluate after the gate (Q-07 deferred) | + no rewrite; − ceiling on very high-end visuals | P0-01 wording | Everything |
| D3 | Should `main` become the production branch? | (a) merge PR #1 (fast-forward), switch Vercel to `main`; (b) keep deploying from the Devin branch | (a) after P0-03a evidence | + reviewable history; − an owner action in Vercel | P0-03b, P0-03c | All other tasks (feature branches off `devin/veyrmarch-overhaul`) |
| D4 | What art direction for characters? | (a) KayKit proportions; (b) custom stylised-real base | (b) for the player and named NPCs; KayKit for crowds | + identity; − cost and a rig migration | A-01..A-03 | N-00..N-03, CB-*, A-24 (variety on KayKit) |
| D5 | What art budget? | £0 / modest commissions / an outsourced team | Modest: the player base and rig first; boss models only after their mechanics are playable | + biggest visible gain per pound; − real money, unquoted | A-02, A-03, A-04..A-08 | Every route-D asset (graphics spec §7.1); all bosses with placeholders |
| D6 | Reference devices? | Buy / borrow / none | Borrow or buy the five in §4 | + the only valid performance evidence; − cost | P0-09, Q-02, Stage 2 device exit, gate item 7 | All counts-based optimisation |
| D7 | Error reporting? | A hosted free tier / self-hosted / none | A hosted free tier, no personal data, opt-out | + crash visibility; − a third-party processor (privacy note) | P0-10, Q-06 | Everything else |
| D8 | Realtime identity? | Anonymous sign-in / minted JWT / stay public | Spike, then one of the first two; never stay public | + private channels; − auth-migration risk | MP-04 onward (Stage A identity) | MP-T*, MP-01..MP-03, MP-05 |
| D9 | Supabase plan and a test project? | Free / Pro; a separate test project | A free test project now; Pro before more than one simultaneous four-player world | + quota headroom; − monthly cost | MP-T2, MP-10e, MP-T4, MP-T5, E2E-05 | Local realm tests |
| D10 | An authoritative host (Stage C)? | Durable Objects / a Node service / none yet | None yet; decide after MP-30S | + no cost before need; − client-runner limits stay | MP-30S, public matchmaking (R3) | All private-world co-op |
| D11 | Which co-op numbers? | Config A (hp 1.0/2.0/3.1/4.3, dmg 1.0/1.10/1.20/1.30) / Config B (hp 1.0/1.8/2.6/3.4) | Config A as default data; test both in MP-51 | + measured choice; − two playtest rounds | Final values in MP-51; MP-12 split weights | MP-30..MP-34 on Config A |
| D12 | Revive rules? | MP design §6.1 table / variations | Approve as starting data | + clear rules; − tuning later | MP-14 final values | MP-14 with the table as data |
| D13 | How is health persisted? | Full reset / bounded persistence | Bounded persistence | + no free heals; − more server code | MP-06 | Everything else |
| D14 | Chapter II online scope? | Ship without naming / wait for naming online | Ship Chapter II behind the flag; naming online before Act IV online | + earlier Chapter II; − two rollouts | MP-10d scope, MP-10f | MP-10a..MP-10c |
| D15 | Finlay vs Finster (canon)? | P1 Finlay *is* Finster / rename / keep both | P1 | + reconciles the bible and the game; − new lore | BS-04 ending text; Tanic's "captain" line | BS-04 mechanics; the shipped kneel ending |
| D16 | Campaign order? | Accept the shipped order / restore the bible's | Accept the shipped order | + no main-path rewrite; − divergence from the bible recorded | CP-04 | Other CP tasks |
| D17 | Epilogue and telemetry? | Approve the campaign §8 ending; approve opt-in telemetry | Approve the epilogue's approved elements now; proposals case by case; telemetry opt-in | + a real ending; measured balance; − privacy review | CP-01, E2E-08 | CP-02 interim text, all combat and bosses |
| D18 | Canon proposals P2–P5? | Approve or reject each | Owner's call; none is needed for mechanics | + a richer story; − new lore | BS-06, CP-05/CP-07 proposal lines, EG-02 Wardens' Rest, BS-03 ending | All mechanics; defaults use approved or shipped text |
| D19 | Cuts and simplifications? | Bounties → Hunts, errands cut, the Iron Pick off sale, no free jump, three status effects | Approve | + less, better content; − removes features some players use | EC-01, EX-02, GX-01b, errand and status cuts | Everything else |
| D20 | **New:** the default gamepad layout? | (a) the V5 layout: A interact, B roll, RT heavy, X swap, with "Classic" as an option; (b) keep today's layout as the default with V5 as an option | (a), with a one-time change card | + no button does two jobs, and heavy is distinct; − returning pad players relearn two buttons | IN-01's default pad layout only | IN-01 everything else (keyboard, mouse, touch, rebinding) |
| D21 | **New:** if the Medium shadow pass cannot fit 55 calls after the budget recovery, what then? | (a) a 25 m shadow distance; (b) one cascade; (c) blob shadows + actor-only shadows; (d) raise the Medium budget | Choose among (a)–(c) on the BENCH-02 evidence; never (d) without a real-device measurement | + budgets stay meaningful; − less shadow detail on Medium | G-03's Medium configuration | All other rendering |

## 7. Risks and dependencies

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| The live database differs from the repository | Medium | High | Read-only inventory (MP-10a); a rehearsal on a copy (MP-10e); a backup and a capability flag |
| Realtime quota with several worlds | High on Free | Disconnects | MP-24, MP-22, D9 |
| The auth migration breaks device keys | Medium | High | Link, never re-key; fixture test with old keys |
| Co-op mechanics worsen solo | Medium | High | Gated on `n_locked ≥ 2`; MPT-26 solo identical; the 1–4 rule |
| SwiftShader too slow for four browsers in CI | High | Medium | Render-light test mode; nightly for long runs |
| Medium/High counts mis-measured again | Medium | High | BENCH-01 per-pass method with a validation scene |
| A combat rebuild makes the game worse first | Medium | High | Flags; the CB-08 human gate before Stage 3 |
| Quest rewrites strand saves | Medium | High | E2E-02 before any data change; Test B on every PR |
| Disposal frees shared textures | Medium | Medium | Owner tags; the `shared` count check in PERF-03 |
| The pad remap annoys returning players | Medium | Low | D20; "Classic controls"; the one-time card |
| Art budget not approved | Medium | Medium | Route-D assets first; KayKit fallbacks; nothing blocked |
| No reference phones | Medium | High | D6; no frame-time claim without them; the gate cannot pass |
| Canon proposals rejected late | Low | Low | Proposals behind flags with complete defaults (§9A, RT-10) |
| Scope creep | High | High | The game-complete gate is the scope; P3 deferred |

**Critical path.**

1. BENCH-01 → BENCH-02 → P0-12/PERF-03/PERF-04/G-13/G-12a → G-01 → G-02 → G-03.
2. T-00 → T-02 → CB-00 → N-02 → CB-01 → … → CB-08 → BS-00 → BS-01.
3. MP-T0 → MP-01..MP-03 → MP-11/MP-12 → MP-30 → MP-31..MP-34 → MP-50/MP-51 → MP-T5.
4. MP-10a → MP-10b..MP-10e → MP-10f (Chapter II online).

## 8. Corrections across all revisions (latest first)

| Topic | Earlier | Now (V5) | Evidence |
| --- | --- | --- | --- |
| `q_wasteland` shortfall | "263 XP short" on the main path (V4) | +37 with every foe once; V4 omitted the required `q_oath`. −760 at 75% of foes, −1,438 at 50% | `Docs/design/sim/` |
| EC-07 | "Smooths Act IV" | Withdrawn: changes no gate | Same |
| Boss levels | L5/L10/L14/L20 | Fight-start levels L3/L8/L11/L16 (typical) | Same |
| Movement | "Walk 2.2 / run 5.2 / sprint 7.0" (graphics spec); "cap 7" | Run 4.2, sprint 6.4, walk band 1.6 (new); `cap` unused | Gameplay design §13.1 |
| Roll cost | 9 stamina | 20 stamina | `Game.ts` |
| Controls | Q/E double-bound, J journal, LMB/RMB attacks, 0.08 dead zone | V5 action map; no conflicts (CL-07) | Gameplay design §13.2 |
| Medium counts | Same as Low | Unreliable method; re-measure per pass | `Docs/perf/README.md` §3 |
| G-13 scope | Instance foliage | Foliage already batched; target buildings, props, actors; LOD forests | Graphics spec §4.6 |
| Shader programs | "Material unification fixes it" | Numeric `customProgramCacheKey`s are a direct source; PERF-04 | Graphics spec §0 |
| Benchmark | Six views, one traversal session | Twelve views; cold, warm, traversal and disposal runs; per pass | `Docs/perf/README.md` |
| Grave King lore | "Naming mechanic needs D18" | The roll, hesitation, three phases and naming→fewer adds are approved (bible §22.5); spoken lines and dais naming need D18 | Gameplay design §9A |
| Co-op XP | Not stated | Normal-foe XP to the last hitter only | MP design §13.1 |
| Chapter II online | "The live DB lacks the schema" | An unverified hypothesis from a code comment; a read-only checklist | MP design §13.6 |
| Material counts (V4) | 71/16/21/30 | 56/15/13/24 constructions | grep |
| Renderer baseline (V4) | Two numbers for "the same scene" | Two different scenes | Baseline file |
| Grave King (V4) | "A re-skin" | Constructs `new Finlay(...)` | `graveking.ts` |

## 9. Change log

- 29 Nov 2026, V1–V3: audits, multiplayer, gameplay (see history).
- 29 Nov 2026, V4: stage order, task cards, decision register, benchmark baseline.
- 29 Nov 2026, V5:
  - This plan was rewritten as the single strategy with an authority map.
  - Decisions D20 and D21 were added.
  - The budgets were split per pass.
  - The backlog was regenerated from checked data, with all V4 tables moved to history.
  - The simulator was made reproducible.
  - Story approval classification was added.
  - New: the controls map, the benchmark package, the MP honesty table and release plan, the V5 handover and the consistency report.
