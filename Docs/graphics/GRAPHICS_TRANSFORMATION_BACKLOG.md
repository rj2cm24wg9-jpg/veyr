# Veyrmarch — Graphics Transformation Backlog (V6)

**Generated** from `Docs/graphics/backlog-src/tasks.py` by `build.py` — edit the source, not this file. Authoritative for the graphics lane from 29 November 2026. Each task has the same 18 fields. Task IDs `GX-*` are new; where a card implements or supersedes a V5 card (`Docs/programme/TRANSFORMATION_BACKLOG.md`), the last field says so. V5 cards that a GX card supersedes must not be started separately.

**Validation run by the generator:** unique IDs; ID prefix matches phase; all 18 fields present and non-empty; dependencies exist, point to the same or an earlier phase and contain no cycle; cited owner decisions exist in `Docs/programme/DECISIONS.md`; every path in *Files touched* exists in the repository.

**Totals:** 43 tasks — Phase A: 6, Phase B: 10, Phase C: 11, Phase D: 8, Phase E: 6, Phase F: 2. P0: 22.

**Order relative to V5 stages.** Phase A runs now, alongside V5 Stage 0/1. Phase B (rendering + Hearthfen slice) can run in parallel with V5 Stage 1 because it does not touch combat. **Phase D animation (GX-D02) waits for the Stage 1 combat contract**, because clips are retimed to combat windows. Phases C–E replace V5 Stage 2's graphics lanes (RN/ART) and the Stage 3 boss-model cards.

Lanes: RN rendering · ART art production/integration · AN animation/cinematics · QA verification.

## Overview

### Phase A — Measure, stabilise and gate (before any new art)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-A01 | Fixed VQ scenes and capture script | P0 | QA | — | — |
| GX-A02 | Per-pass counters merged (finish BENCH-01) | P0 | RN | — | — |
| GX-A03 | Zone disposal: stop program and texture growth | P0 | RN | GX-A02 | — |
| GX-A04 | Real-device baseline at every tier | P0 | QA | GX-A01, GX-A02 | D6 |
| GX-A05 | Asset gate in CI (licence, budget, format) | P0 | ART | — | D26 |
| GX-A06 | Bring today's Low tier inside budget | P0 | RN | GX-A03 | — |

### Phase B — Rendering foundation and the Hearthfen vertical slice (ends at VQ #1)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-B01 | PBR material factory (Standard everywhere) | P0 | RN | GX-A03 | D22 |
| GX-B02 | KTX2 texture pipeline and streaming | P0 | RN | GX-A05 | — |
| GX-B03 | Image-based lighting and physical sky | P0 | RN | GX-B01, GX-B02 | — |
| GX-B04 | Grade, exposure and time of day retune | P0 | RN | GX-B03 | D22 |
| GX-B05 | Cascaded shadows and the Low shadow fallback | P1 | RN | GX-A02, GX-B01 | D21 |
| GX-B06 | Terrain splat shader and ground decals | P0 | RN | GX-B01, GX-B02 | — |
| GX-B07 | WebGPU spike (decision input for D23) | P2 | RN | GX-B06, GX-B09 | D23 |
| GX-B08 | Hearthfen vertical slice | P0 | ART | GX-B03, GX-B04, GX-B05, GX-B06, GX-B09, GX-B10 | D22, D24 |
| GX-B09 | Village kit K1 and building assembler | P0 | ART | GX-B01, GX-B02, GX-A05 | D24 |
| GX-B10 | Foliage system and nature kits K5–K8 | P0 | RN | GX-B01, GX-B02 | — |

### Phase C — Environment transformation across the nine regions (ends at VQ #2)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-C02 | Fortification kit K2 | P1 | ART | GX-B09 | D24 |
| GX-C03 | Interior kits K3/K4 with baked lighting | P1 | ART | GX-B01, GX-B02 | — |
| GX-C04 | Rocks, cliffs and scatter K9 | P1 | ART | GX-B06 | D24 |
| GX-C06 | Water system | P1 | RN | GX-B03 | — |
| GX-C07 | Atmosphere: height fog, in-scattering, shafts | P1 | RN | GX-B04 | — |
| GX-C08 | Regional conversion: Harrenvale | P0 | ART | GX-B09, GX-C02, GX-B08 | — |
| GX-C09 | Regional conversion: Cookie's Castle | P0 | ART | GX-C03 | — |
| GX-C10 | Regional conversion: Blackwood and the Kennels | P1 | ART | GX-C03, GX-B10, GX-B08 | — |
| GX-C11 | Regional conversion: Mire and Keep | P1 | ART | GX-C02, GX-C06, GX-B08 | — |
| GX-C12 | Regional conversion: Wasteland and Citadel | P1 | ART | GX-C03, GX-C04, GX-B10, GX-B08 | — |
| GX-C13 | Region streaming and impostor horizon | P1 | RN | GX-B02, GX-B10 | — |

### Phase D — Characters, creatures, animation and camera (ends at VQ #3)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-D01 | Realistic human base, rig and LODs | P0 | ART | GX-A05, GX-B01 | D22, D24, D25 |
| GX-D02 | Locomotion and combat animation set | P0 | AN | GX-D01 | D25 |
| GX-D03 | NPCs: named and crowd on the base | P1 | ART | GX-D01, GX-D02 | D24 |
| GX-D04 | Soldier and knight families | P1 | ART | GX-D01, GX-D02 | D24 |
| GX-D05 | Undead, goblins and toys | P1 | ART | GX-D01 | D24 |
| GX-D06 | Canines and animals | P1 | ART | GX-A05 | D24 |
| GX-D07 | Shoulder camera and framing | P0 | RN | GX-D01 | D22 |
| GX-D08 | Retire chibi systems | P2 | RN | GX-D03, GX-D04, GX-D05, GX-D06 | — |

### Phase E — Bosses, cinematics, weather, effects and Ultra (ends at VQ #4)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-E01 | Grave King concept, model and arena | P0 | ART | GX-D01, GX-C12 | D24, D27 |
| GX-E02 | Finlay model and rampart | P0 | ART | GX-D01, GX-D02, GX-C11 | D24, D27 |
| GX-E03 | Cookie and Boe | P1 | ART | GX-C09, GX-C10 | D24, D27 |
| GX-E04 | Ultra tier | P2 | RN | GX-B05, GX-B10, GX-C06 | D23 |
| GX-E05 | Weather and effects pass | P1 | RN | GX-B06, GX-C07 | — |
| GX-E06 | Boss intros, region arrivals and title scene | P1 | AN | GX-E01, GX-E02, GX-E03 | — |

### Phase F — Verification, polish and release (VQ #5)

| ID | Title | Pri | Lane | Depends on | Decisions |
| --- | --- | --- | --- | --- | --- |
| GX-F01 | Full VQ and performance verification | P0 | QA | GX-E04, GX-E05, GX-E06, GX-D08, GX-C13 | — |
| GX-F02 | Marketing re-shoot | P2 | ART | GX-F01 | D26 |

## Ledger

Rendered from `backlog-src/status.py`. **open** = no verified work. **partial** = work exists and the last column says what is missing against the card. **done** = every acceptance criterion met and checked. The tests each task must pass are the *Acceptance*, *Visual gate*, *Performance* and *Device testing* rows of its card.

