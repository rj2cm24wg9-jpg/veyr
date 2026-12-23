# Veyrmarch — Graphics Rendering Architecture Audit (V6)

**Status: authoritative for rendering decisions from 29 November 2026.** Part of the V6 graphics package (`Docs/graphics/`). Audited at `main` @ `10afe53` (production `dpl_GcH9p1gpivcae7WgoSdxxBrLroyz`). It supersedes the rendering parts of `Docs/VISUAL_AUDIT.md` and *extends* `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §3–§4 (V5). Where this document and V5 disagree, this document wins for rendering and V5's per-pass budgets still stand (§7).

Labels: **Measured** (read or run in this repository today, method stated) · **Researched** (web source, cited in §9) · **Target** (to be validated) · **Unverified** (assumed; Devin must measure).

---

## 1. Verdict in one paragraph

The renderer is not the main reason Veyrmarch looks like a Roblox game. three.js on WebGL2 can draw physically based materials, image-based lighting, cascaded shadows, ambient occlusion and good fog — and Veyrmarch uses almost none of that. It feeds the renderer chibi models, box-built houses and 256–512 px canvas-painted textures through a Lambert lighting model with no environment light. **Swap the renderer and keep the assets, and the game will still look like Roblox. Keep the renderer and replace the assets and materials, and it will not.** The renderer does need real work — a PBR material system, IBL, cascaded shadows, texture compression and streaming, terrain splatting, an instanced foliage system — but that work is a supporting lane, not the cure. A move to three.js's `WebGPURenderer` is worth a measured spike (D23), not a commitment. A move to Unity or Unreal does not solve the problem (§6).

---

## 2. What the renderer is today (Measured)

| Area | Current implementation | Where | Consequence for the look |
| --- | --- | --- | --- |
| API | `THREE.WebGLRenderer` (WebGL2), three 0.186, `antialias` except Low, `powerPreference: "high-performance"`, `stencil: false` | `web/src/game/Game.ts` ≈ 263 | Fine. Not the limiting factor |
| Colour pipeline | sRGB output, `ACESFilmicToneMapping`, a custom grade pass on High | `Game.ts`, `engine/post.ts` | ACES is fine. The grade deliberately **lifts shadows** ("painterly shadows: open the toe so shade reads as cool colour, never as black", `post.ts` ≈ 68) — this flattens contrast and is one cause of the toy look |
| Lighting model | `MeshLambertMaterial` for almost the whole world (V5 count: Lambert 56, Phong 15, Standard 13, Basic 24 constructions) | `engine/materials.ts`, `engine/kit.ts`, zones | Lambert has no specular, no roughness, no Fresnel. Stone, metal, wet wood and cloth all respond to light identically. **This is a primary cause** |
| Ambient light | `HemisphereLight(0xc8d0d8, 0x4e4434, 1.0)` | `Game.ts` | Flat, directionless fill. No sky reflection, no occlusion of the fill |
| Image-based lighting | **None.** No `scene.environment`, no PMREM, no envMap anywhere in `src` | `grep` | Metal cannot look like metal; nothing picks up sky colour |
| Key light | One `DirectionalLight(0xffd2a0, 2.6)` + a handful of `PointLight`s (lanterns, fires) | `Game.ts`, ≈ 3172–3192 | Adequate as a base |
| Shadows | Off on Low. One `PCFShadowMap` map: 1024² over 68 m (Medium), 4096² over 110 m (High). No cascades | `Game.ts` 275–300, 5041 | Low has no grounding at all; Medium's single 1024 map is soft and blocky near the camera |
| Ambient occlusion | `GTAOPass` on **High only** (12 samples, denoised). Medium "lite" post disables it; Low has no post | `engine/post.ts` 94–99, `setLite` | Phones never get contact darkening; objects float |
| Post | `EffectComposer`: scene RT (HalfFloat, 4× MSAA) → GTAO → `UnrealBloomPass` (256²) → `OutputPass` → grade (tint, saturation, lifted toe, split-tone, vignette, light shafts on High). Medium = quarter-res bloom, no AO, no shafts. Low = none | `engine/post.ts` | Reasonable structure; wrong grade intent for a grounded look |
| Fog | `FogExp2(0xc8bea8, 0.007)` plus a custom height-fog patch; per-zone tint | `Game.ts` 278, 3133; `kit.ts` | No aerial perspective model, no in-scattering, no volumetrics. Distance reads as "beige", not "air" |
| Sky | Gradient `ShaderMaterial` dome with procedural clouds and stars | `engine/sky.ts` | Not physically based; does not light the scene |
| Textures | **Every texture is painted on a canvas at load** ("No downloads"): detail 512, plaster 512×384, thatch 256, shingle 256, foliage 512, flagstone 512, water normal 256 and others | `engine/textures.ts` | No photographic detail, no normal/roughness/AO maps on land. **Primary cause** |
| Texture compression | None (no KTX2/Basis). Models use Meshopt + quantisation; humanoid atlases are WebP | `engine/models.ts` | Real textures would blow GPU memory on phones without KTX2 |
| Shader customisation | `onBeforeCompile` GLSL patches: `windy`, `windyBaked`, `painted`, `water2`, rim light on characters, height fog | `kit.ts` 88, 115, 141, 752; `rig.ts` 121, 139 | Works on WebGL only; numeric values in `customProgramCacheKey` cause program explosion (V5 finding, PERF-04) |
| Terrain | Vertex-coloured height grid, `STEP = 2` m, no texture splat | `engine/terrain.ts` | Ground reads as painted card. **Primary cause** |
| Water | Custom chunk on a Lambert/Phong base, 256 px canvas normal map, flow uniform | `kit.ts` ≈ 780 | Reads as a blue sheet; no reflection, refraction, depth colour or shoreline foam |
| Vegetation | Procedural trunks + alpha cards (`treeGeo`), grass as instanced tufts; merged per chunk (`ChunkBatch`, one `InstancedMesh` per part per chunk) | `engine/kit.ts` 614–650 | Cheap and well batched; the cards look like paper cones from close up |
| Buildings | Box/cylinder/extrude assemblies (`cottage()`), `boxUV` mapping, no bevels | `world/props.ts` | Hard 90° edges catch no light — the single most "Roblox" signal in the world |
| Characters | 9 KayKit GLBs (≈ 4.6–6.7k tris, 1024 palette texture, no normal map, 41-joint rig) + 5 Quaternius animals (flat colour, **no textures**) | `public/models` | **The single biggest cause** (asset §A) |
| LOD / culling | Frustum culling (three default); chunked draw distance per tier (95/150/200 m); no mesh LOD chain, no impostors, no occlusion culling | `Game.ts` tiers | Draw calls rise with village density (§7) |
| Camera | 60° vertical FOV (70° portrait), distance 5.6 m (5.4 indoors, 7.2 portrait, 7.4 bosses), height +3 m | `Game.ts` 280, 665, 2941–2968 | Close, high, centred: the chibi player covers the middle third of every frame |
| Streaming | Zones load whole on travel; `public/` ships 4.5 MB models + 1.4 MB art; everything else is generated in code | `world/zone.ts` | Very small download — which is exactly why it looks cheap. A grounded-realistic look needs tens of MB per region, streamed |

### 2.1 Count evidence (Measured, HEADLESS counts only — not performance)

Low tier, 1280×720, `__veyr.perf()` after settle, SwiftShader. Low counts are valid (one render call, no shadow pass, no post — V5 method). These are **not** frame-time evidence.

| View | Calls | Triangles | Programs | Textures |
| --- | --- | --- | --- | --- |
| 01 Hearthfen square | **254** | **779,425** | 36 | 292 |
| 03 Smithy (overworld peak) | **265** | **792,776** | 36 | 322 |
| 06 Forest edge | **233** | **759,253** | 36 | 347 |
| 08 Castle approach | **156** | **644,520** | 36 | 347 |
| 11 Castle hall interior | **122** | 38,143 | 37 | 382 |
| 12 Cookie arena | 78 | 35,589 | 37 | 382 |
| 13 Harrenvale market | **223** | **407,591** | 39 | 499 |
| 14 Kingsroad | **165** | **270,248** | 39 | 539 |
| 15 Blackwood | 67 | 233,644 | 42 | 560 |
| 16 Hunting grounds deep | 106 | **257,597** | 42 | 600 |
| 17 Kennels interior | 85 | 77,628 | 43 | 638 |
| 18 Mire (Drear) | **140** | 217,376 | 46 | 707 |
| 19 Mire water | **164** | 221,511 | 46 | 727 |
| 20 Keep court | **159** | 111,619 | 49 | 828 |
| 21 Wasteland | **268** | **337,202** | 56 | 984 |
| 22 Waste camp | **202** | **295,372** | 56 | 1,007 |
| 23 Citadel hall | **196** | 93,153 | 57 | 1,114 |

Bold = over the V5 Low budget (≤ 120 calls, ≤ 250k main-pass triangles). Source: `Docs/graphics/evidence/2026-11-29/low-1280-stats.json`.

**Two findings that matter before any new art arrives:**

1. **Low is over budget in 14 of 17 measured views** with today's cheap art; every overworld view is ≈ 2.6–3.2× over the 250k triangle budget (Hearthfen square reproduces the V5 baseline exactly: 254 calls / 779,425 triangles). New art cannot be added on top of this; G-13 (village merge) and A-11 (asset budgets) from V5 remain prerequisites.
2. **Programs climb 36 → 57 and textures 292 → 1,114 across a single session of zone loads** (no return to a previous zone was needed). Either zones are not disposed or per-zone variants accumulate. This is the PERF-03 leak V5 predicted, now visible in counts. **Unverified** whether it is a leak or a cache that would plateau; GX-A03 measures it.

---

## 3. Gap against a grounded-realistic renderer

| Capability | Today | Needed for the V6 target (`GRAPHICS_ART_DIRECTION_V6.md`) | three.js WebGL2 can do it? | Cost |
| --- | --- | --- | --- | --- |
| PBR metal/rough materials | 13 Standard, the rest Lambert/Phong | Everything lit by `MeshStandardMaterial` (or a `MeshPhysicalMaterial` subset for wet/clearcoat on Ultra) through one factory | **Yes** | Medium: rewrite of the material factory and the `onBeforeCompile` chunks onto Standard |
| Image-based lighting | None | Per-region HDRI or baked sky → PMREM; local light probes indoors | **Yes** (`PMREMGenerator`, `LightProbe`) | Low |
| Texture sets | Canvas paint | Albedo + normal + ORM per material, 1–2k, KTX2/UASTC or ETC1S | **Yes** (`KTX2Loader`) | Medium (pipeline) |
| Terrain | Vertex colour | 4–8 layer splat (height-blended), triplanar on cliffs, macro variation, decals | **Yes** (custom shader on Standard) | Medium |
| Shadows | 1 map / none on Low | 2–4 cascades + contact-hardening near camera on High; blob + actor-only on Low (D21) | **Yes** (`three/addons/csm`) | Medium; per-pass budget is the real limit |
| AO | GTAO High only | GTAO/N8AO half-res on Medium+, baked AO on every asset for Low | **Yes** | Low–Medium |
| Atmosphere | Exp fog | Height + distance fog with sun in-scattering, sky that matches the IBL, cheap volumetric shafts on High | **Yes** (custom) | Medium |
| Water | Blue sheet | Depth-coloured, normal-mapped, planar or SSR-lite reflection on High, shoreline foam, flow maps | **Yes** (custom) | Medium |
| Foliage | Cards, instanced | Scanned or authored card trees with LODs + octahedral impostors, wind in vertex shader, GPU-instanced grass with distance fade | **Yes**; WebGPU compute would help density (§5) | High (asset-led) |
| Character shading | Lambert + rim | Standard with skin (wrap/SSS approximation on High), hair cards with alpha-to-coverage, cloth sheen | **Mostly** (no true SSS) | Medium |
| GI | None | Baked lightmaps for interiors/hero buildings; light probes for actors | **Yes** (baked offline in Blender) | High (pipeline) |
| Anti-aliasing | MSAA on Medium/High; TAA on High since 23 Dec 2026, because foliage did shimmer | MSAA + FXAA/SMAA; TAA only if foliage shimmer demands it | Partly (TAA in WebGL is fragile) | Low–Medium |
| Streaming | Whole zone | Region packs, async KTX2 transcode in a worker, LOD streaming | **Yes** | Medium–High |
| Mesh LOD | None | 3 LODs + impostor per asset (gltfpack/meshoptimizer simplify) | **Yes** | Medium |

**Conclusion of §3:** every capability the target needs is available in three.js on WebGL2 today. None of it is a reason to leave three.js. What it costs is engineering time and, above all, **assets authored for it**.

---

## 4. Shader and program architecture

V5 already specifies the material factory (`engine/materials.ts` `mat(role, look)`, ASSET_AND_GRAPHICS_PIPELINE §4.4) and the "no numbers in `customProgramCacheKey`" rule. V6 changes three things:

1. **Base material becomes `MeshStandardMaterial` everywhere** (V5 had Standard as a base already; V6 removes the Lambert fallback on Medium/High and keeps Lambert only as the Low-tier *variant* of the same factory call).
2. **The "painted" noise chunk is retired on Medium and above.** It was designed to fake detail on flat colour. On photographic texture sets it adds mush. Keep it only on Low where textures fall back to 256–512 px.
3. **All custom chunks are written once in a renderer-neutral form** — GLSL `#include` chunks for WebGL today, with a TSL twin built in the D23 spike — so that a later move to `WebGPURenderer` is a port of ~6 chunks, not a rewrite of every material.

