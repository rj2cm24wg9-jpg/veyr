# Veyrmarch — Devin to Claude handover (13 Dec 2026)

Devin does not renew after 13 Dec 2026. Claude takes over the coding lane when its weekly
allowance resets **Tue 15 Dec 2026 22:00**. Read `Docs/DEV_HANDBOOK.md` in the repo first,
then this file. The Notion eight-stage master roadmap is the source of truth for what to build;
local canonical copy: `~/workspace/goals/veyrmarch-game-keep-improving-it/files/VEYRMARCH_MASTER_ROADMAP_EXPANDED.md`.

## State at handover (13 Dec 2026, ~19:15 — Devin queue cleared)

- `origin/main` = **e240b11** (PR #77 vegetation). Live https://veyrmarch.vercel.app serves
  **index-DBdLd9vc.js** (auto-deploys from main; verify the live entry asset changes after each merge).
- **21 Devin PRs merged on 13 Dec 2026** (the 16 below plus, in the evening: loader fix #75,
  homestead armour #76, axe-gated trees #73, hotbar hints #79, leak fix #74, Medium performance
  #80, HUD slice 2 #78, vegetation #77 — every Devin PR opened today is merged and live).
  The 16 merged by 17:26: settings persistence #57, hero scale #59, Boe music test #63,
  Low wolf LOD #62, shield/skin #55, Low mesh-merge #69, crossfade timing #67, armour #68,
  survival hunting #58, black-screen fix #70, CI speed-up #71, weapons #64, HUD slice 1 #65,
  world environment #66, campfire recipes #61, uid fix #72.
- Full day log: `~/workspace/goals/veyrmarch-game-keep-improving-it/hidden_files/devin-sunday-tracker.md`.

## Devin PRs — all merged 13 Dec evening (kept for the record)

1. **PR #75** MESHY-LOADER-01 (NPC body loader Meshopt decode, 2 files: `npcdress.ts` +
   `npcdress.loader.test.ts`). Core/MP-T0/benchmark pass; browser pending at handover.
2. **PR #73** SURVIVAL-TREES-03 (axe-tier gated harvestable trees). Rebased to 99de1d6,
   core/MP-T0/benchmark pass; browser pending at handover.
3. **PR #76** HOMESTEAD-01 (homestead armour look mapping: bronze for brown wood, grey for
   stone and metal, iron for the rest; no new colours). +31/−4, 890/890 tests in session;
   MP-T0 failed, run in progress at handover — classify from the readable log.
4. **PR #74** PERF-03 Fix A (free a zone's fires on unload; stops the per-reload
   program/geometry leak). MP-T0 failed, run in progress at handover — classify from the
   readable log. **Known caveat:** the soak test crashes deterministically at the mire step
   (lap1:4) on BOTH main and the fix build; census-instrumentation dependent (passes without
   `--census`). The crash is pre-existing, not a Fix A regression. Diagnostic findings were
   being written into the PR description/comment at handover — read them before acting.
5. **S8 Medium performance** — patch verified 891/891 against main 225fd63 (OutputPass merged
   into GradeShader, shadow-map caching, Medium-only frustum culling and grass thinning;
   SwiftShader-relative numbers only, never quote as device fps). Branch/PR being opened at
   handover — check GitHub for it; if it never opened, the patch description is in the tracker.
6. **S7 HUD slice 2** — patch clean, 888 tests, 2 files +228/−11, 568×320 overlaps now 0.
   Branch/PR being opened at handover. 1280×720 and 1920×1080 layout checks were requested.
7. **S5 hotbar H1/H4/H6** — patch in `ui/Hotbar.tsx` only, 17 checks pass (harness import must
   be `harness.mjs`). Branch/PR being opened at handover.

## Work pushed as WIP branches at handover (all verified on GitHub 13 Dec ~18:26)

- **PR #77 WORLD-VEG-01** (`devin/world-veg-01`, 5a4702a) — Meshy birch groves by the creek,
  instanced LOD chain, hidden on Low. Opened as a full PR, not just WIP. From models already on
  main only — do NOT wire toolkit assets from PR #56's branch. Birch-grove visual check may be
  inconclusive (after-high screenshots black/stale on headless).
- **`devin/1797184722-wip-armour-quality`** (6838858) — armour-quality work; a crash was found
  and fixed in session (tuck reads hero positions via getX/Y/Z; the GLB position attribute is
  interleaved/quantised and raw `.array` crashed the live hero); hood/torso still unresolved.
