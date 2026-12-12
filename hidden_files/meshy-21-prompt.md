# MESHY-21 — implementation prompt (companion to `hidden_files/meshy-21-audit.md`)

**Status: written, not started.** Do not run this until Charlie says go. The selection session did docs only.

## Licence decision (Charlie, 11 Dec 14:38, option 2, library-plus-Terms)
- Record every file as **CC-BY-4.0**, attribution **"Model created with Meshy – CC BY 4.0 License"**, in `CREDITS.md` and `Docs/art/ASSET_REGISTER.csv`.
- Evidence = the policy decision plus Meshy's Terms, **not per-file proof**. Source URL unknown. State that in the register notes.
- **Never CC0.**
- Exclude a file only on positive conflicting licence evidence, a gate failure, or an optimisation failure.

## Repo note
Work ONLY on `rj2cm24wg9-jpg/veyr`. Never push to, open a PR on, or reference any other repository (never `charliebrock2004/veymarch`). Working branch: `claude/wonderful-mccarthy-7gzgja`, or a new branch Charlie names. Source GLBs live on a throwaway branch `local/meshy-21-sources` under `meshy-sources/meshy-21/`. **Never commit the source GLBs to the working branch**; add `meshy-sources/` to `.git/info/exclude`. Do not touch the MESHY-18, 19 or 20 branches or their files.

## Task
Ship these 8 Meshy-library GLBs into Veyrmarch as real, visible models. **Visuals and wiring only.** No new items, stats, quests, AI, combat, spawns or save changes. Reuse the existing loader, held-prop sockets and placement systems.

| # | Source (in `meshy-sources/meshy-21/`) | Cat / class | Tris | Ship-as |
|---|---|---|---|---|
| 1 | …Create_a_low_poly_archer_character_based_20260125_animate.glb | 01 / hero (rigged, 11 clips) | 8,088 | `shared_char_archer_a.glb` |
| 2 | …Midnight_Raven_20261204_texture.glb | 06 / creature | 2,610 | `shared_creature_raven_a.glb` |
| 3 | …Verdant_Cave_Entrance_20261017_texture.glb | 18 / rock | 3,768 | `over_rock_cave_verdant.glb` |
| 4 | …mature_grapevine_crop_2800poly_20261113_texture.glb | 17 / hero_prop | 2,515 | `over_crop_grapevine_mature.glb` |
| 5 | …Low_Poly_Anvil_20260913_texture.glb | 14 / hero_prop | 440 | `over_prop_anvil_a.glb` |
| 6 | …Steppe_Scout_20260309_animate.glb | 03 / creature (rigged, 6 clips) | 1,998 | `shared_enemy_scout_steppe.glb` |
| 7 | …voulge_guisarme_lowpoly_20261123_texture.glb | 12 / hero_prop | 1,322 | `shared_weapon_voulge_a.glb` |
| 8 | …Rustic_Timber_Gateway_20260913_texture.glb | 22 / hero_prop | 1,846 | `over_prop_gateway_timber.glb` |

Batch total 22,587 tris, 40.3 MB raw. Filenames carry a per-file `browser-download-2026120…` prefix; match by the substring. Ship names already follow `region_family_name_variant` with an allowed region. If the gate rejects one, rename to the nearest conforming name and say so.

## Rules
1. **Duplicates first:** SHA-256 the 8 against `web/public/models/`, the handover folder and the MESHY-18/19/20 sources. Stop and report on any hit.
2. **Optimise each GLB** (gltf-transform): keep only the baseColor map, metallic 0, roughness ~0.85, resize to 512–1024 px, embed as KTX2 ETC1S (`image/ktx2`, <=2048 px). Scale to metres, pivot lowest point at y=0 (unskinned: float32 positions, quantise normals/UVs only, meshopt with the QUANTIZE method, because the gate does not undo normalised int16). Skinned files (archer, scout): scale and quantise position to 14 bits plus meshopt; the gate skips their pivot check. One mesh and one material each if possible. Measure the real image sizes first (anvil, gateway, scout are the risks; see audit (e)). Any file that cannot reach a sensible size is excluded and reported.
3. **Loading:** KTX2 GLBs load via `play/gobkit.ts` `loadGobkit(url)`. Do not statically import `gobkit.ts` from anything `npm test` imports (use `import("./gobkit")`). Tag shared template geometry and materials `userData.owner = "shared"`. Skinned clones go through SkeletonUtils. No new animation system, no KayKit retargeting.
4. **Placement:** reuse the existing systems. Archer and scout are visual placements only (idle or frozen clip, or static) on existing slots. Check each placement from the player's view with a screenshot before keeping it. Do not hide models behind palisades, trunks or water.
5. **Low tier must not get worse** (Hearthfen Low baseline 164 calls / 378,842 tris vs a <=120 / <=250k budget). Every Low placement must replace an existing model in the same role or be hidden on Low. Measure Low before and after, and report both numbers.
6. **Gate and tests:** `npm run check:assets` (0 failures), `tsc --noEmit`, `vite build`, `npm test` all pass. Record all 8 in `ASSET_REGISTER.csv` (12 columns; licence CC-BY-4.0, `web_delivery_ok=confirmed`, `rights_evidence` pointing at an existing decision record file) and in `CREDITS.md` (keep earlier batches' sections; add a MESHY-21 section).
7. **Do not commit:** `Docs/perf/bench/2026-12-09-bbf3b5e/shots/hearthfen_square_low_1280x720.png` (damaged, git-LFS; use `git update-index --assume-unchanged` if it blocks a rebase or stash), the generated `web/scripts/build-meshy*.report.json`, or `meshy-sources/`.

## Acceptance
- 8 optimised GLBs under `web/public/models/`, each visible in-game at Medium, with before/after screenshots under `Docs/art/evidence/meshy-21/`.
- Gate clean, tsc clean, build OK, tests green.
- Low-tier perf numbers before and after, not worse.
- Register and CREDITS entries for all 8 as CC-BY-4.0, with the exact attribution above.
- A PR to `main` on `rj2cm24wg9-jpg/veyr` only. Do not merge it. Report the PR number, the CI results (separate pre-existing/flaky failures on `main` from regressions, with evidence) and the test counts.

## Constraints
No Meshy generation, no spending, no buying credits, GBP 0. One task only. Do not start MESHY-22.

## Known gotchas (from MESHY-20)
- The gate needs `region_family_name_variant` names; MESHY-20's prompt names failed it.
- Playwright: `export PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs`. Use `vite --force` if React reports an invalid hook call.
- `gh pr` is refused; use `gh api` REST. CI MP-T0 and `music.mjs` fail on `main` already.