Program budget (V5, unchanged): Low ≤ 28, Medium ≤ 44, High ≤ 52, Ultra ≤ 60 at cold start in Hearthfen. Today Low starts at 36–39 and rises to 57 (§2.1).

---

## 5. WebGPU and the three.js `WebGPURenderer` (Researched)

- **Browser support.** WebGPU ships in Chrome and Edge 113+, Firefox 141+ (Windows), Safari 26 (macOS, iOS, iPadOS, visionOS), and on Android from Chrome 121 on Android 12+ with Qualcomm and ARM GPUs. [web.dev, "WebGPU is now supported in major browsers"].
- **three.js.** `WebGPURenderer` falls back to a WebGL2 backend automatically when WebGPU is not available. Materials are node-based (TSL). `EffectComposer` is not supported; post-processing uses the node `PostProcessing` class. [three.js manual, "WebGPURenderer"].
- **What Veyrmarch would have to port:** every `onBeforeCompile` patch (6 families), `post.ts` (EffectComposer → PostProcessing), the sky `ShaderMaterial`, two particle `ShaderMaterial`s, two effects and the seal. Roughly 1,000–1,500 lines of GLSL-in-TS. **Estimate**, unverified.
- **What it would buy:** compute-driven foliage and grass (GPU culling and placement), cheaper many-light shading, better post (TSL GTAO, SSR, TRAA nodes), fewer state changes. These matter for density and for Ultra, **not** for the core "Roblox" problem.
- **Risks:** the WebGL2 fallback of `WebGPURenderer` is a second implementation with its own bugs; phones that lack WebGPU (older Android, older iOS) run the fallback, so Low/Medium do not benefit; TSL is still evolving between three releases.