- **`devin/1797184722-wip-gloves-boots-bones`** (6484cf8) — gloves/boots bone fix (root defect:
  gloves/boots in `realskin.ts` name child bones that do not exist, so their bones never move —
  glove covers only the first 6 cm of a 19 cm hand, boot sits 8 cm too far back). Realskin tests
  11/11, tsc clean; glove/boot shapes not yet redone.
- **`devin/1797184774-npc-anim-wip`** (47d95ee) — NPC-ANIM-01: idle/talk/run + stride-matched gait
  for the 5 walking Meshy NPCs, based on PR #54. NPC audit: five walking NPCs have walk/run,
  none idle, feet slide Hob +49%, Aldo +42%, Brannoc +30%, Harl +19%, run never plays.
- **`devin/1797185000-black-frame-test-wip`** (91f7899) — permanent black-frame browser test
  (`scripts/black-frame.mjs`), unfinished; based on PR #70's 169-frame verification: sample
  frames across Low/Medium/High, fail on any black or transparent frame.
- **S6 soak diagnostic** — `web/scripts/zone-soak-diag.mjs` rides on the #74 branch as a WIP
  commit (a1e2559); harmless (not a test file), merge as-is rather than burn a CI cycle.
- **S4 starter-quest verdict** — ordered pushed as WIP at 17:58; not yet seen on GitHub at
  18:26 (S4 was waiting on #73's CI). Check for a `devin/*starter*` or similar branch; if it
  never landed, the verdict is described in the tracker well enough to redo.

## Merge rule (non-negotiable)

Merge only when checks are green, OR every remaining failure is proven from a **readable full log**
to fail identically on main or be PR-independent. Never classify a CI failure from a withheld log
(a run still in progress withholds its log — report it UNCLASSIFIED). Review actual diffs, not
session reports. Merge one PR at a time, verify the live entry asset changes, then rebase the next.

Known failure families (all fail identically on main; do not re-investigate):
music-timing headless; music-fight entry-timeout on slow runners; MP-T0 join timeout / title-stick /
scenario cap (MPT-07) / avatar visibility (MPT-02) / foe-HP sync (MPT-05) / reconnect timing;
MP-T0 unimplemented-spec gaps (MPT-15 `n_locked`, MPT-08/09 n-scaling, events carry no id, only
the killer gets XP/loot/quest credit); PGlite reload family; location-notice HUD defect on phone
sizes and desktop re-entry (`web/scripts/zone-notice.mjs` — the notice sits mid-screen; nobody
has fixed the notice itself yet); endings-step 30-minute timeout after assertions pass;
Playwright harness errors; Amplify Gen 3 preview noise (fails in ~1s, not a required check).
Benchmark failures are NOT assumed flakes — investigate those.

## Older PR queue (after the Devin PRs)

- **PR #54** MESHY-NPC-02 (15 NPCs, 5 walking): browser smoke failure verdict still owed
  (step "smoke (title, new character, a swing, save, reload)"). Do not merge until settled.
- **PR #52** creatures Batch A (6 Meshy creatures): MP-T0 verdict was flake, nothing on the
  branch needs fixing; needs rebase onto current main + diff review. Creatures are NOT live.
- **PR #45** MESHY-18 (8 Meshy models wired in): rebased at f72c07d; flag — pine and MESHY-19
  birch both load on the same three wood nodes; needs an in-game look.
- **PR #53** CHARSELECT-01 (draft): conflicts with main; fold in the blank-name fixes — server
  must REJECT a blank name instead of silently substituting "Walker" (decided 13 Dec), duplicate
  names forbidden, sideways notice fix. S5's `m1.patch` (placeholder text + save disabled when
  empty) waits for #53 to merge, then a follow-up PR.
- **PR #56** TOOLKIT-01 + **PR #50** Blender setup script: check overlap before merging both.
  #56 gaps: Low before/after bench and in-game visual check not measured.
- **PR #47** MP-10 Chapter II, **PR #49** lighting (root-cause over-bright fix, not blanket
  darkening): both conflicting, need rebase + browser verdict.

## Owed / pending decisions

- **Supabase seed re-apply OWED after #58, #61 and #73** (all changed `web/server/seed.sql`;
  #73 also changed `schema.sql` and added `web/server/migrations/GP-timber.sql`):
  online realms lack the hunting/cooking/trees content; single-player unaffected. Plan at
  `hidden_files/supabase-apply-plan.md` (read before applying; note `seed.sql` cannot run as-is
  through the dashboard http-extension route — strip the `begin;`/`commit;` wrapper lines).
  Charlie was offered Route A (he runs it in the dashboard) vs Route B (Muse runs it with a
  Secure Vault credential) on 13 Dec and has not answered. Do not nag repeatedly.