| ID | Title | Status | Depends on | Owner decisions | Where | Verified | Remaining |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GX-A01 | Fixed VQ scenes and capture script | **partial** | — | — | web/scripts/vq/ (vq-scenes.json, vq.mjs, lib.mjs, pw-shim.mjs, vq.test.mjs); Docs/graphics/vq/README.md; baseline in Docs/graphics/vq/baseline/low-1280x720-headless/. The files live in web/scripts/vq/, not at the web/scripts/ paths the card names | HEADLESS only (SwiftShader, no GPU): `node scripts/vq/vq.mjs capture --baseline` wrote 41/41 images for the 34 scenes plus 2 dusk/night extras at Low 1280x720, 0 failed, 0 not settled; contact sheet written; `node --test scripts/vq/vq.test.mjs` passes. VQ-char-1 and VQ-char-2 use the close camera at 2.4 m with the full frame; their clips remain the fallback for older builds. The clean baseline manifest is commit `60dcf9b`, `gameCommit=60dcf9b`, `dirty=false`. Compared with the previous baseline merged in PR #32, 38 same-size images have median difference 2.4/255; 34/38 are at or under 5. The three close-camera images changed dimensions. The only outlier over 10/255 is VQ-boss-cookie-intro at 43.34; VQ-char-3 is 1.63. Settle-until-lighting-stable holds the hour every frame | Desktop High on a real GPU and Low/Medium on a named phone are not captured (no hardware): `--gpu` and `--cdp` exist but have never been run. No setWeather: the game has no weather system yet (card GX-E05), so every scene uses the zone's built-in weather; vq.mjs calls setWeather when it exists. Night measures 51% of noon brightness against a 35% rule: filed in Docs/graphics/vq/README.md, not fixed. Cookie intro frame, the Tanic close-up and scenes with live mobs are not repeatable. Baseline is under Docs/graphics/vq/, not Docs/graphics/evidence/<date>/ |
| GX-A02 | Per-pass counters merged (finish BENCH-01) | **partial** | — | — | web/src/game/engine/perfhud.ts (per-pass counter shared by the overlay and web/scripts/bench.mjs), web/scripts/bench/views.json, web/scripts/bench/validate.mjs; merged in PR #6 @ 18b04cc | HEADLESS only: CI job `benchmark method validation and Low cold views 1-6` passes (validation scene on Low, Medium, High; two Low cold runs agree exactly on calls and triangles). The overlay lists calls and triangles by pass; `npm test` covers the percentile maths | Everything BENCH-01 still lacks (see Docs/programme status for BENCH-01): Low traversal views 1-6 outside +-2% of the 2026-11-29 baseline for hearthfen (bed position), keep and waste; warm/traversal/disposal runs at Medium and High and the other viewports; exact repeat at Medium and High; no real-device run or overlay screenshot |
| GX-A03 | Zone disposal: stop program and texture growth | **partial** | GX-A02 | — | web/src/game/Game.ts (zone unload behind localStorage veyrmarch.ff.zoneUnload=1, solo only), web/src/game/engine/models.ts, refcount.ts (+ refcount.test.ts), web/src/game/world/collide.ts, web/scripts/zone-soak.mjs; merged in PR #42 @ 9db72cf | HEADLESS Low 1280x720, `node scripts/zone-soak.mjs --laps 2 --unload --idle 130`: growth plateaus after one lap (not a leak); with unloading on, both idle stops hold 42 textures against cold 35 (limit 42); geometries 92 vs 80. Portal re-entry into an unloaded zone, dead-mob respawn timing across an unload and title resume (18 mobs, same keys, 187 calls / 104,750 triangles before and after) checked. Low cold calls and triangles equal the stored baseline; seeded combat logs stay byte-identical | Programs 34 at idle against a Low budget of 28 (cold 31; GX-A06). Visual equivalence not proven: thresholded pixel diffs only, no manual review. 20-minute phone soak not run. With the flag on, an untouched abandoned boss resets on zone reload and the save's grave_king.fight increments (owner accepted). Unloading is off by default |
| GX-A04 | Real-device baseline at every tier | **open** | GX-A01, GX-A02 | D6 | — | — | All of the card |
| GX-A05 | Asset gate in CI (licence, budget, format) | **done** | — | D26 | web/scripts/check-assets.mjs, web/scripts/check-assets.test.mjs, web/scripts/fixtures/asset-gate/, Docs/art/ASSET_REGISTER.csv (class, web_delivery_ok, rights_evidence, placement), Docs/art/ASSET_GATE_EXCEPTIONS.json, Docs/art/ASSET_GATE.md; CI steps `npm run check:assets` and `npm test` | `npm test` (scripts/check-assets.test.mjs): the gate exits 1 on fixtures/asset-gate/bad with one failure per broken rule (no register row, no licence, web_delivery_ok missing/unknown/unsupported, over triangle and texture limits, no LODs, non-KTX2 texture, name, pivot) and exits 0 on fixtures/asset-gate/good. `npm run check:assets` exits 0 on the repository: 31 files, of which 29 pass only by a listed exception (15 with unknown rights waiting on D26; 14 greybox models without LODs, V6 names or KTX2). Limits of the check are listed in Docs/art/ASSET_GATE.md | — |
| GX-A06 | Bring today's Low tier inside budget | **open** | GX-A03 | — | — | — | All of the card |
| GX-B01 | PBR material factory (Standard everywhere) | **open** | GX-A03 | D22 | — | — | All of the card |
| GX-B02 | KTX2 texture pipeline and streaming | **partial** | GX-A05 | — | web/src/game/engine/ktx2.ts, ktx2-manifest.ts, models.ts; web/vite.config.ts (Basis transcoder from three's own copy, written to dist/basis/, no CDN); web/scripts/build-textures.mjs, build-textures.test.mjs, measure-ktx2.mjs; web/public/textures/shared_atlas_*.ktx2 (10 files); flag `veyrmarch.ff.ktx2`, off by default; Docs/graphics/evidence/GX-B02-headless-low.json | With the flag off nothing changes (measured: no KTX2 request, same textures). `npm test` (build-textures.test.mjs): manifest, files and models agree. `npm run check:assets` exits 0 with the 10 KTX2 files registered and no new exception. `node scripts/measure-ktx2.mjs`, HEADLESS (software-rendered Chromium), Low, 3 runs each, standing in the castle: textures on scene materials are 44.62 MB with the flag off (35 textures, five of them 1k RGBA8 model atlases) and 19.29 MB with it on (34 textures, four of them 512 px BC7 atlases, 1.33 MB); sizes are computed from the texture data, not read from a GPU. Title to play 47.6-48.5 s off, 53.2-55.1 s on (slower with the flag); these are not device times. The player's repainted atlas is present in both modes. With the transcoder blocked every model falls back to its embedded image and the totals equal flag off | Only the five existing 1k KayKit colour atlases are converted (ETC1S): no 2k tier, no normal maps so no UASTC, no photographic CC0 set, no region packs or streaming. Tier is chosen at model load, not on a later quality change. Canvas-painted world textures are untouched. Not measured: Medium/High, the Hearthfen slice against the 96/160/512/1024 MB budget, any real device (P1, D1), ASTC/ETC2 phones. Material test board not built, visual gate not approved. A recoloured body (the player) decodes the embedded 1k image as well, so it saves nothing there. ETC1S at 512 px is lossy: the flag-on look has not been reviewed. build-textures.mjs needs ktx (KTX-Software 4.4) and ffmpeg installed by hand; CI does not rebuild the files |
| GX-B03 | Image-based lighting and physical sky | **open** | GX-B01, GX-B02 | — | — | — | All of the card |
| GX-B04 | Grade, exposure and time of day retune | **open** | GX-B03 | D22 | — | — | All of the card |
| GX-B05 | Cascaded shadows and the Low shadow fallback | **open** | GX-A02, GX-B01 | D21 | — | — | All of the card |
| GX-B06 | Terrain splat shader and ground decals | **open** | GX-B01, GX-B02 | — | — | — | All of the card |
| GX-B07 | WebGPU spike (decision input for D23) | **open** | GX-B06, GX-B09 | D23 | — | — | All of the card |
| GX-B08 | Hearthfen vertical slice | **open** | GX-B03, GX-B04, GX-B05, GX-B06, GX-B09, GX-B10 | D22, D24 | — | — | All of the card |
| GX-B09 | Village kit K1 and building assembler | **open** | GX-B01, GX-B02, GX-A05 | D24 | — | — | All of the card |
| GX-C02 | Fortification kit K2 | **open** | GX-B09 | D24 | — | — | All of the card |
| GX-C03 | Interior kits K3/K4 with baked lighting | **open** | GX-B01, GX-B02 | — | — | — | All of the card |
| GX-C04 | Rocks, cliffs and scatter K9 | **open** | GX-B06 | D24 | — | — | All of the card |
| GX-B10 | Foliage system and nature kits K5–K8 | **open** | GX-B01, GX-B02 | — | — | — | All of the card |
| GX-C06 | Water system | **open** | GX-B03 | — | — | — | All of the card |
| GX-C07 | Atmosphere: height fog, in-scattering, shafts | **open** | GX-B04 | — | — | — | All of the card |
| GX-C08 | Regional conversion: Harrenvale | **open** | GX-B09, GX-C02, GX-B08 | — | — | — | All of the card |
| GX-C09 | Regional conversion: Cookie's Castle | **open** | GX-C03 | — | — | — | All of the card |
| GX-C10 | Regional conversion: Blackwood and the Kennels | **open** | GX-C03, GX-B10, GX-B08 | — | — | — | All of the card |
| GX-C11 | Regional conversion: Mire and Keep | **open** | GX-C02, GX-C06, GX-B08 | — | — | — | All of the card |
| GX-C12 | Regional conversion: Wasteland and Citadel | **open** | GX-C03, GX-C04, GX-B10, GX-B08 | — | — | — | All of the card |
| GX-C13 | Region streaming and impostor horizon | **open** | GX-B02, GX-B10 | — | — | — | All of the card |
| GX-D01 | Realistic human base, rig and LODs | **open** | GX-A05, GX-B01 | D22, D24, D25 | — | — | All of the card |
| GX-D02 | Locomotion and combat animation set | **open** | GX-D01 | D25 | — | — | All of the card |
| GX-D03 | NPCs: named and crowd on the base | **open** | GX-D01, GX-D02 | D24 | — | — | All of the card |
| GX-D04 | Soldier and knight families | **open** | GX-D01, GX-D02 | D24 | — | — | All of the card |
| GX-D05 | Undead, goblins and toys | **open** | GX-D01 | D24 | — | — | All of the card |
| GX-D06 | Canines and animals | **open** | GX-A05 | D24 | — | — | All of the card |
| GX-D07 | Shoulder camera and framing | **open** | GX-D01 | D22 | — | — | All of the card |
| GX-D08 | Retire chibi systems | **open** | GX-D03, GX-D04, GX-D05, GX-D06 | — | — | — | All of the card |
| GX-E01 | Grave King concept, model and arena | **open** | GX-D01, GX-C12 | D24, D27 | — | — | All of the card |
| GX-E02 | Finlay model and rampart | **open** | GX-D01, GX-D02, GX-C11 | D24, D27 | — | — | All of the card |
| GX-E03 | Cookie and Boe | **open** | GX-C09, GX-C10 | D24, D27 | — | — | All of the card |
| GX-E04 | Ultra tier | **open** | GX-B05, GX-B10, GX-C06 | D23 | — | — | All of the card |
| GX-E05 | Weather and effects pass | **open** | GX-B06, GX-C07 | — | — | — | All of the card |
| GX-E06 | Boss intros, region arrivals and title scene | **open** | GX-E01, GX-E02, GX-E03 | — | — | — | All of the card |
| GX-F01 | Full VQ and performance verification | **open** | GX-E04, GX-E05, GX-E06, GX-D08, GX-C13 | — | — | — | All of the card |
| GX-F02 | Marketing re-shoot | **open** | GX-F01 | D26 | — | — | All of the card |

## Task cards

### GX-A01 — Fixed VQ scenes and capture script

| Field | Value |
| --- | --- |
| ID | GX-A01 |
| Title | Fixed VQ scenes and capture script |
| Phase | A |
| Priority | P0 |
| Lane | QA |
| Outcome | Every graphics change can be judged on the same 34 cameras |
| Evidence (today) | Captures today use ad-hoc views (scripts/shots.mjs, the audit's capture.mjs); dusk/night looked like day; weather is not scriptable; Medium/High could not be captured headless |
| Approach | Store the 34 cameras (27 regional, 4 boss, 3 character) with zone, x, z, yaw, hour, weather, seed in JSON; extend the harness with setWeather and a settle-until-lighting-stable wait; write vq.mjs that captures a scene list at a tier/viewport and writes a contact sheet and before/after pairs; define the 9 'GX-A01 defines' cameras from ENVIRONMENT_AND_WORLD_VISUAL_TRANSFORMATION.md §3 |
| Files touched | `web/src/game/Game.ts`, `web/scripts/shots.mjs`, `web/scripts/lib/harness.mjs` |
| New files | `web/scripts/vq-scenes.json`, `web/scripts/vq.mjs` |
| Assets and licence | None (code only) |
| Depends on | — |
| Owner decisions | — |
| Acceptance | vq.mjs captures all 34 scenes at Low headless and on a real desktop GPU at High; night scene is visibly night after settle or a bug is filed |
| Visual gate | Baseline set committed under Docs/graphics/evidence/<date>/ for High (desktop GPU) and Low/Medium (a named phone) |
| Performance | None (tooling) |
| Device testing | Desktop GPU + one named phone |
| Risk, rollback, supersedes | Low. Hook is dev-only (__veyr). Supersedes nothing; extends V5 BENCH views |

### GX-A02 — Per-pass counters merged (finish BENCH-01)

| Field | Value |
| --- | --- |
| ID | GX-A02 |
| Title | Per-pass counters merged (finish BENCH-01) |
| Phase | A |
| Priority | P0 |
| Lane | RN |
| Outcome | Medium/High/Ultra counts are trustworthy |
| Evidence (today) | V5: Medium reported Low's exact counts because renderer.info resets per render call; feature/BENCH-01-per-pass (966f479) is unmerged |
| Approach | Review and merge feature/BENCH-01-per-pass (engine/tag.ts); report main/shadow/post per pass in __veyr.perf() and the perf HUD |
| Files touched | `web/src/game/Game.ts`, `web/src/game/engine/post.ts`, `web/src/game/engine/perfhud.ts` |
| New files | `web/src/game/engine/tag.ts` |
| Assets and licence | None (code only) |
| Depends on | — |
| Owner decisions | — |
| Acceptance | Per-pass counts printed for all tiers; Medium count differs from Low by the shadow and post passes |
| Visual gate | None |
| Performance | Instrumentation overhead < 0.2 ms on D1 |
| Device testing | D1 desktop |
| Risk, rollback, supersedes | Low. Same as V5 BENCH-01; this card tracks its merge for the graphics lane |

### GX-A03 — Zone disposal: stop program and texture growth

| Field | Value |
| --- | --- |
| ID | GX-A03 |
| Title | Zone disposal: stop program and texture growth |
| Phase | A |
| Priority | P0 |
| Lane | RN |
| Outcome | Long sessions do not degrade; budgets measured per zone are real |
| Evidence (today) | Low capture across zones: programs 36 -> 57, textures 292 -> 1,114 in one session (low-1280-stats.json) |
| Approach | Track every geometry/material/texture created per zone; dispose on unload; remove numeric values from customProgramCacheKey (V5 PERF-04 rule); add a test that loads all zones and returns to Hearthfen |
| Files touched | `web/src/game/world/zone.ts`, `web/src/game/engine/kit.ts`, `web/src/game/engine/materials.ts`, `web/src/game/Game.ts` |
| New files | `web/scripts/zone-soak.mjs` |
| Assets and licence | None (code only) |
| Depends on | GX-A02 |
| Owner decisions | — |
| Acceptance | After six zones and a return: textures <= +20% over cold, programs <= tier budget |
| Visual gate | VQ scenes unchanged (pixel diff within noise at Low) |
| Performance | Meets PERF-03 rule |
| Device testing | Headless counts + one phone soak of 20 min |
| Risk, rollback, supersedes | Medium: disposal bugs can drop live resources. Behind a dev flag for one release. Overlaps V5 PERF-03/PERF-04 — implements them |

### GX-A04 — Real-device baseline at every tier

| Field | Value |
| --- | --- |
| ID | GX-A04 |
| Title | Real-device baseline at every tier |
| Phase | A |
| Priority | P0 |
| Lane | QA |
| Outcome | A truthful frame-time baseline before the look changes |
| Evidence (today) | No real-device frame time exists (V5 P0-09 blocked on D6); headless cannot be used |
| Approach | Run vq.mjs scenes with the perf log on each available device; record per GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §4 |
| Files touched | `Docs/perf/README.md` |
| New files | `Docs/perf/DEVICE_BASELINE_<date>.md` |
| Assets and licence | None (code only) |
| Depends on | GX-A01, GX-A02 |
| Owner decisions | D6 |
| Acceptance | p50/p95/p99 per tier per view on at least D1, D2 and one phone |
| Visual gate | None |
| Performance | This is the baseline |
| Device testing | D1, D2, P1–P5 as available |
| Risk, rollback, supersedes | Low. Blocked in part by D6; partial evidence is filed and labelled |

### GX-A05 — Asset gate in CI (licence, budget, format)

| Field | Value |
| --- | --- |
| ID | GX-A05 |
| Title | Asset gate in CI (licence, budget, format) |
| Phase | A |
| Priority | P0 |
| Lane | ART |
| Outcome | No asset reaches main without licence, web-delivery right, budget and format |
| Evidence (today) | ASSET_REGISTER.csv has no web_delivery_ok column; key and zone art provenance is 'ask owner' |
| Approach | Extend check-assets.mjs: register row required, web_delivery_ok in {yes, confirmed}, triangle and texture limits per class, LOD presence, KTX2 for textures, naming |
| Files touched | `web/scripts/check-assets.mjs`, `Docs/art/ASSET_REGISTER.csv` |
| New files | — |
| Assets and licence | Register only |
| Depends on | — |
| Owner decisions | D26 |
| Acceptance | CI fails on a test asset missing a licence or over budget; passes on current assets with documented exceptions |
| Visual gate | None |
| Performance | Prevents budget drift |
| Device testing | CI |
| Risk, rollback, supersedes | Low. Extends V5 A-11 |

### GX-A06 — Bring today's Low tier inside budget

| Field | Value |
| --- | --- |
| ID | GX-A06 |
| Title | Bring today's Low tier inside budget |
| Phase | A |
| Priority | P0 |
| Lane | RN |
| Outcome | Room for new art: Low inside 120 calls / 250k triangles on all views |
| Evidence (today) | 14 of 17 views over budget; Hearthfen square 254 calls / 779k triangles |
| Approach | Execute V5 G-13 (merge village statics per chunk), G-12a (forest triangles), P0-12 (off-screen actors) and grass density by tier; verify with headless Low counts |
| Files touched | `web/src/game/engine/kit.ts`, `web/src/game/world/props.ts`, `web/src/game/world/overworld.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-A03 |
| Owner decisions | — |
| Acceptance | All 34 VQ scenes at Low <= 120 calls and <= 250k main-pass triangles |
| Visual gate | Low VQ scenes approved as 'same or better' |
| Performance | Low budget met in counts |
| Device testing | Headless counts + one phone frame-time check |
| Risk, rollback, supersedes | Medium: visible thinning. Tracks V5 G-13/G-12a/P0-12, does not duplicate them |

### GX-B01 — PBR material factory (Standard everywhere)

| Field | Value |
| --- | --- |
| ID | GX-B01 |
| Title | PBR material factory (Standard everywhere) |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Surfaces respond to light like their material |
| Evidence (today) | Lambert 56 / Phong 15 constructions; no roughness or specular |
| Approach | Implement mat(role, look) (V5 §4.4) on MeshStandardMaterial with a Low variant; looks as uniforms/attributes; retire the 'painted' chunk on Medium+; port windy/water/rim/height-fog chunks onto Standard as renderer-neutral includes |
| Files touched | `web/src/game/engine/materials.ts`, `web/src/game/engine/kit.ts`, `web/src/game/engine/rig.ts`, `web/src/game/world/props.ts` |
| New files | `web/src/game/engine/chunks/` |
| Assets and licence | None (code only) |
| Depends on | GX-A03 |
| Owner decisions | D22 |
| Acceptance | No Lambert/Phong outside the Low variant; program counts within budget at cold start |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | Programs <= 28/44/52/60; no p95 regression > 5% on D1 |
| Device testing | D1, D2, one phone |
| Risk, rollback, supersedes | Medium. Flag gfx.pbr; rollback = old factory. Supersedes V5 G-02 intent ('painted-real') |

### GX-B02 — KTX2 texture pipeline and streaming

| Field | Value |
| --- | --- |
| ID | GX-B02 |
| Title | KTX2 texture pipeline and streaming |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Photographic textures without exhausting phone memory |
| Evidence (today) | No KTX2; textures are canvas-painted |
| Approach | Add KTX2Loader with Basis transcoder in a worker; build step converts source PNG to UASTC (normals) / ETC1S (colour) at 2k/1k/512; per-tier resolution selection; region packs |
| Files touched | `web/src/game/engine/models.ts`, `web/src/game/engine/textures.ts`, `web/vite.config.ts` |
| New files | `web/scripts/build-textures.mjs` |
| Assets and licence | CC0 test set (Poly Haven/ambientCG) |
| Depends on | GX-A05 |
| Owner decisions | — |
| Acceptance | A 1k texture set loads on all tiers; GPU memory within the V6 budget for the Hearthfen slice |
| Visual gate | Material test board scene approved |
| Performance | Texture memory <= 96/160/512/1024 MB |
| Device testing | P1 and D1 |
| Risk, rollback, supersedes | Medium. Fallback to PNG if transcoder fails. Implements V5 A-10 |

### GX-B03 — Image-based lighting and physical sky

| Field | Value |
| --- | --- |
| ID | GX-B03 |
| Title | Image-based lighting and physical sky |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Scenes lit by their sky; metal and wet surfaces read |
| Evidence (today) | No scene.environment, no PMREM; hemisphere fill only |
| Approach | Per-region HDRI (CC0) or baked sky → PMREM; time-of-day blending between 3–4 baked probes; SH for Low; sky dome matched to the IBL |
| Files touched | `web/src/game/engine/sky.ts`, `web/src/game/Game.ts` |
| New files | `web/src/game/engine/ibl.ts` |
| Assets and licence | Poly Haven HDRIs (CC0) |
| Depends on | GX-B01, GX-B02 |
| Owner decisions | — |
| Acceptance | Metal, stone and water show sky reflection on Medium+; Low uses SH |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | IBL cost < 0.3 ms on D1 |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Low. Implements V5 G-01 |

### GX-B04 — Grade, exposure and time of day retune

| Field | Value |
| --- | --- |
| ID | GX-B04 |
| Title | Grade, exposure and time of day retune |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Real blacks; night is night; light tells the time |
| Evidence (today) | Grade lifts shadows ('never as black', post.ts ≈ 68); dusk and night captures read as day |
| Approach | Remove lifted toe; evaluate ACES vs AgX on skin/foliage; exposure table per region and hour; night lighting per GRAPHICS_ART_DIRECTION_V6.md §4 |
| Files touched | `web/src/game/engine/post.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-B03 |
| Owner decisions | D22 |
| Acceptance | VQ dusk and night scenes approved as reading correctly |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | Grade pass cost unchanged |
| Device testing | D2 + a phone in a dark room |
| Risk, rollback, supersedes | Low. Supersedes the painterly grade intent of V5 §1 |

### GX-B05 — Cascaded shadows and the Low shadow fallback

| Field | Value |
| --- | --- |
| ID | GX-B05 |
| Title | Cascaded shadows and the Low shadow fallback |
| Phase | B |
| Priority | P1 |
| Lane | RN |
| Outcome | Objects sit in the world on every tier |
| Evidence (today) | Single 1024/4096 map; no shadows on Low |
| Approach | three/addons CSM with 2/3/4 cascades by tier; Low: blob decals + one actor shadow (D21 option c); casters filtered by size |
| Files touched | `web/src/game/Game.ts` |
| New files | `web/src/game/engine/shadows.ts` |
| Assets and licence | None (code only) |
| Depends on | GX-A02, GX-B01 |
| Owner decisions | D21 |
| Acceptance | Shadow pass within per-pass budget at each tier |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | Medium shadow pass <= 55 calls / 150k triangles |
| Device testing | P2/P3 and D1 |
| Risk, rollback, supersedes | Medium. Implements V5 G-03; D21 decides the fallback |

### GX-B06 — Terrain splat shader and ground decals

| Field | Value |
| --- | --- |
| ID | GX-B06 |
| Title | Terrain splat shader and ground decals |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Ground reads as grass, mud, stone and leaf litter |
| Evidence (today) | Vertex-colour grid, STEP 2 m |
| Approach | Height-blended 4–8 layer splat with macro variation and triplanar on steep slopes; splat maps per region; decal system for ruts, puddles, leaves |
| Files touched | `web/src/game/engine/terrain.ts`, `web/src/game/world/overworld.ts` |
| New files | `web/src/game/engine/decals.ts` |
| Assets and licence | CC0 ground sets |
| Depends on | GX-B01, GX-B02 |
| Owner decisions | — |
| Acceptance | Hearthfen ground painted; no visible tiling at 30 m |
| Visual gate | VQ-over-1..3 approved |
| Performance | Terrain <= 3 draw calls per chunk |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium. Implements V5 G-10 |

### GX-B07 — WebGPU spike (decision input for D23)

| Field | Value |
| --- | --- |
| ID | GX-B07 |
| Title | WebGPU spike (decision input for D23) |
| Phase | B |
| Priority | P2 |
| Lane | RN |
| Outcome | A measured answer to 'should we move to WebGPURenderer?' |
| Evidence (today) | Researched: WebGPURenderer falls back to WebGL2; EffectComposer unsupported; ~6 GLSL chunk families to port |
| Approach | Port the Hearthfen square view (terrain, one kit building, foliage, IBL, post) to WebGPURenderer + TSL behind a flag; measure on D1, D2, P3, P4 and on the WebGL2 fallback |
| Files touched | `web/src/game/Game.ts` |
| New files | `web/src/game/engine/webgpu/` |
| Assets and licence | Hearthfen slice assets |
| Depends on | GX-B06, GX-B09 |
| Owner decisions | D23 |
| Acceptance | Report with frame times and density headroom; recommendation for D23 |
| Visual gate | Side-by-side with WebGL2 at the same camera |
| Performance | Measured, not assumed |
| Device testing | D1, D2, P3, P4 |
| Risk, rollback, supersedes | Low (spike, flag-only, never shipped by default). Replaces V5 G-07's scope for renderer choice |

### GX-B08 — Hearthfen vertical slice

| Field | Value |
| --- | --- |
| ID | GX-B08 |
| Title | Hearthfen vertical slice |
| Phase | B |
| Priority | P0 |
| Lane | ART |
| Outcome | One region proves the whole pipeline at the target look |
| Evidence (today) | Owner rejects the current look; no region has been converted |
| Approach | Hearthfen square, creek and forest edge rebuilt with K1/K5/K9/K10/K11 v1, splat, IBL, grade, CSM; placeholder player until GX-D01 |
| Files touched | `web/src/game/world/overworld.ts`, `web/src/game/world/props.ts` |
| New files | `web/public/assets/regions/over/` |
| Assets and licence | CC0 materials and HDRIs; in-house kit v1 (T0) |
| Depends on | GX-B03, GX-B04, GX-B05, GX-B06, GX-B09, GX-B10 |
| Owner decisions | D22, D24 |
| Acceptance | VQ #1 passed (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6.4) |
| Visual gate | VQ-over-1..3 plus the 3 character scenes; owner approval |
| Performance | Low/Medium/High budgets met in Hearthfen |
| Device testing | D1, D2, P2/P3 |
| Risk, rollback, supersedes | High (first real test). Gate for T1 art spend (D24) |

### GX-B09 — Village kit K1 and building assembler

| Field | Value |
| --- | --- |
| ID | GX-B09 |
| Title | Village kit K1 and building assembler |
| Phase | B |
| Priority | P0 |
| Lane | ART |
| Outcome | Villages look built, not assembled from boxes |
| Evidence (today) | cottage() builds houses from BoxGeometry/boxUV, no bevels |
| Approach | Author K1 in Blender on a 0.5 m grid with a 2048 trim sheet; rewrite props.ts building functions as assemblers reading a building description; merge per chunk |
| Files touched | `web/src/game/world/props.ts`, `web/src/game/world/layout.ts` |
| New files | `Assets/source/kits/K1/`, `web/public/assets/kits/K1/` |
| Assets and licence | In-house on CC0 materials (T0) or one commissioned kit (T2) |
| Depends on | GX-B01, GX-B02, GX-A05 |
| Owner decisions | D24 |
| Acceptance | All Hearthfen buildings use K1; calls per village chunk <= V5 budget |
| Visual gate | VQ-over-1, VQ-kingdom-1 approved |
| Performance | Village chunk merged to <= 8 calls |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | High (volume). Implements V5 A-20 with the V6 look |

### GX-C02 — Fortification kit K2

| Field | Value |
| --- | --- |
| ID | GX-C02 |
| Title | Fortification kit K2 |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Castles and walls look like stone that has stood for centuries |
| Evidence (today) | Towers are clean cylinders; walls repeat one tile texture |
| Approach | Author K2 with broken variants; apply to kingdom walls, castle exterior, keep |
| Files touched | `web/src/game/world/zones/kingdom.ts`, `web/src/game/world/zones/keep.ts` |
| New files | `Assets/source/kits/K2/`, `web/public/assets/kits/K2/` |
| Assets and licence | In-house on CC0 / commission (T2) |
| Depends on | GX-B09 |
| Owner decisions | D24 |
| Acceptance | Harrenvale walls, gatehouse and keep use K2 |
| Visual gate | VQ-kingdom-1..3, VQ-keep-1..3 approved |
| Performance | Within region budget |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C03 — Interior kits K3/K4 with baked lighting

| Field | Value |
| --- | --- |
| ID | GX-C03 |
| Title | Interior kits K3/K4 with baked lighting |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Interiors look lit by fire and windows |
| Evidence (today) | Flat brick planes, grid floors, uniform light (kennel, castle, citadel) |
| Approach | Author K3 gothic and K4 kennel; bake lightmaps in Blender Cycles; light probes for actors |
| Files touched | `web/src/game/world/dungeon.ts`, `web/src/game/world/zones/kennel.ts`, `web/src/game/world/zones/citadel.ts` |
| New files | `Assets/source/kits/K3/`, `Assets/source/kits/K4/` |
| Assets and licence | In-house on CC0 |
| Depends on | GX-B01, GX-B02 |
| Owner decisions | — |
| Acceptance | Castle, kennel, keep and citadel interiors converted |
| Visual gate | VQ-castle-1, VQ-kennel-1, VQ-citadel-1 approved |
| Performance | Interior calls <= budget |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium. Implements V5 G-16/A-23 |

### GX-C04 — Rocks, cliffs and scatter K9

| Field | Value |
| --- | --- |
| ID | GX-C04 |
| Title | Rocks, cliffs and scatter K9 |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Stone looks like stone |
| Evidence (today) | rockGeo() is procedural |
| Approach | 6 boulders, 4 cliff faces, scree; triplanar blend into terrain; LOD + impostor |
| Files touched | `web/src/game/engine/kit.ts` |
| New files | `web/public/assets/kits/K9/` |
| Assets and licence | CC0 scans (Poly Haven) or Fab after written web-delivery confirmation |
| Depends on | GX-B06 |
| Owner decisions | D24 |
| Acceptance | All procedural rocks replaced |
| Visual gate | VQ-over-2, VQ-hunt-1, VQ-waste-1 approved |
| Performance | Within triangle budget via LOD |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Low. Implements V5 A-21 |

### GX-B10 — Foliage system and nature kits K5–K8

| Field | Value |
| --- | --- |
| ID | GX-B10 |
| Title | Foliage system and nature kits K5–K8 |
| Phase | B |
| Priority | P0 |
| Lane | RN |
| Outcome | Forests with character per region; grass that moves |
| Evidence (today) | treeGeo() cone trunks with spike roots; uniform lime grass |
| Approach | Authored trees with 3 LODs + octahedral impostors in ChunkBatch slots; grass sets with density maps, colour variation, wind; region kits K5–K8 |
| Files touched | `web/src/game/engine/kit.ts`, `web/src/game/world/overworld.ts`, `web/src/game/world/zones/hunt.ts`, `web/src/game/world/zones/mire.ts`, `web/src/game/world/zones/waste.ts` |
| New files | `web/src/game/engine/impostor.ts`, `web/public/assets/kits/K5/` |
| Assets and licence | CC0 scans + in-house |
| Depends on | GX-B01, GX-B02 |
| Owner decisions | — |
| Acceptance | All regions use kit vegetation; densities per tier as specified |
| Visual gate | VQ-over-3, VQ-hunt-1..2, VQ-mire-1 approved |
| Performance | Forest-edge view within Low budget |
| Device testing | P1, D1 |
| Risk, rollback, supersedes | High (performance). Implements V5 G-11/G-12/A-22 |

### GX-C06 — Water system

| Field | Value |
| --- | --- |
| ID | GX-C06 |
| Title | Water system |
| Phase | C |
| Priority | P1 |
| Lane | RN |
| Outcome | Streams, ponds and the mire look like water |
| Evidence (today) | Blue sheet with a 256 canvas normal map |
| Approach | Depth colour/absorption, two-map normals + flow map, IBL Fresnel, foam at intersections, reflection on High, refraction on Ultra; mire variant |
| Files touched | `web/src/game/engine/kit.ts` |
| New files | `web/src/game/engine/water.ts` |
| Assets and licence | CC0 normal maps |
| Depends on | GX-B03 |
| Owner decisions | — |
| Acceptance | Creek and mire converted |
| Visual gate | VQ-over-2, VQ-mire-2 approved |
| Performance | Water <= 1 ms on D1 High |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C07 — Atmosphere: height fog, in-scattering, shafts

| Field | Value |
| --- | --- |
| ID | GX-C07 |
| Title | Atmosphere: height fog, in-scattering, shafts |
| Phase | C |
| Priority | P1 |
| Lane | RN |
| Outcome | Distance reads as air |
| Evidence (today) | FogExp2 beige; shafts only in the High grade |
| Approach | Unified height/distance fog with sun in-scattering; fog cards in hollows; cheap shafts on High |
| Files touched | `web/src/game/engine/post.ts`, `web/src/game/engine/kit.ts`, `web/src/game/Game.ts` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-B04 |
| Owner decisions | — |
| Acceptance | Per-region fog settings tuned |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | < 0.5 ms on D1 |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Low. Implements V5 G-05/G-14 atmosphere parts |

### GX-C08 — Regional conversion: Harrenvale

| Field | Value |
| --- | --- |
| ID | GX-C08 |
| Title | Regional conversion: Harrenvale |
| Phase | C |
| Priority | P0 |
| Lane | ART |
| Outcome | The market town reads as a busy fortified town |
| Evidence (today) | Empty grey square; clean towers |
| Approach | Apply K1/K2/K10/K11; cobbles with gutters; market dressing |
| Files touched | `web/src/game/world/zones/kingdom.ts` |
| New files | `web/public/assets/regions/kingdom/` |
| Assets and licence | Kits |
| Depends on | GX-B09, GX-C02, GX-B08 |
| Owner decisions | — |
| Acceptance | VQ-kingdom-1..3 approved |
| Visual gate | VQ-kingdom-1..3 |
| Performance | Region budget met |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C09 — Regional conversion: Cookie's Castle

| Field | Value |
| --- | --- |
| ID | GX-C09 |
| Title | Regional conversion: Cookie's Castle |
| Phase | C |
| Priority | P0 |
| Lane | ART |
| Outcome | The nursery is uncanny, not cute |
| Evidence (today) | Bright toy props, square tiles |
| Approach | Apply K3 + aged antique nursery props; dust and window light |
| Files touched | `web/src/game/world/dungeon.ts` |
| New files | `web/public/assets/regions/castle/` |
| Assets and licence | In-house |
| Depends on | GX-C03 |
| Owner decisions | — |
| Acceptance | VQ-castle-1..3 approved |
| Visual gate | VQ-castle-1..3 |
| Performance | Interior budget met |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium (tone) |

### GX-C10 — Regional conversion: Blackwood and the Kennels

| Field | Value |
| --- | --- |
| ID | GX-C10 |
| Title | Regional conversion: Blackwood and the Kennels |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Cold pine forest and torchlit kennel runs |
| Evidence (today) | No pines; box platform; flat brick |
| Approach | Apply K6/K9/K2 ruin; K4/K3 for the kennels |
| Files touched | `web/src/game/world/zones/hunt.ts`, `web/src/game/world/zones/kennel.ts` |
| New files | `web/public/assets/regions/hunt/`, `web/public/assets/regions/kennel/` |
| Assets and licence | Kits |
| Depends on | GX-C03, GX-B10, GX-B08 |
| Owner decisions | — |
| Acceptance | VQ-hunt-1..3 and VQ-kennel-1..3 approved |
| Visual gate | VQ-hunt-*, VQ-kennel-* |
| Performance | Region budgets met |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C11 — Regional conversion: Mire and Keep

| Field | Value |
| --- | --- |
| ID | GX-C11 |
| Title | Regional conversion: Mire and Keep |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Pity and rot in the mire; a broken keep in the rain |
| Evidence (today) | Sheet water, perfect planks; dark grid court |
| Approach | Apply K1 stilt/K7/water; K2/K3 for the keep |
| Files touched | `web/src/game/world/zones/mire.ts`, `web/src/game/world/zones/keep.ts` |
| New files | `web/public/assets/regions/mire/`, `web/public/assets/regions/keep/` |
| Assets and licence | Kits |
| Depends on | GX-C02, GX-C06, GX-B08 |
| Owner decisions | — |
| Acceptance | VQ-mire-1..3 and VQ-keep-1..3 approved |
| Visual gate | VQ-mire-*, VQ-keep-* |
| Performance | Region budgets met |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C12 — Regional conversion: Wasteland and Citadel

| Field | Value |
| --- | --- |
| ID | GX-C12 |
| Title | Regional conversion: Wasteland and Citadel |
| Phase | C |
| Priority | P1 |
| Lane | ART |
| Outcome | Grief and ash; a throne hall of the dead |
| Evidence (today) | Smooth grey ground, tube ribs, teal disc; red carpet hall |
| Approach | Apply K8/K9/K1 ruined; K3 decayed gothic; bone material |
| Files touched | `web/src/game/world/zones/waste.ts`, `web/src/game/world/zones/citadel.ts` |
| New files | `web/public/assets/regions/waste/`, `web/public/assets/regions/citadel/` |
| Assets and licence | Kits |
| Depends on | GX-C03, GX-C04, GX-B10, GX-B08 |
| Owner decisions | — |
| Acceptance | VQ-waste-1..3 and VQ-citadel-1..3 approved |
| Visual gate | VQ-waste-*, VQ-citadel-* |
| Performance | Region budgets met |
| Device testing | D1, one phone |
| Risk, rollback, supersedes | Medium |

### GX-C13 — Region streaming and impostor horizon

| Field | Value |
| --- | --- |
| ID | GX-C13 |
| Title | Region streaming and impostor horizon |
| Phase | C |
| Priority | P1 |
| Lane | RN |
| Outcome | Regions load fast and show the next landmark on the horizon |
| Evidence (today) | Zones load whole; no impostors |
| Approach | Region packs with priority loading; landmark impostors (V5 G-14) |
| Files touched | `web/src/game/world/zone.ts`, `web/src/game/engine/models.ts` |
| New files | `web/src/game/engine/stream.ts` |
| Assets and licence | None (code only) |
| Depends on | GX-B02, GX-B10 |
| Owner decisions | — |
| Acceptance | Download and time-to-control budgets met (V6 §1.1) |
| Visual gate | VQ-castle-3, VQ-waste-3 approved |
| Performance | First download <= 15 MB Low |
| Device testing | P1 on 4G profile |
| Risk, rollback, supersedes | Medium. Implements V5 P0-13/G-14 |

### GX-D01 — Realistic human base, rig and LODs

| Field | Value |
| --- | --- |
| ID | GX-D01 |
| Title | Realistic human base, rig and LODs |
| Phase | D |
| Priority | P0 |
| Lane | ART |
| Outcome | The player no longer looks like a toy |
| Evidence (today) | KayKit chibi player (≈ 6.6k tris, palette texture, 41 joints) |
| Approach | Route C1 (commission) per CHARACTER_AND_ANIMATION_TRANSFORMATION.md §3; ≈ 60-joint rig with KayKit names as aliases; LOD0–3 |
| Files touched | `web/src/game/engine/models.ts` |
| New files | `Assets/source/characters/base/`, `web/public/assets/characters/base/` |
| Assets and licence | Commission (T1) — owner approval and quote required |
| Depends on | GX-A05, GX-B01 |
| Owner decisions | D22, D24, D25 |
| Acceptance | Male/female bases with 8 heads pass the asset gate and VQ character scenes |
| Visual gate | VQ-char-1..3 approved |
| Performance | Within character budgets per tier |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | High (cost, lead time). Supersedes V5 A-01/A-02 skeleton strategy |

### GX-D02 — Locomotion and combat animation set

| Field | Value |
| --- | --- |
| ID | GX-D02 |
| Title | Locomotion and combat animation set |
| Phase | D |
| Priority | P0 |
| Lane | AN |
| Outcome | The player moves with weight |
| Evidence (today) | KayKit clips authored for chibi proportions; code poses |
| Approach | Licence one mocap library (A1) after the web-delivery check; retime attacks to the combat data windows; starts/stops/turns; foot IK |
| Files touched | `web/src/game/engine/models.ts`, `web/src/game/Game.ts` |
| New files | `web/public/assets/anim/` |
| Assets and licence | Mocap library — owner approval required |
| Depends on | GX-D01 |
| Owner decisions | D25 |
| Acceptance | All gameplay actions mapped; combat windows unchanged (combat tests pass) |
| Visual gate | Recorded clips of locomotion and a combat sequence approved |
| Performance | Mixer cost within budget for 12 actors on P1 |
| Device testing | P1, D1 |
| Risk, rollback, supersedes | High. Requires V5 Stage 1 combat contract. Supersedes V5 N-01/N-03/N-05 sources, keeps their goals |

### GX-D03 — NPCs: named and crowd on the base

| Field | Value |
| --- | --- |
| ID | GX-D03 |
| Title | NPCs: named and crowd on the base |
| Phase | D |
| Priority | P1 |
| Lane | ART |
| Outcome | Villages are populated by people, not mascots |
| Evidence (today) | buildHuman primitives for villagers |
| Approach | Named NPC heads/costumes; crowd randomiser over regional costume sets |
| Files touched | `web/src/game/play/npcs.ts`, `web/src/game/engine/rig.ts` |
| New files | `web/public/assets/characters/npc/` |
| Assets and licence | Commission (heads) + in-house costumes |
| Depends on | GX-D01, GX-D02 |
| Owner decisions | D24 |
| Acceptance | All Hearthfen and Harrenvale NPCs converted |
| Visual gate | VQ-over-1, VQ-kingdom-1, VQ-char-2..3 approved |
| Performance | Crowd LODs keep budgets |
| Device testing | P1, D1 |
| Risk, rollback, supersedes | Medium. Implements V5 A-24 at the V6 look |

### GX-D04 — Soldier and knight families

| Field | Value |
| --- | --- |
| ID | GX-D04 |
| Title | Soldier and knight families |
| Phase | D |
| Priority | P1 |
| Lane | ART |
| Outcome | Guards and knights look armoured, not chibi |
| Evidence (today) | KayKit knights/barbarians |
| Approach | Footman, archer, black-plate knight on the base |
| Files touched | `web/src/game/play/mobs.ts` |
| New files | `web/public/assets/characters/soldiers/` |
| Assets and licence | Commission or in-house on base |
| Depends on | GX-D01, GX-D02 |
| Owner decisions | D24 |
| Acceptance | Keep and citadel humanoid foes converted |
| Visual gate | VQ-keep-1, VQ-citadel-1 approved |
| Performance | Within budgets |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Medium. Implements V5 A-04 for humans |

### GX-D05 — Undead, goblins and toys

| Field | Value |
| --- | --- |
| ID | GX-D05 |
| Title | Undead, goblins and toys |
| Phase | D |
| Priority | P1 |
| Lane | ART |
| Outcome | Foe families look distinct and grounded |
| Evidence (today) | KayKit skeletons; buildHuman goblins with headScale 1.4; primitive toys |
| Approach | Briefs in CHARACTER_AND_ANIMATION_TRANSFORMATION.md §4 |
| Files touched | `web/src/game/play/mobs.ts`, `web/src/game/engine/rig.ts` |
| New files | `web/public/assets/characters/foes/` |
| Assets and licence | Commission (T1/T2) |
| Depends on | GX-D01 |
| Owner decisions | D24 |
| Acceptance | All non-boss humanoid foes converted |
| Visual gate | Foe line-up board approved |
| Performance | Within budgets |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Medium |

### GX-D06 — Canines and animals

| Field | Value |
| --- | --- |
| ID | GX-D06 |
| Title | Canines and animals |
| Phase | D |
| Priority | P1 |
| Lane | ART |
| Outcome | Wolves and hounds move and look like animals |
| Evidence (today) | Quaternius flat-colour GLBs; buildQuad primitives |
| Approach | Canine base + 3 variants with fur cards; deer/stag/horse later |
| Files touched | `web/src/game/play/mobs.ts`, `web/src/game/engine/rig.ts` |
| New files | `web/public/assets/creatures/` |
| Assets and licence | Commission or licensed realistic base (web-delivery check) |
| Depends on | GX-A05 |
| Owner decisions | D24 |
| Acceptance | Wolf, black wolf and kennel hound converted with their animation set |
| Visual gate | VQ-hunt-2 approved; creature board approved |
| Performance | Within budgets |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Medium. Implements V5 N-06 |

### GX-D07 — Shoulder camera and framing

| Field | Value |
| --- | --- |
| ID | GX-D07 |
| Title | Shoulder camera and framing |
| Phase | D |
| Priority | P0 |
| Lane | RN |
| Outcome | The world, not the player, fills the frame |
| Evidence (today) | camDist 5.6 m, +3 m, centred; portrait 7.2 m |
| Approach | Values per GRAPHICS_ART_DIRECTION_V6.md §7; combat framing; collision; phone playtests |
| Files touched | `web/src/game/Game.ts` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-D01 |
| Owner decisions | D22 |
| Acceptance | Playtest on a phone: targeting and readability not worse (3 testers) |
| Visual gate | VQ-char-1, VQ-over-1 approved |
| Performance | None |
| Device testing | P2/P3 + D1 |
| Risk, rollback, supersedes | Medium (gameplay feel). Flag cam.v6; old camera selectable for one release |

### GX-D08 — Retire chibi systems

| Field | Value |
| --- | --- |
| ID | GX-D08 |
| Title | Retire chibi systems |
| Phase | D |
| Priority | P2 |
| Lane | RN |
| Outcome | No chibi model can appear by accident |
| Evidence (today) | KayKit and procedural rigs are fallbacks during loading |
| Approach | Replace fallbacks with LOD3 impostors or a neutral silhouette; remove KayKit GLBs from public/ once unused |
| Files touched | `web/src/game/engine/models.ts`, `web/src/game/engine/rig.ts`, `web/public/models` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-D03, GX-D04, GX-D05, GX-D06 |
| Owner decisions | — |
| Acceptance | grep shows no runtime use of adv_*/skeleton_* GLBs or buildHuman for visible actors |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | Download shrinks by the retired files |
| Device testing | Headless + D1 |
| Risk, rollback, supersedes | Low |

### GX-E01 — Grave King concept, model and arena

| Field | Value |
| --- | --- |
| ID | GX-E01 |
| Title | Grave King concept, model and arena |
| Phase | E |
| Priority | P0 |
| Lane | ART |
| Outcome | The final boss is the image people screenshot |
| Evidence (today) | KayKit skeleton_warrior ×2.35 with a code crown (graveking.ts line 21) |
| Approach | Concept → owner approval (D27) → model/rig/clips per brief §5.4; throne of grave markers; cloak of names |
| Files touched | `web/src/game/play/bosses/graveking.ts`, `web/src/game/world/zones/citadel.ts` |
| New files | `web/public/assets/bosses/grave_king/` |
| Assets and licence | Commission (T1) — owner approval and quote required |
| Depends on | GX-D01, GX-C12 |
| Owner decisions | D24, D27 |
| Acceptance | Boss fight playable with unchanged mechanics; VQ boss scenes approved |
| Visual gate | VQ-boss-grave_king intro and fight approved |
| Performance | Arena within budget |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | High (cost). Supersedes V5 A-08 |

### GX-E02 — Finlay model and rampart

| Field | Value |
| --- | --- |
| ID | GX-E02 |
| Title | Finlay model and rampart |
| Phase | E |
| Priority | P0 |
| Lane | ART |
| Outcome | A man, not a mascot |
| Evidence (today) | Procedural buildHuman + plate |
| Approach | Brief §5.3; helm-off phase 2 face |
| Files touched | `web/src/game/play/bosses/finlay.ts`, `web/src/game/world/zones/keep.ts` |
| New files | `web/public/assets/bosses/finlay/` |
| Assets and licence | Commission (T1) |
| Depends on | GX-D01, GX-D02, GX-C11 |
| Owner decisions | D24, D27 |
| Acceptance | Fight playable, mechanics unchanged |
| Visual gate | VQ-boss-finlay approved |
| Performance | Within budget |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Medium. Supersedes V5 A-07 |

### GX-E03 — Cookie and Boe

| Field | Value |
| --- | --- |
| ID | GX-E03 |
| Title | Cookie and Boe |
| Phase | E |
| Priority | P1 |
| Lane | ART |
| Outcome | The two creature bosses are uncanny and pitiable |
| Evidence (today) | buildCookie primitives; buildBoe primitives |
| Approach | Briefs §5.1 and §5.2 |
| Files touched | `web/src/game/play/boss.ts`, `web/src/game/play/bosses/boe.ts`, `web/src/game/engine/rig.ts` |
| New files | `web/public/assets/bosses/cookie/`, `web/public/assets/bosses/boe/` |
| Assets and licence | Commission (T2) or in-house (Cookie) |
| Depends on | GX-C09, GX-C10 |
| Owner decisions | D24, D27 |
| Acceptance | Fights playable, mechanics unchanged |
| Visual gate | VQ-boss-cookie, VQ-boss-boe approved |
| Performance | Within budget |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Medium. Supersedes V5 A-05/A-06 |

### GX-E04 — Ultra tier

| Field | Value |
| --- | --- |
| ID | GX-E04 |
| Title | Ultra tier |
| Phase | E |
| Priority | P2 |
| Lane | RN |
| Outcome | Desktop players with strong GPUs see the best version |
| Evidence (today) | No Ultra tier exists |
| Approach | Feature matrix column 'Ultra'; opt-in setting |
| Files touched | `web/src/game/Game.ts`, `web/src/ui/Controls.tsx` |
| New files | — |
| Assets and licence | None (code only) |
| Depends on | GX-B05, GX-B10, GX-C06 |
| Owner decisions | D23 |
| Acceptance | Ultra budgets met on D2 |
| Visual gate | All 34 VQ scenes at Ultra approved by the owner |
| Performance | p95 <= 16.7 ms on D2 |
| Device testing | D2 |
| Risk, rollback, supersedes | Low. Implements V5 G-17 |

### GX-E05 — Weather and effects pass

| Field | Value |
| --- | --- |
| ID | GX-E05 |
| Title | Weather and effects pass |
| Phase | E |
| Priority | P1 |
| Lane | RN |
| Outcome | Weather changes the mood on every tier |
| Evidence (today) | Rain and ash exist; no wetness, puddles or tier scaling |
| Approach | GRAPHICS_ART_DIRECTION_V6.md §6 matrix |
| Files touched | `web/src/game/engine/particles.ts`, `web/src/game/engine/fx.ts`, `web/src/game/Game.ts` |
| New files | `web/src/game/engine/weather.ts` |
| Assets and licence | CC0 decals |
| Depends on | GX-B06, GX-C07 |
| Owner decisions | — |
| Acceptance | Rain, fog, wind, fire, ash per tier |
| Visual gate | Weather variants of 6 VQ scenes approved |
| Performance | Within budgets |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Low. Implements V5 G-15 |

### GX-E06 — Boss intros, region arrivals and title scene

| Field | Value |
| --- | --- |
| ID | GX-E06 |
| Title | Boss intros, region arrivals and title scene |
| Phase | E |
| Priority | P1 |
| Lane | AN |
| Outcome | Cinematic moments that match the new look |
| Evidence (today) | Static intros; title is a 2D key art |
| Approach | Camera-path JSON tool; 4 boss intros; 9 arrivals; in-engine title |
| Files touched | `web/src/game/play/boss.ts`, `web/src/game/Game.ts`, `web/src/App.tsx` |
| New files | `web/src/game/engine/campath.ts` |
| Assets and licence | None (code only) |
| Depends on | GX-E01, GX-E02, GX-E03 |
| Owner decisions | — |
| Acceptance | All intros skippable; no gameplay tell hidden |
| Visual gate | Recorded sequences approved |
| Performance | Within budgets |
| Device testing | D1, P2 |
| Risk, rollback, supersedes | Low |

### GX-F01 — Full VQ and performance verification

| Field | Value |
| --- | --- |
| ID | GX-F01 |
| Title | Full VQ and performance verification |
| Phase | F |
| Priority | P0 |
| Lane | QA |
| Outcome | The transformation is proven, not claimed |
| Evidence (today) | — |
| Approach | All 34 scenes, all tiers, all reference devices; regression list |
| Files touched | `Docs/perf/README.md` |
| New files | `Docs/graphics/evidence/<release-date>/` |
| Assets and licence | None (code only) |
| Depends on | GX-E04, GX-E05, GX-E06, GX-D08, GX-C13 |
| Owner decisions | — |
| Acceptance | VQ #5 approved by the owner; all budgets met on real devices |
| Visual gate | All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required |
| Performance | All tiers |
| Device testing | All available |
| Risk, rollback, supersedes | — |

### GX-F02 — Marketing re-shoot

| Field | Value |
| --- | --- |
| ID | GX-F02 |
| Title | Marketing re-shoot |
| Phase | F |
| Priority | P2 |
| Lane | ART |
| Outcome | Store and title images match the game |
| Evidence (today) | Key/zone art provenance unknown; painterly style differs from the 3D |
| Approach | In-engine shots at Ultra for key art and zone cards |
| Files touched | `web/public/art` |
| New files | — |
| Assets and licence | Own captures |
| Depends on | GX-F01 |
| Owner decisions | D26 |
| Acceptance | Key art and 9 zone cards replaced or provenance confirmed |
| Visual gate | Owner approval |
| Performance | Image sizes within budget |
| Device testing | — |
| Risk, rollback, supersedes | Low |