**Recommendation (D23):** Do not migrate now. Write the new material and terrain chunks so they can be ported (§4.3). Run **GX-B07 — WebGPU spike**: port the Hearthfen square view (terrain splat, one PBR building, foliage, IBL, post) to `WebGPURenderer` behind a flag, measure on the D6 reference devices and a desktop, and decide with numbers. Migrate only if the spike shows ≥ 25% frame-time or ≥ 2× foliage-density gain on High/Ultra **and** no regression on the WebGL2 fallback on Low devices.

---

## 6. Engine decision

The brief asks for an honest A/B/C. The deciding fact is this: **every engine needs the same assets.** A chibi knight is a chibi knight in Unreal. The asset programme (`AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md`) is engine-portable (Blender sources, glTF/FBX exports, PBR texture sets) and is no-regret whichever option is chosen. The engine choice only decides how good those assets *can* look and where the game *can* run.

### Option A — Keep three.js (WebGL2) and do a proper PBR + asset transformation

| | |
| --- | --- |
| What it is | The plan in this package: PBR factory, IBL, CSM, KTX2 streaming, terrain splat, instanced foliage with impostors, realistic characters and kits |
| Visual ceiling (honest) | Desktop High/Ultra: a convincing *grounded-realistic* indie look — closer to a 2015–2018 mid-budget PC game than to RDR2. Phones (Medium/Low): a clean, well-lit, textured look with simplified shadows; nobody will mistake it for Roblox, nobody will mistake it for RDR2 |
| Saves | Untouched |
| Multiplayer | Untouched (Supabase realms, PGlite solo) |
| Mobile / web | Keeps instant play in a browser on phones — the product's distinguishing feature |
| Cost | Engineering ≈ 6–9 months of one engineer (Devin) in parallel with art; art budget per `AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md` §6 (Tier 1 ≈ £6–15k, Tier 2 ≈ £25–45k — **estimates**) |
| Risk | Medium. All techniques are proven in three.js; the risk is art volume and performance budgets on phones |

