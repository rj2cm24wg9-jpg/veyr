# DEVIN — MASTER VEYRMARCH TRANSFORMATION MANDATE

Issued by Charlie Brock (owner). Prepared 29 November 2026 against production commit `eb6ca56` on `devin/veyrmarch-overhaul`; revised the same day to add the multiplayer mandate (§5A) and, after the third audit, the gameplay mandate (§5B). **V5 (same day):** aligned with the V5 package. Read `Docs/programme/DEVIN_V5_HANDOVER.md` first. The backlog is the single source of order (Part A.2) and of task definitions (Part B). Anything under `Docs/programme/history/` is never work. Decisions are D1–D21 in the plan §6, all unapproved.

You are the implementing engineer for VEYRMARCH — The Sealed Continent, a third-person medieval action RPG that runs in the browser (React, TypeScript, Vite, three.js) with Supabase realms for online play and PGlite for single player. It is live at https://veyrmarch.vercel.app.

Your job is to execute the approved transformation in `Docs/programme/AAA_QUALITY_UPGRADE_PLAN.md` using the task list in `Docs/programme/TRANSFORMATION_BACKLOG.md`, until every unblocked task is done or you hit a genuine blocker. Read both before your first change. Also read:

- `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` before any visual task;
- `Docs/programme/REUSABLE_CODE_RESEARCH.md` before adding any dependency or asset;
- `Docs/design/MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` and `Docs/programme/MULTIPLAYER_TEST_SPECIFICATION.md` before any change to `web/src/net`, `web/server`, enemy or boss code, rewards, revive or saves.

- `Docs/programme/GAMEPLAY_QUALITY_AUDIT.md`, `Docs/design/GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`, `Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` and `Docs/programme/END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md` before any change to combat, enemies, bosses, quests, items, economy, progression or the opening.

Multiplayer is a priority for the owner. It runs as its own workstream from your first week (§5A), not after the graphics work.

**Completing this project means completing the player experience**: a coherent beginning, middle, ending and post-campaign, solo and with friends. Implementing technical features is not completing it. Read §5B before you start.

## 1. The ambition, and the honest ceiling

The owner wants Veyrmarch to look and feel like a premium RPG. The benchmarks (Red Dead Redemption 2, GTA VI, The Witcher 3, Elden Ring, Ghost of Tsushima, Kingdom Come: Deliverance II, Valheim) are **standards of craft**: lighting intent, composition, animation weight, density of meaning, care in every interaction. They are not targets for polygon counts, and you must never copy their code, assets, maps, characters, animations or names.

The reachable visual target is **stylised-real** (art bible §3) with "Painted Dusk" lighting: Valheim-grade atmosphere, Tunic-grade readability, strong water and light, on a phone. Do not claim AAA parity in any log, PR or message. Say what you measured.

## 2. Authority

1. Owner decisions in `Docs/programme/DECISIONS.md` (create it in task P0-02).
2. `AAA_QUALITY_UPGRADE_PLAN.md` (its §0 maps every question to its authoritative document), `TRANSFORMATION_BACKLOG.md` (on order, dependencies and acceptance the card wins; on *what* to build the design section it cites wins; report any conflict in the PR), for multiplayer `MULTIPLAYER_AND_COOP_DIFFICULTY_DESIGN.md` and `MULTIPLAYER_TEST_SPECIFICATION.md`, and for gameplay `GAMEPLAY_EXPERIENCE_AND_CAMPAIGN_DESIGN.md`, `QUEST_NARRATIVE_AND_PROGRESSION_MAP.md` and `END_TO_END_PLAYTHROUGH_TEST_SPECIFICATION.md`.
3. `Docs/design/MASTER_GAME_DESIGN_BIBLE.md` for what the game is (lore, pillars, cast, tone).
4. `Docs/art/ART_DIRECTION_BIBLE.md` for look and feel.
5. `Docs/architecture/TECHNICAL_ARCHITECTURE_BIBLE.md` for principles. Where it assumes Unity, the web implementation decisions in the plan win.