- Charlie's direct in-game eyeball of the hero (post scale fix) still owed.
- J2-2b patch awaits Charlie's plain-words yes.
- Shields ownership (armour vs weapons stream) unresolved.
- Location notice sits mid-screen on phone sizes — unfixed (S7's HUD work addressed overlaps,
  not the notice itself).

## Standing rules

- **Decision delegation (7 Dec):** all Veyrmarch decisions are Muse's — merges, deploys, retries.
  Only money, billing, security and genuinely ambiguous high-downside calls escalate to Charlie.
- **Token economy:** lean prompts, one task per message, point at files, never restate the vision
  or backlogs, never the same prompt to two sessions.
- **Budgets:** graphics lifetime £20 (£0 spent, £0 first); audio absolute £0; Meshy generation
  paused, never buy credits. **No Claude top-up** (Charlie, 12 Dec).
- **Reuse:** permissive licences only (MIT, Apache 2.0, BSD, CC0) + Meshy CC BY 4.0 with
  attribution in `CREDITS.md`. Check the licence file first, record source/licence in the PR.
  Note: Quaternius is QAL v1.0, not CC0 — the asset register wrongly records five Quaternius
  animals as CC0 and must be corrected.
- **Vercel:** deploy ONLY to the veyrmarch project (`prj_oeaYJFmdFkvuggYEJEY0Mv6BZAyH`,
  veyrmarch.vercel.app). Never the `veyr` or `web` projects. Git auto-deploy from main is proven;
  manual CLI only if the new code is not live. Worktree deploys: `rm -rf` any existing `.vercel/`
  then copy the main checkout's in, verify `project.json` before deploying.
- **Roadmap:** improve the existing game, never restart; artwork first; no foundations without
  visible playable improvements; maximum two open feature branches as a queue (already exceeded —
  manage honestly, do not hide it); never sacrifice existing functionality for visuals.
