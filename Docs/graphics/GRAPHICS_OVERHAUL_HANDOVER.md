# Veyrmarch — Graphics Overhaul Handover (V6)

**29 November 2026.** Start here. This is the map of the V6 graphics package, what it concluded, what the owner must decide, and what is not yet known.

**Status of the package: a plan, not a result.** Nothing in the game has changed. No code was modified, nothing was deployed, nothing was purchased.

---

## 1. Package contents (`Docs/graphics/`)

| Doc | File | Purpose |
| --- | --- | --- |
| A | `AAA_GRAPHICS_CURRENT_STATE_AUDIT.md` | What the game looks like today, scene by scene, with evidence and causes |
| B | `GRAPHICS_ART_DIRECTION_V6.md` | The target look (grounded-realistic, D22), lighting, materials, weather, camera |
| C | `GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` | Renderer audit and the engine decision (A/B/C, D23) |
| D | `AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md` | What to keep/replace, sources, licences, budget tiers (D24–D26) |
| E | `ENVIRONMENT_AND_WORLD_VISUAL_TRANSFORMATION.md` | Modular kits, terrain, nine region plans, the 27 regional VQ cameras |
| F | `CHARACTER_AND_ANIMATION_TRANSFORMATION.md` | Characters, creatures, bosses (incl. the Grave King), animation, cinematics |
| G | `GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` | Budgets (V5 unchanged + V6 additions), tiers, hardware matrix, the VQ gate |
| H | `GRAPHICS_TRANSFORMATION_BACKLOG.md` | 43 tasks × 18 fields in Phases A–F, generated and validated from `backlog-src/` |
| I | `DEVIN_AAA_GRAPHICS_OVERHAUL_MANDATE.md` | Devin's instructions and hard rules |
| J | `GRAPHICS_OVERHAUL_HANDOVER.md` | This file |
| — | `evidence/2026-11-29/` | 51 screenshots (JPG) and four count logs; full PNGs in the delivery zip |
| — | `backlog-src/` | `tasks.py` (source), `build.py` (validator/renderer), `tasks.json` |

Also changed: `Docs/programme/DECISIONS.md` (D22–D27 added, all **open**), `DEVELOPMENT_LOG.md` (entry).

Relationship to V5: V5 documents stay in force. V6 overrides V5 only on (1) the art target (painted-real → grounded-realistic), (2) the KayKit skeleton/clip reuse strategy, (3) the scope of V5 Stage 2/3 graphics cards that a GX card supersedes. V5 budgets are **not** changed.

---

## 2. Conclusions in ten lines

1. Nothing visual has changed since V5; Devin's post-V5 work was Stage 0 tooling, as planned.
2. The Roblox read comes mainly from **assets** (two chibi character systems, box buildings, canvas textures, vertex-colour ground), then rendering (Lambert, no IBL), grade and camera.
3. RDR2/GTA VI fidelity is **not** achievable in a browser on phones. A grounded-realistic look nobody would call Roblox **is**.
4. **Stay on three.js** (Option A). Spike WebGPU (GX-B07) before deciding on it (D23). Unity does not fix the problem; Unreal means leaving the browser and is a different product.
5. Assets are engine-portable and needed under every option: start them now.
6. Today's game is already over the Low budget in 14 of 17 measured views; Phase A fixes that before new art lands.
7. A shader-program and texture growth across zone loads (36 → 57 programs, 292 → 1,114 textures at Low; 108 → 119 programs at Medium) needs fixing first (GX-A03).
8. The key art and zone art have **unknown provenance** in the asset register (D26).
9. A permanent visual gate (34 fixed scenes, before/after, owner approval) controls every graphics merge.
10. Minimum meaningful spend is T1 (≈ £6–15k, estimate) for the character base, a mocap library and the two human bosses — **only after** the free Hearthfen vertical slice passes VQ #1.

---

## 3. Owner decisions needed (all open; none assumed)

| ID | Question | Recommendation | Blocks |
| --- | --- | --- | --- |
| D22 | Art target | Grounded-realistic | GX-B01, B04, B08, D01, D07 |
| D23 | Renderer path | Stay on WebGL2; spike WebGPU | GX-B07 outcome, GX-E04 |
| D24 | Art budget tier | T0 now; T1 after VQ #1 | Commissions (D01, D03–D06, E01–E03), kits beyond in-house |
| D25 | Character/animation sources | C1 commission + A1 mocap library | GX-D01, D02 |
| D26 | Key/zone art provenance | State the source; replace if unclear | GX-A05 exceptions, GX-F02 |
| D27 | Boss concepts | Approve the Grave King concept first | GX-E01–E03 |
| D6 | Reference devices (V5) | Borrow or buy | GX-A04 and every frame-time claim |
| D21 | Medium shadow fallback (V5) | Decide on evidence | GX-B05 |

Notes on existing decisions: **D3** appears to have been carried out (production `dpl_GcH9p1gpivcae7WgoSdxxBrLroyz` builds from `main` @ `10afe53`) but its row is still *open* — the owner should record it. **D4** and **D5** are refined by D25 and D24; if D22 is approved, D4's option (b) "custom stylised-real base" becomes "custom grounded-realistic base".

---

## 4. What is not known (and who finds out)

| Unknown | Finder |
| --- | --- |
| Real frame times on any device, any tier | GX-A04 (needs D6) |
| How High and Ultra look today (no real-GPU capture) | GX-A01 |
| Whether dusk/night are broken or just slow to settle in the capture | GX-A01 |
| Whether the zone growth is a leak or a cache that plateaus | GX-A03 |
| Whether WebGPU is worth it | GX-B07 |
| Real commission prices (all figures here are estimates) | Owner, with quotes prepared by Devin |
| Whether Fab/Megascans, MetaHuman, Mixamo or any pack licence permits browser delivery of derivatives | Written confirmation from each licensor before production use |
| Why the live bundle hash differs from a local build of the same commit | Probably build-time environment variables; Devin confirms when next touching the build |

---

## 5. How this audit was done (method and limits)

- Repository at `origin/main` @ `10afe53`, checked out as a worktree; production build with `vite build`, served with `vite preview`.
- Captures with Playwright driving Google Chrome (SwiftShader, headless) using the game's `__veyr` debug hooks; 34 scenes at Low 1280×720, 6 at 390×844 and 844×390 (Low), 6 at 1920×1080 (Medium). High could not be rendered headless.
- Counts from `__veyr.perf()`; only Low counts and Medium program counts are quoted as evidence.
- The live site could not be fetched from this environment; the owner's browser was not connected.
- Licence facts were researched on the web on 29 November 2026 (Poly Haven, ambientCG, Fab Standard License, Mixamo FAQ; earlier in the session: WebGPU support, three.js WebGPURenderer, Unreal HTML5/Pixel Streaming, Unity Web, MetaHuman). Prices are estimates and say so.

---

## 6. Delivery

This environment cannot push to GitHub. The package is committed on the local branch `docs/aaa-graphics-v6` (based on `origin/main` @ `10afe53`) and delivered as `git format-patch` files, a git bundle and a zip. To apply: `git checkout -b docs/aaa-graphics-v6 origin/main && git am 0001-*.patch`, then open a pull request into `main`. It changes documentation only.