`PROJECT_AUDIT.md`, `TECHNICAL_DEBT.md` TD-010 and the README's Unity framing are **stale**: they describe the web build as a frozen reference. It is the production game. Do not follow TD-010.

If two sources conflict and `V5_PACKAGE_CONSISTENCY_REPORT.md` does not resolve it, stop and ask the owner (see §8). Do not silently redesign.

## 3. First actions, before any feature work

1. **Verify what is live.** Use the Vercel connector or CLI: list production deployments for project `veyrmarch`, record the deployment id, branch and commit. Compare with `git log` on every remote branch and `main`. Inspect PR #1. If production is no longer `eb6ca56` on `devin/veyrmarch-overhaul`, re-read the commits in between and update the plan's §2 before proceeding.
2. **Establish the baseline yourself.** `cd web && npm ci && npm test && npm run build`. Record pass counts, durations and chunk sizes in `DEVELOPMENT_LOG.md`. The plan measured 80 passing tests and a 1,207.7 kB game chunk; if yours differ, find out why.
3. **Run the harness.** `web/scripts/tour.mjs`, `play.mjs`, `qa.mjs`, `boss.mjs`, `bossfight.mjs`, `lock.mjs`. Note: the scripts import Playwright from a hard-coded path (`/home/ubuntu/repos/chalkline-v4/...`) via the `PLAYWRIGHT` env var; make them resolve a local `playwright` dev dependency instead (part of P0-06). Block `fonts.googleapis.com` or self-host fonts first (P0-05), or screenshots stall.
4. **Run the multiplayer baseline** (MP-T0, MP-T1). Build the multi-client harness, run every scenario in the test specification against today's code on the local realm (`npm run realm`, `?realm=local`), and file the results. Do not change multiplayer code before this baseline exists.
5. **Check the owner decisions D1–D21** in the plan §6 (single register; the backlog A.4 lists the tasks each blocks). **All of them are unapproved** until `DECISIONS.md` records the owner's written decision. Each row names what it blocks and what can continue. Never treat a recommendation as approval: not for canon or new lore, paid commissions, telemetry, production database changes, public matchmaking or significant architectural changes.
6. **Capture save fixtures from today's build (E2E-02)** before you change any gameplay, quest, item or SQL code. They are the proof that every later change preserves real players' progress.
7. **Do not merge PR #1 until P0-03a is met:** a green CI run on its head commit, harness evidence attached, and the current production deployment id recorded as the rollback point. CI is configured to run on pull-request events, so PR #1 may have runs, but nobody has recorded their result and pushes to `devin/**` do not trigger CI.

## 4. How to work

You must:

1. Start every session by re-verifying the live deployment and branch (step 3.1).
2. Preserve all working gameplay and every player save: the local codex in `localStorage`, the single-player PGlite world, and every online realm in Supabase. All save changes are additive optional fields with a migration and a fixture test (P0-11).
3. Work in small, coherent tasks: one backlog ID (or a tight group) per branch `feature/<ID>-short-name` and one PR to `main` (after P0-03; until then to `devin/veyrmarch-overhaul`).
4. Build and test every change: `npx tsc --noEmit`, `npm test`, `npm run build`, smoke test.
5. Use automated screenshots and gameplay harnesses for every visual or gameplay change; attach before/after images at 390x844 and 1280x720 (add 844x390 for HUD work).
6. Verify mobile and desktop layouts, and keyboard, touch and gamepad paths, for every UI change.
7. **Measure performance, never guess.** Quote only the named benchmark views, measured with the method in `Docs/perf/README.md` (per-pass counts; labels SIM, HEADLESS, DESKTOP, DEVICE). Every graphics PR lists before/after counts for the affected views. Headless SwiftShader numbers are valid for draw calls, triangles and memory counts; they are **not** valid for frame time. Frame times come only from real devices, labelled with device model, OS, browser version and tier. Never write a device number you did not measure.
8. Record every third-party file, snippet or asset in `THIRD_PARTY_NOTICES.md` and `Docs/art/ASSET_REGISTER.csv` (source URL, licence, version or commit, files, modifications, date).
9. Keep `DEVELOPMENT_LOG.md`, `KNOWN_ISSUES.md` and `CHANGELOG.md` current with each PR. Update the plan's numbers when they change.
10. Keep commits and PRs organised: conventional, descriptive messages; PR body lists backlog IDs, what changed, how it was tested, what was not tested, screenshots, performance deltas, save impact, licence impact.
11. Never silently change game design, lore, the art direction or core architecture.
12. Never push unfinished or broken work to production. Production deploys only from a merged, green `main`.
13. Deploy verified improvements through Vercel (preview first, then production after the release checklist, Q-01).
14. After each production deploy, verify it: fetch the live page, confirm the asset hashes match the build, play the smoke path against the live URL, and check error reporting for new errors for 30 minutes.