- **Small-coding lanes (AWS/Qwen, direct lane) are STOPPED** (Charlie, 13 Dec 06:31 — "they have
  broken my game"). Do not restart without Charlie's explicit say-so.
- **Lovable must not write game code.** Codex: not for performance or Meshy streams.
- Protected files (never modify without explicit reason): `web/src/game/engine/textures.ts`,
  `local-db.ts`, `schema.sql`, `main.ts`.
- `/tmp` is a 512 MB tmpfs — put repo worktrees under `~/workspace/`, not `/tmp`.

## Next work after the queue clears

From the productivity backlog (next free slots): extend the asset gate beyond
`check-assets.mjs` + `check-normals.mjs` (scale/orientation, missing UV/texture, material
validation, skeleton/animation compatibility, weapon/armour attachment-point validation,
licence/attribution records; auto-reject defective assets); land the permanent black-frame
browser test (S5's WIP); save/reload PGlite bug still unassigned; then the next outstanding
requirement from the eight-stage Notion roadmap. Tell every new session to read
`Docs/DEV_HANDBOOK.md` first.

## Last week's stranded branches (swept 13 Dec 2026, verified with `git cherry`)

These branches hold commits whose content is NOT in main. Each needs a rebase onto current
main, a diff review and CI before merging — and a content check first, because some may have
landed via another route with tweaks (patch-id would differ). In rough value order:

1. **`local/meshy-env-01`** — MESHY-ENV-01: 37 Meshy buildings/environment models integrated
   (1 commit, b1e2ae8). The buildings stream's main output; never had a PR.
2. **`codex/build-hotbar-followups`** — building/hotbar slot-choosing: assign any eligible item
   to any of eight slots, clear slot, touch/mouse/keyboard, persist per character, keys 1–8/
   wheel/click unchanged, no standalone heal button (3 commits). Worktree
   `~/workspace/veyrmarch-build-hotbar-02`.
3. **`claude/survival-01-hunger-food`** — SURVIVAL-01: hunger, food and cooking on the existing
   systems (1 commit). Note: main currently has NO hunger stat (food restores health); the
   roadmap wants hunger. Check overlap with the merged survival hunting/cooking first.
4. **`claude/wildlife-01-living-ecosystem`** — WILDLIFE-01 living ecosystem (2 commits).
5. **`codex/caves-01`** — caves work incl. server seed regeneration for mine spawns (4+ commits).
   Roadmap: caves are the main ore destinations, tiered, tool-gated. Check seed overlap with the
   owed Supabase re-apply before merging.
6. **`claude/cool-galileo-aghj3e`** — PERF-FLICKER: fixes combat shader-compile stalls, lighting
   pops, shadow shimmer and wasted GPU passes, plus bench validation (2 commits).
7. **`claude/sharp-allen-5fgth3`** — ElevenLabs music for every biome and three boss fights
   (2 commits). **Gate:** ElevenLabs commercial-use confirmation is still open — do not ship
   until Charlie confirms the licence position.
8. **Graphics batches** — `codex/graphics-batch2` (KTX2 decode fix + more), `codex/graphics-batch3`
   (caves/seed), `codex/graphics-batch5` (weapons and mobs), `codex/graphics-batch7-weather`
   (living weather; 1 of 2 commits already in main), `codex/graphics-batch8` (human base, rig
   and locomotion), `codex/reuse-kiln-loom` (kiln props and loom materials). Verify each against
   main before merging; the graphics transformation shipped through several routes.
9. **`copilot/mineshut-followup`** — portal fix: don't treat solo local realm as shared for mine
   gating (1 commit).
10. **`devin/1797151555-shield-armour-swap`** — HERO-GEAR-01: keep the shield on an armour
    change (1 commit, from Devin Session 3 before the shield PR merged).
11. **`claude/wonderful-wright-ds9mib`** — character/creature/NPC models (5 commits, 9 Dec).
    This is also the `veyr` Vercel project's (wrong) production branch — do not delete the
    branch or the project until Charlie reviews the Vercel audit.

Already landed — safe to ignore/delete after a sanity check: `claude/mp30-encounters`,
`claude/skin-equipment-visible`, `claude/realistic-player-skin`, `codex/hud-overhaul-01`
(5 of 6 commits in main; the 6th is a CI note, superseded by Devin's HUD work),
`local/meshy-19-sources`, `local/meshy-20-sources`, `local/j1-2-maker`,
`claude/gracious-dirac-pjt42m` (MESHY-19), `claude/meshy19-warlord-evidence` (screenshots/numbers).

Staging only, never merge as a feature: `devin/assets-01` (game-ready weapons/bridge staged for
Devin sessions; all six weapons are live via PR #64).

## Worktree scratch worth knowing about (persists on the VM)

- `~/workspace/veyrmarch-boss-anim/BOSS_AUDIT.md` — boss audit (boe, bram, cookie, finlay,
  grave_king; do not force humanoid Mixamo onto non-humanoid bosses).
- `~/workspace/veyrmarch-mixamo-anim/mixamo-proof/` + `web/public/models/shared_player_archer_a.glb`
  — Mixamo retarget proof. Mixamo signs in with Google as b20ckc@gmail.com; no Adobe password.
  Eleven animations were downloaded free on 12 Dec but the files were never located; retarget
  onto the archer is pending. Ship clips baked into the game model only, never raw files.
- `~/workspace/veyrmarch-hud-overhaul/` — Codex HUD lane leftovers (screenshots, visual-check
  script); superseded by Devin's HUD slices.
- `hidden_files/cb02-part2-renumbered.patch` — likely superseded (CB-02 merged); verify before use.
- J2-2b patch: `~/workspace/browser_downloads/sess-1898135228/browser-download-20261212T003253.326131239Z-0-0005-J2-2b-vm-homestead.patch`
  (25,478 bytes) — awaits Charlie's plain-words yes before applying.

## Late notes (13 Dec ~19:28)

- S2 left an open design question for its next world work: **well in Harrenvale vs move to
  Hearthfen** — undecided; Claude/Charlie to settle when the Hearthfen square props work resumes.
- S7 asked for a HUD slice-3 branch slot; told instead to push any slice-3 prep as a WIP branch
  for Claude (Devin ends today). Check GitHub for a `devin/*hud*` WIP branch.
- S3 was still working on the armour-tuck diagnosis at 19:10; check whether
  `devin/1797184722-wip-armour-quality` advanced past 6838858.
- S5's black-frame regression command was still running at 19:26 (1h20m); the WIP branch
  `devin/1797185000-black-frame-test-wip` is already pushed either way.

## Final Devin state (13 Dec ~21:54)

- Devin weekly quota reached **100% used**; all 8 sessions inactive. No renewal — Devin is done.
- S5 finished its black-frame validation at ~21:49: **17 ok / 0 FAIL on current main**
  (reduced run, not the full 25). The test itself is on
  `devin/1797185000-black-frame-test-wip`; finishing it to the full suite is Claude's.
- S4's starter-quest verdict branch never appeared; redo from the tracker description.
- S7's HUD slice-3 prep IS pushed: `devin/hud-overhaul-03-wip` at 17fb4c6 (confirmed 22:31).
- Check GitHub once more for any late WIP pushes (S3 armour-quality past 6838858) before starting.