### Option B — three.js `WebGPURenderer` + TSL (major renderer upgrade)

| | |
| --- | --- |
| What it is | Option A, plus porting the renderer to WebGPU with WebGL2 fallback |
| Visual ceiling | Same assets; higher density (grass, forests, lights) and better post on WebGPU-capable desktops and recent phones |
| Saves / multiplayer | Untouched |
| Mobile / web | Phones without WebGPU run the WebGL2 fallback (no gain, possible regressions) |
| Cost | Option A + ≈ 6–10 weeks of renderer porting (**estimate**) |
| Risk | Medium–High: API churn between three releases, a second backend to test |
| Verdict | **Gate behind the GX-B07 spike (D23).** Never on the critical path for removing the Roblox look |

### Option C — Unity 6 (Web) or Unreal Engine 5

| | Unity 6 Web | Unreal Engine 5 |
| --- | --- | --- |
| Browser | Yes — Unity's Web platform runs on desktop and mobile browsers; WebGPU support is experimental/opt-in [Unity manual] | **No.** HTML5 export was removed after UE 4.24. The only browser route is Pixel Streaming: the game runs on a server GPU and video is streamed to each player [Epic docs] |
| What changes visually | Better tooling (URP, lightmapper, Shader Graph, terrain); the **runtime** is still WebGL2 on phones with similar limits to three.js; build sizes and load times are larger | RDR2-class rendering (Lumen, Nanite, MetaHuman) — **on native PC/console only** |
| Saves | Rewrite the save layer (C#), migrate formats | Rewrite |
| Multiplayer | Rewrite netcode; Supabase still usable via REST/realtime clients | Rewrite (UE networking or a service) |
| Mobile / web | Web build exists but phone browsers hit memory limits faster than a lean three.js build; native mobile becomes possible | Leaves the web. Pixel Streaming costs a GPU instance per concurrent player |
| Cost | A full port of ≈ 34k lines of TypeScript (`Game.ts` alone is 5,411 lines), plus all art | A new game. Realistically 2–4 years with a team of artists to reach the look in the references |
| Team | Needs a Unity engineer; Devin can do C# but the codebase restarts | Needs an Unreal team (engineers, technical artist, environment and character artists, animators) |
| Verdict | **Not recommended.** It costs a rewrite and does not buy the look; assets are still the bottleneck | **Not recommended unless the product changes** to a native PC/console game. If the owner wants RDR2 fidelity *and accepts leaving the browser*, this is the only honest route, and it is a different company-sized project |

Note: the repository also holds a dormant Unity track (`Assets/`, `ProjectSettings/`, `Packages/`, D2 recommends freezing it). Nothing in this audit changes that recommendation.

### Recommendation

**Option A now, with Option B gated by measurement (D23), and Option C rejected unless the owner explicitly changes the product to native PC/console (then a new plan is needed, not an amendment).** Start the asset programme immediately: it is required under every option.

### What would change this recommendation

- The owner decides the target is "RDR2 on PC/console" rather than "the best-looking browser RPG" → Option C (Unreal), new programme.
- GX-B07 shows WebGPU gives a large win on the reference devices → Option B after Phase C.
- Phase B's grounded-realistic vertical slice fails human visual approval on desktop High **because of rendering, not assets** (assessed at the VQ gate) → reassess B first, C second.

---

## 7. Performance budgets (unchanged from V5) and what the new look costs

The V5 per-pass budgets (ASSET_AND_GRAPHICS_PIPELINE §4.3) **are not weakened**. V6 adds texture-memory and download budgets and defines Ultra (see `GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md`). The visual target is achieved inside the budgets by:

- merging static kit pieces per chunk (G-13), so a richer village costs fewer calls than today's box village;
- KTX2 + mip streaming so texture *quality* rises without GPU memory exploding;
- 3-level LODs + impostors so triangle counts at distance fall while close-up detail rises;
- moving detail from geometry into normal maps (realistic look, same triangles);
- baking AO and, for interiors, lightmaps — quality that costs nothing at runtime.

---

## 8. Rendering task list (summary; full cards in `GRAPHICS_TRANSFORMATION_BACKLOG.md`)

GX-A01 bench views per region · GX-A02 per-pass counters (finishes BENCH-01) · GX-A03 zone-disposal leak · GX-B01 PBR material factory · GX-B02 KTX2 pipeline · GX-B03 IBL + sky · GX-B04 grade retune · GX-B05 CSM + Low shadow fallback · GX-B06 terrain splat · GX-B07 WebGPU spike · GX-B10 foliage system · GX-C06 water · GX-C07 atmosphere · GX-E04 Ultra tier.

## 9. Sources

- web.dev — "WebGPU is now supported in major browsers": https://web.dev/blog/webgpu-supported-major-browsers
- three.js manual — WebGPURenderer: https://threejs.org/manual/#en/webgpurenderer
- Epic — HTML5 removed from UE 4.24+; Pixel Streaming: https://dev.epicgames.com/documentation/en-us/unreal-engine/pixel-streaming-in-unreal-engine
- Unity 6 manual — Web platform and WebGPU (experimental): https://docs.unity3d.com/6000.0/Documentation/Manual/webgpu.html
- Repository files cited inline.