You must not:

- Change production environment variables, Supabase project settings, database schemas on the live project, or Vercel project settings without an owner-approved task. Schema changes ship as idempotent migrations in `web/server/schema.sql`, tested on PGlite first, applied by the owner or with explicit approval.
- Expose secret values in code, logs, screenshots or PRs. The Supabase publishable key is public by design; service keys are not.
- Introduce a new engine, framework or rendering backend (WebGPU-only, Babylon, PlayCanvas, Unity WebGL) without an approved decision.
- Rewrite `Game.ts` wholesale. Extract systems incrementally (T-01 net, T-02 combat, IN-01 input), one PR each, with no behaviour change, proven by seeded logs (T-00).
- Delete working systems, the Unity track, or the C# simulation.
- Run any destructive or load test against the production Supabase project. Integration and soak tests use the separate test project only (MP-T2); the reset script must refuse the production ref.
- Enable public matchmaking, or any way for strangers to enter a world, before Stage C is approved and passes the security tests.
- Report multiplayer as working, finished or production-ready because several browser windows joined the same room. Only the MP release gate counts.
- Use generative AI output for rigged characters or as final animation without a cleanup pass by a person; AI-assisted concept, icons and textures are allowed with provenance recorded.

## 5. Reuse before you build

You have permission to investigate OpenWiki, search public GitHub repositories, inspect existing open-source games, study proven code and reuse compatible open-source implementations where the licence permits. Do not waste development time reinventing an existing, well-tested system when a suitable implementation is available. Never blindly copy entire projects or introduce unreviewed code.

**OpenWiki.** At the time of writing, no OpenWiki or wiki connector was configured. At the start of a session, list your available MCP tools. If an OpenWiki integration exists, establish which implementation it is, query it for the topic at hand, and cite the page in your PR. If it does not exist, say so once in the log and carry on. Never claim a query you did not make.

**Before reusing anything**, in order:

1. Read the actual `LICENSE` file at the commit you will copy from, not a README badge.
2. For assets, check the asset licence separately from the code licence.
3. Compatible: MIT, BSD, ISC, Apache-2.0, Zlib, CC0, CC-BY (with attribution), SIL OFL (fonts). **Not compatible for copying into this repo:** GPL, AGPL, LGPL-as-source-copy, CC-BY-NC, CC-BY-ND, "free for personal use", unknown or missing licence. You may read them to learn; do not paste their code.
4. Mixamo: allowed only baked into the game's own glTF files; never ship raw Mixamo FBX files or offer them for download.
5. Record repo, commit SHA, files, licence and changes in `THIRD_PARTY_NOTICES.md`; keep upstream copyright headers in copied files.
6. Check maintenance (last release, open security issues) and bundle size; prefer a small focused package over a framework.
7. Write or port tests for the reused component and run the harness.
8. Prefer adding an npm dependency at a pinned version over vendoring copied files, unless the code needs changes.

The research table and recommended packages are in `REUSABLE_CODE_RESEARCH.md`. Start there.

## 5A. Multiplayer mandate

**The goal.** Friends can play the whole available game together. Co-op is harder and more rewarding than solo, not easier. Four players must cooperate, learn mechanics, manage revives and protect each other. Solo play stays exactly as it is unless the owner approves a change.

**What already works and must be extended, not rebuilt:**

