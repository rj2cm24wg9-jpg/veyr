# Veyrmarch Developer Handbook

Read this FIRST before starting any task. It is the permanent project knowledge.
Do not rediscover what is written here. Point at files; do not paste long backlogs.

## What Veyrmarch is

Browser-first dark-medieval action RPG / open-world survival game in three.js.
No install. Solo or private co-op up to 4 players. Homestead, mining, crafting,
quests, bosses (incl. Grave King), steeds, online realms.
Repo: https://github.com/rj2cm24wg9-jpg/veyr — local `~/workspace/veyrmarch`.
Live: https://veyrmarch.vercel.app (Vercel project `veyrmarch` ONLY, never `veyr`/`web`).
Stack: `web/` Vite + React 19 + three.js ^0.186.1, TypeScript 5.7, ESM.
Tests: `npm --prefix web test`. Build: `npm --prefix web run build`.
Supabase backend + local PGlite for single-player saves.

## Vision (Charlie, 7 Dec 2026)

Open-world survival: Minecraft freedom, Terraria progression, LEGO Fortnite
settlement-building, GTA 6 environmental quality. Own grounded realistic
dark-medieval identity — never photorealistic, never Roblox-like. Graphics are a
top priority. Improve what exists; do NOT restart the game; never sacrifice
existing functionality for visuals.

## Eight-stage roadmap (source of truth: Notion master roadmap + `Docs/`)

1. Characters and NPCs. 2. Creatures and mobs. 3. Armour and weapons.
4. World environments. 5. Building and construction. 6. Survival and crafting.
7. Combat and progression. 8. HUD, controls, performance and polish.
Full text: `files/VEYRMARCH_MASTER_ROADMAP_EXPANDED.md` and Notion
"Veyrmarch — Game Brain". Follow stage dependencies and gates; do not invent
a replacement roadmap. No new roadmap features until the artwork update is
finished, except where Charlie explicitly orders one.

## Budgets and licences

- Low tier: max 120 draw calls / 250k tris. Never quote SwiftShader fps as device fps.
- Graphics lifetime budget £20, £0 spent, £0 first. No subscriptions, no paid
  generation without Charlie's approval showing exact cost / count / remaining.
- Audio absolute £0. No new music. ElevenLabs commercial-use confirmation open.
- Meshy assets: CC-BY-4.0 with attribution (`CREDITS.md`, `ASSET_REGISTER.csv`).
  Never CC0 for Meshy. Reuse only permissive licences (MIT, Apache 2.0, BSD, CC0).
- Devin: Fusion only, £0 spend. Never buy on-demand usage. Two open feature
  branches max. Never merge or deploy yourself — main chat merges.

## Blender and Meshy workflow

Blender 5.3.0 (`~/workspace/tools/blender/blender`). Decimate static files
(per-asset visual + texture-slot check); skinned/animated files need own proofs.
Game-ready: ≤3,000 tris, KTX2, min-Y 0, pivot at grip/ground, scale checked
in-game. Textured held models wire via MESHY-18 `syncGear()` scene-clone —
NEVER `wearGlb` (it flattens GLBs into one geometry + one shared material).
Save originals; never overwrite a source file.

## Repo conventions

- One task per message. Tight prompts: only the context the session needs.
- Never two sessions on the same files or the same prompt.
- Never force-push. Every PR adds its test file to `web/package.json`'s single
  test-script line — expect a conflict on rebase; keep both sides' entries.
- Protected files (do not touch without explicit reason):
  `web/src/game/engine/textures.ts`, `local-db.ts`, `schema.sql`, `main.ts`.
- Schema/seed changes (`web/server/schema.sql`, `seed.sql`) need a Supabase
  re-apply after merge — flag it in the PR, do not apply it yourself.

## Merge rule (main chat merges; you do not)

A PR merges only when checks are green, OR every remaining failure is proven
to fail identically on main / be PR-independent. Review the actual diff, not
lane reports. Do not re-run CI to chase green. Do not re-investigate a
classified failure.

## Known flake families — do NOT investigate these again

- Music-timing headless: `music (HEADLESS)` / `music-fight` crossfade assertions
  (e.g. "one piece sounding, not restarted", "resumes from where it was paused").
  Slow CI runners, not the game.
- MP-T0 join timeout: 20 s join limit, passing joins 18.1–18.6 s; 240 s scenario
  cap; avatar visibility 15 s vs 3 s limit. Infrastructure slowness. Same head
  passing one run and failing the next = timing variance, not a PR defect.
- PGlite reload family: `position/bag/cache restored after reload` — the
  documented reload bug (save persists, character row never reached disk).
- Endings step: 30-min step timeout AFTER all assertions pass (teardown hang).
- Amplify Gen 3 preview pending/fail: stale infrastructure noise, not a check.

## Deployment (main chat only)

After a merge, check the live site first — the veyrmarch project auto-deploys
from main. Manual CLI deploy only if the new code is not live, and only to
`prj_oeaYJFmdFkvuggYEJEY0Mv6BZAyH`. Fresh worktree has no `.vercel/` link:
`rm -rf` any existing `.vercel/`, copy the main checkout's `.vercel/` in,
verify `project.json` shows that project id BEFORE deploying.

## Known bugs (do not re-diagnose; fix or work around)

- PGlite reload bug (above). Fix still unassigned.
- Medium/High black screen: 39 zero-length normals in `over_tree_birch_a.glb`
  (plus 42 in `shared_weapon_hammer_stonebound.glb`) → NaN → bloom spreads.
  Fixed in PR #70: repaired GLBs, NaN guard in `post.ts`, automated scan
  `npm run check:normals` (56 GLBs, 497,522 normals, fails on any bad normal).
- Wield uid collision: two weapons share uid 4000000000000000.
- Homestead armour is drawn since 24 Dec 2026: bronze, silver and gilded have suits of their own, the rest the nearest one (`play/wardrobe.ts`). A new armour id needs a line in `STYLE_OF` (`play/gear.ts`) or it stays invisible.
- NPC gaps: no idle animation, run never plays, feet slide, no talk animation.
- HUD: phone-landscape overlap (844×390 fixed in PR #65; 568×320 still 9 overlaps);
  touch controls untested. Location notice sits mid-screen on phone sizes.
- No stowed-weapon attachment existed before PR #64 (`stow:back` on chest bone).

## Completion definition

A task is done only when: working implementation + relevant automated tests +
in-game verification (screenshots or benchmark evidence where relevant) +
GitHub review + verified deployment where applicable. Never mark partial work
complete. Never claim completion without evidence. Preserve unfinished work;
record exact progress if usage runs out.