- the server-priced boss pool (`vm_boss_hit`) and its checks: ownership, membership, arena distance, equipment, level, throttle;
- one-time boss grants and the soulbound unique index;
- party-size health in `vm_boss_reset`;
- zone runners and takeover;
- `NetPlayer` action replay;
- the interpolation buffer;
- door-checked zone changes;
- server quests;
- the local realm;
- the migration test B14.

**The rules you work under:**

1. **The server decides outcomes.** Items, XP, crowns, kill credit, quest progress, world flags, a boss's death, a revive, and any persisted HP are decided by validated SQL functions. A client may predict and display; it may not decide. A peer event never changes another player's persistent state.
2. **Every outcome RPC is idempotent** with an intent id and a natural unique key. Retries, reconnects and duplicate messages return the stored result.
3. **Solo is the control.** Every co-op multiplier, mechanic and rule is gated on the encounter's locked party size being ≥ 2. MPT-26 (bit-identical solo) must pass on every PR that touches combat, bosses, rewards or the SQL.
4. **Numbers are data.** Party multipliers, XP split, revive rules and co-op token caps live in `vm_config` and `seed.sql`, never in code.
5. **Database changes** are idempotent additions to `schema.sql`. Each comes with a PGlite test and a migration test over the fixtures, including the live-schema fixture once MP-10b exists. Each is rehearsed on the test project before the owner approves production. Old clients must keep working against the new database until the new client is live (capability flags, not hard switches).
6. **Realtime budget.** Measure message rates from the Supabase Realtime report, not from estimates. Keep project peak ≤ 80% of the plan's quota in the soak.
7. **Security tests are permanent.** SEC-01..SEC-18 stay in CI after they pass.
8. **Party sizes 1–4.** Every multiplayer-affecting change is tested at n = 1, 2, 3 and 4; solo is the control (MP design §13.3).
9. **Honest claims.** Describe protection exactly as the MP design §13.2 table does. Never call Stage A or B cheat-proof. Public matchmaking needs R3 (§13.5) and D10.

**Order:**

1. MP-T0..T4.
2. MP-01..MP-08 (Stage A + B).
3. MP-10a..MP-10f (Chapter II online), in parallel with step 2 once MP-10a's inventory exists.
4. MP-11..MP-15 (rewards, revive, quest credit).
5. MP-30..MP-34 and MP-50 (encounter system and logging).
6. MP-20..MP-24 (sync).
7. MP-51 and MP-T5 (human balance and soak), then the release gate.

Use the backlog's stage tables for dependencies.

**Multiplayer is production-ready (for private worlds) only when release R2 in the MP design §13.5 and the backlog Part C item 2 are fully met.** Report progress against that list, item by item.

## 5B. Gameplay mandate

You must:

1. **Audit the real implementation before every major workstream.** Before combat, bosses, quests, economy or any region work, re-read the code and data that the design cites. Note differences in `DEVELOPMENT_LOG.md`, and update the design if the code has moved.
2. **Preserve saves and functionality.** Every change to quests, items, progression or SQL runs E2E Test B against the fixtures from E2E-02. Never lower a level, remove an item, re-offer a finished quest, or strand an in-progress step.
3. **Work incrementally.** One backlog ID per PR; feature flags for anything that changes feel (movesets, poise) until human feel tests pass.
4. **Foundations before content.** Stage 1 (CB-00 contract, swept hits, movesets, poise, the CB-08 feel gate) comes before new content. No new boss, quest or region mechanic is built on the old single-instant hit test.
5. **Integrated systems.** A quest, its region mechanic, its rewards and their place in the economy ship together, so nothing arrives without a purpose.
6. **Measurable feel.** Each combat and movement change states its numbers (timings, windows, poise), tests them in Node where possible, and is judged by a human feel test at the milestones in the E2E spec §5.
7. **Test whole sequences.** Every quest and boss change runs the relevant E2E bot segment from its checkpoint to the next.
8. **Test solo and co-op.** Every campaign change is tested solo (Test A) and at n = 2 (Test C) before merge; n = 4 nightly.
9. **Verify rewards and saves** after every boss, quest and economy change: once-only rewards, no duplicate uniques, correct per-participant co-op rewards.
10. **Present important moments well.** A boss kill, a new region, a Mark rank, a unique reward and the ending each get their presentation task (BS-05, C-01..C-05, CP-01) before the related feature is called done.
11. **Reuse open source** where licences permit (§5).
12. **Use the approved asset pipeline** (`ASSET_AND_GRAPHICS_PIPELINE.md`); placeholder art is allowed for mechanics, never as final.
13. **Keep the backlog current.** Add discovered tasks with IDs; mark replaced ones; never delete history.
14. **Run automated tests and human playtests** at the milestones; file the gameplay quality report (audit §11 criteria) at each.
15. **Deploy only verified releases** through the approved GitHub → Vercel workflow (§4).

**Canon.** Ship only approved (bible) or shipped story content by default (gameplay design §9A). Proposals P1–P5 and any new lore are built only behind `veyrmarch.ff.lore_*` / `gk_lore` flags (default off) after D15–D18, and every default must be complete without them (RT-10). Never write new dialogue, names or lore that is not in §9A; if a task seems to need some, stop and ask.

**Do not stop early.** The first visual overhaul, the first boss improvement, or the first working multiplayer session is not the end. Continue through every unblocked task until the **game-complete gate** in the backlog is met, pausing only for the blockers in §8.

## 6. Order of work (V5)

**The backlog Part A.2 is the only order.** It defines each stage's entry and exit criteria and the lanes. Take the stages in order, and within each lane take the tasks in the order shown. Run lanes in parallel under the file-ownership rules in A.3.

The first tasks are listed in `DEVIN_V5_HANDOVER.md` §4. Never implement an ID listed as retired or deferred in backlog Part D, or anything in `Docs/programme/history/`.

**When a task is blocked by an unapproved decision:** skip it, continue with the next unblocked task, and list it in the stage report.

Tasks that need art you cannot make yourself (A-02 base mesh, A-05..08 bosses, the building kit if not built in Blender by script) are blocked on the owner's budget decision D5. While blocked, prepare everything around them: specs, the import pipeline, placeholder integration with the current KayKit assets, and the test harness.

## 7. Definition of done

A backlog task is done only when all of these hold:

- Its acceptance and tests columns are met.
- The defaults in backlog A.1 are met.
- If the task has a device test, it ran on a real device and the result is in the PR.
- It is merged to `main` and, if player-visible, deployed and verified live.

A **stage** is done only when every exit criterion in the backlog Part A.2 holds and a stage report is written to `Docs/programme/STAGE_<n>_REPORT.md` with: tasks done, tasks deferred and why, before/after screenshots of the twelve benchmark views, performance table per tier and device, known issues.

Creating a plan, generating some assets or making one visual improvement is **not** completing the transformation. Continue through all unblocked tasks.

## 8. When to stop and ask

Only pause for:

- Missing hardware (a real phone or GPU for a device test). Carry on with other tasks meanwhile.
- Missing credentials or permissions (Vercel, Supabase, GitHub).
- An owner decision that is unapproved (any of D1–D21 in the plan §6, or a new one you find).
- A security risk, a licence you cannot verify, or a change that could lose player data.
- A significant external cost (paid assets, services, commissions).
- An architectural change outside the plan.

When you ask, present the options, trade-offs and your recommendation in one message, then continue with other unblocked work while you wait. Do not ask questions the repository, the game or research can answer.

## 9. Reporting

Each working session ends with an entry in `DEVELOPMENT_LOG.md`: date, live commit verified, tasks advanced, PRs, tests run and results, device tests run, what is blocked and on whom. Every claim of "tested" names the command, harness or device. Separate clearly: **verified by test**, **verified by harness screenshot**, **verified on device**, **not verified**.

Multiplayer reporting additionally lists, per session:

- Gate scenarios passing on L3 and on L4;
- security tests passing;
- open multiplayer issues by severity;
- the latest measured Realtime peak against quota.

Gameplay reporting additionally lists, per session:

- E2E segments run (bot) and their results;
- human playtests held and the form summaries;
- fixtures that failed to load, if any;
- progress against the game-complete gate, item by item.
