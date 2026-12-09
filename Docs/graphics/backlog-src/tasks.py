"""V6 graphics backlog — single source of truth. Run build.py to regenerate the markdown and JSON.

Eighteen fields per task (all required):
 id, title, phase, priority, lane, outcome, evidence, approach, files, new, assets, deps,
 decisions, accept, visual, perf, device, risk
"""

FIELDS = ["id", "title", "phase", "priority", "lane", "outcome", "evidence", "approach", "files", "new",
          "assets", "deps", "decisions", "accept", "visual", "perf", "device", "risk"]

PHASES = {
    "A": "Measure, stabilise and gate (before any new art)",
    "B": "Rendering foundation and the Hearthfen vertical slice (ends at VQ #1)",
    "C": "Environment transformation across the nine regions (ends at VQ #2)",
    "D": "Characters, creatures, animation and camera (ends at VQ #3)",
    "E": "Bosses, cinematics, weather, effects and Ultra (ends at VQ #4)",
    "F": "Verification, polish and release (VQ #5)",
}

TASKS = []


def T(**kw):
    missing = [f for f in FIELDS if f not in kw]
    extra = [k for k in kw if k not in FIELDS]
    assert not missing and not extra, (kw.get("id"), missing, extra)
    TASKS.append(kw)


G = "web/src/game/"
VQ_ALL = "All 34 VQ scenes captured before/after (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6); owner approval required"
NO_ASSETS = "None (code only)"

# ---------------------------------------------------------------- Phase A
T(id="GX-A01", title="Fixed VQ scenes and capture script", phase="A", priority="P0", lane="QA",
  outcome="Every graphics change can be judged on the same 34 cameras",
  evidence="Captures today use ad-hoc views (scripts/shots.mjs, the audit's capture.mjs); dusk/night looked like day; weather is not scriptable; Medium/High could not be captured headless",
  approach="Store the 34 cameras (27 regional, 4 boss, 3 character) with zone, x, z, yaw, hour, weather, seed in JSON; extend the harness with setWeather and a settle-until-lighting-stable wait; write vq.mjs that captures a scene list at a tier/viewport and writes a contact sheet and before/after pairs; define the 9 'GX-A01 defines' cameras from ENVIRONMENT_AND_WORLD_VISUAL_TRANSFORMATION.md §3",
  files=[G + "Game.ts", "web/scripts/shots.mjs", "web/scripts/lib/harness.mjs"],
  new=["web/scripts/vq-scenes.json", "web/scripts/vq.mjs"],
  assets=NO_ASSETS, deps=[], decisions=[],
  accept="vq.mjs captures all 34 scenes at Low headless and on a real desktop GPU at High; night scene is visibly night after settle or a bug is filed",
  visual="Baseline set committed under Docs/graphics/evidence/<date>/ for High (desktop GPU) and Low/Medium (a named phone)",
  perf="None (tooling)", device="Desktop GPU + one named phone",
  risk="Low. Hook is dev-only (__veyr). Supersedes nothing; extends V5 BENCH views")

T(id="GX-A02", title="Per-pass counters merged (finish BENCH-01)", phase="A", priority="P0", lane="RN",
  outcome="Medium/High/Ultra counts are trustworthy",
  evidence="V5: Medium reported Low's exact counts because renderer.info resets per render call; feature/BENCH-01-per-pass (966f479) is unmerged",
  approach="Review and merge feature/BENCH-01-per-pass (engine/tag.ts); report main/shadow/post per pass in __veyr.perf() and the perf HUD",
  files=[G + "Game.ts", G + "engine/post.ts", G + "engine/perfhud.ts"],
  new=[G + "engine/tag.ts"], assets=NO_ASSETS, deps=[], decisions=[],
  accept="Per-pass counts printed for all tiers; Medium count differs from Low by the shadow and post passes",
  visual="None", perf="Instrumentation overhead < 0.2 ms on D1", device="D1 desktop",
  risk="Low. Same as V5 BENCH-01; this card tracks its merge for the graphics lane")

T(id="GX-A03", title="Zone disposal: stop program and texture growth", phase="A", priority="P0", lane="RN",
  outcome="Long sessions do not degrade; budgets measured per zone are real",
  evidence="Low capture across zones: programs 36 -> 57, textures 292 -> 1,114 in one session (low-1280-stats.json)",
  approach="Track every geometry/material/texture created per zone; dispose on unload; remove numeric values from customProgramCacheKey (V5 PERF-04 rule); add a test that loads all zones and returns to Hearthfen",
  files=[G + "world/zone.ts", G + "engine/kit.ts", G + "engine/materials.ts", G + "Game.ts"],
  new=["web/scripts/zone-soak.mjs"], assets=NO_ASSETS, deps=["GX-A02"], decisions=[],
  accept="After six zones and a return: textures <= +20% over cold, programs <= tier budget",
  visual="VQ scenes unchanged (pixel diff within noise at Low)", perf="Meets PERF-03 rule", device="Headless counts + one phone soak of 20 min",
  risk="Medium: disposal bugs can drop live resources. Behind a dev flag for one release. Overlaps V5 PERF-03/PERF-04 — implements them")

T(id="GX-A04", title="Real-device baseline at every tier", phase="A", priority="P0", lane="QA",
  outcome="A truthful frame-time baseline before the look changes",
  evidence="No real-device frame time exists (V5 P0-09 blocked on D6); headless cannot be used",
  approach="Run vq.mjs scenes with the perf log on each available device; record per GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §4",
  files=["Docs/perf/README.md"], new=["Docs/perf/DEVICE_BASELINE_<date>.md"],
  assets=NO_ASSETS, deps=["GX-A01", "GX-A02"], decisions=["D6"],
  accept="p50/p95/p99 per tier per view on at least D1, D2 and one phone",
  visual="None", perf="This is the baseline", device="D1, D2, P1–P5 as available",
  risk="Low. Blocked in part by D6; partial evidence is filed and labelled")

T(id="GX-A05", title="Asset gate in CI (licence, budget, format)", phase="A", priority="P0", lane="ART",
  outcome="No asset reaches main without licence, web-delivery right, budget and format",
  evidence="ASSET_REGISTER.csv has no web_delivery_ok column; key and zone art provenance is 'ask owner'",
  approach="Extend check-assets.mjs: register row required, web_delivery_ok in {yes, confirmed}, triangle and texture limits per class, LOD presence, KTX2 for textures, naming",
  files=["web/scripts/check-assets.mjs", "Docs/art/ASSET_REGISTER.csv"], new=[],
  assets="Register only", deps=[], decisions=["D26"],
  accept="CI fails on a test asset missing a licence or over budget; passes on current assets with documented exceptions",
  visual="None", perf="Prevents budget drift", device="CI",
  risk="Low. Extends V5 A-11")

T(id="GX-A06", title="Bring today's Low tier inside budget", phase="A", priority="P0", lane="RN",
  outcome="Room for new art: Low inside 120 calls / 250k triangles on all views",
  evidence="14 of 17 views over budget; Hearthfen square 254 calls / 779k triangles",
  approach="Execute V5 G-13 (merge village statics per chunk), G-12a (forest triangles), P0-12 (off-screen actors) and grass density by tier; verify with headless Low counts",
  files=[G + "engine/kit.ts", G + "world/props.ts", G + "world/overworld.ts", G + "Game.ts"], new=[],
  assets=NO_ASSETS, deps=["GX-A03"], decisions=[],
  accept="All 34 VQ scenes at Low <= 120 calls and <= 250k main-pass triangles",
  visual="Low VQ scenes approved as 'same or better'", perf="Low budget met in counts", device="Headless counts + one phone frame-time check",
  risk="Medium: visible thinning. Tracks V5 G-13/G-12a/P0-12, does not duplicate them")

# ---------------------------------------------------------------- Phase B
T(id="GX-B01", title="PBR material factory (Standard everywhere)", phase="B", priority="P0", lane="RN",
  outcome="Surfaces respond to light like their material",
  evidence="Lambert 56 / Phong 15 constructions; no roughness or specular",
  approach="Implement mat(role, look) (V5 §4.4) on MeshStandardMaterial with a Low variant; looks as uniforms/attributes; retire the 'painted' chunk on Medium+; port windy/water/rim/height-fog chunks onto Standard as renderer-neutral includes",
  files=[G + "engine/materials.ts", G + "engine/kit.ts", G + "engine/rig.ts", G + "world/props.ts"], new=[G + "engine/chunks/"],
  assets=NO_ASSETS, deps=["GX-A03"], decisions=["D22"],
  accept="No Lambert/Phong outside the Low variant; program counts within budget at cold start",
  visual=VQ_ALL, perf="Programs <= 28/44/52/60; no p95 regression > 5% on D1", device="D1, D2, one phone",
  risk="Medium. Flag gfx.pbr; rollback = old factory. Supersedes V5 G-02 intent ('painted-real')")

T(id="GX-B02", title="KTX2 texture pipeline and streaming", phase="B", priority="P0", lane="RN",
  outcome="Photographic textures without exhausting phone memory",
  evidence="No KTX2; textures are canvas-painted",
  approach="Add KTX2Loader with Basis transcoder in a worker; build step converts source PNG to UASTC (normals) / ETC1S (colour) at 2k/1k/512; per-tier resolution selection; region packs",
  files=[G + "engine/models.ts", G + "engine/textures.ts", "web/vite.config.ts"], new=["web/scripts/build-textures.mjs"],
  assets="CC0 test set (Poly Haven/ambientCG)", deps=["GX-A05"], decisions=[],
  accept="A 1k texture set loads on all tiers; GPU memory within the V6 budget for the Hearthfen slice",
  visual="Material test board scene approved", perf="Texture memory <= 96/160/512/1024 MB", device="P1 and D1",
  risk="Medium. Fallback to PNG if transcoder fails. Implements V5 A-10")

T(id="GX-B03", title="Image-based lighting and physical sky", phase="B", priority="P0", lane="RN",
  outcome="Scenes lit by their sky; metal and wet surfaces read",
  evidence="No scene.environment, no PMREM; hemisphere fill only",
  approach="Per-region HDRI (CC0) or baked sky → PMREM; time-of-day blending between 3–4 baked probes; SH for Low; sky dome matched to the IBL",
  files=[G + "engine/sky.ts", G + "Game.ts"], new=[G + "engine/ibl.ts"],
  assets="Poly Haven HDRIs (CC0)", deps=["GX-B01", "GX-B02"], decisions=[],
  accept="Metal, stone and water show sky reflection on Medium+; Low uses SH",
  visual=VQ_ALL, perf="IBL cost < 0.3 ms on D1", device="D1, one phone",
  risk="Low. Implements V5 G-01")

T(id="GX-B04", title="Grade, exposure and time of day retune", phase="B", priority="P0", lane="RN",
  outcome="Real blacks; night is night; light tells the time",
  evidence="Grade lifts shadows ('never as black', post.ts ≈ 68); dusk and night captures read as day",
  approach="Remove lifted toe; evaluate ACES vs AgX on skin/foliage; exposure table per region and hour; night lighting per GRAPHICS_ART_DIRECTION_V6.md §4",
  files=[G + "engine/post.ts", G + "Game.ts"], new=[],
  assets=NO_ASSETS, deps=["GX-B03"], decisions=["D22"],
  accept="VQ dusk and night scenes approved as reading correctly",
  visual=VQ_ALL, perf="Grade pass cost unchanged", device="D2 + a phone in a dark room",
  risk="Low. Supersedes the painterly grade intent of V5 §1")

T(id="GX-B05", title="Cascaded shadows and the Low shadow fallback", phase="B", priority="P1", lane="RN",
  outcome="Objects sit in the world on every tier",
  evidence="Single 1024/4096 map; no shadows on Low",
  approach="three/addons CSM with 2/3/4 cascades by tier; Low: blob decals + one actor shadow (D21 option c); casters filtered by size",
  files=[G + "Game.ts"], new=[G + "engine/shadows.ts"],
  assets=NO_ASSETS, deps=["GX-A02", "GX-B01"], decisions=["D21"],
  accept="Shadow pass within per-pass budget at each tier",
  visual=VQ_ALL, perf="Medium shadow pass <= 55 calls / 150k triangles", device="P2/P3 and D1",
  risk="Medium. Implements V5 G-03; D21 decides the fallback")

T(id="GX-B06", title="Terrain splat shader and ground decals", phase="B", priority="P0", lane="RN",
  outcome="Ground reads as grass, mud, stone and leaf litter",
  evidence="Vertex-colour grid, STEP 2 m",
  approach="Height-blended 4–8 layer splat with macro variation and triplanar on steep slopes; splat maps per region; decal system for ruts, puddles, leaves",
  files=[G + "engine/terrain.ts", G + "world/overworld.ts"], new=[G + "engine/decals.ts"],
  assets="CC0 ground sets", deps=["GX-B01", "GX-B02"], decisions=[],
  accept="Hearthfen ground painted; no visible tiling at 30 m",
  visual="VQ-over-1..3 approved", perf="Terrain <= 3 draw calls per chunk", device="D1, one phone",
  risk="Medium. Implements V5 G-10")

T(id="GX-B07", title="WebGPU spike (decision input for D23)", phase="B", priority="P2", lane="RN",
  outcome="A measured answer to 'should we move to WebGPURenderer?'",
  evidence="Researched: WebGPURenderer falls back to WebGL2; EffectComposer unsupported; ~6 GLSL chunk families to port",
  approach="Port the Hearthfen square view (terrain, one kit building, foliage, IBL, post) to WebGPURenderer + TSL behind a flag; measure on D1, D2, P3, P4 and on the WebGL2 fallback",
  files=[G + "Game.ts"], new=[G + "engine/webgpu/"],
  assets="Hearthfen slice assets", deps=["GX-B06", "GX-B09"], decisions=["D23"],
  accept="Report with frame times and density headroom; recommendation for D23",
  visual="Side-by-side with WebGL2 at the same camera", perf="Measured, not assumed", device="D1, D2, P3, P4",
  risk="Low (spike, flag-only, never shipped by default). Replaces V5 G-07's scope for renderer choice")

T(id="GX-B08", title="Hearthfen vertical slice", phase="B", priority="P0", lane="ART",
  outcome="One region proves the whole pipeline at the target look",
  evidence="Owner rejects the current look; no region has been converted",
  approach="Hearthfen square, creek and forest edge rebuilt with K1/K5/K9/K10/K11 v1, splat, IBL, grade, CSM; placeholder player until GX-D01",
  files=[G + "world/overworld.ts", G + "world/props.ts"], new=["web/public/assets/regions/over/"],
  assets="CC0 materials and HDRIs; in-house kit v1 (T0)", deps=["GX-B03", "GX-B04", "GX-B05", "GX-B06", "GX-B09", "GX-B10"], decisions=["D22", "D24"],
  accept="VQ #1 passed (GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md §6.4)",
  visual="VQ-over-1..3 plus the 3 character scenes; owner approval", perf="Low/Medium/High budgets met in Hearthfen", device="D1, D2, P2/P3",
  risk="High (first real test). Gate for T1 art spend (D24)")

# ---------------------------------------------------------------- Phase C
T(id="GX-B09", title="Village kit K1 and building assembler", phase="B", priority="P0", lane="ART",
  outcome="Villages look built, not assembled from boxes",
  evidence="cottage() builds houses from BoxGeometry/boxUV, no bevels",
  approach="Author K1 in Blender on a 0.5 m grid with a 2048 trim sheet; rewrite props.ts building functions as assemblers reading a building description; merge per chunk",
  files=[G + "world/props.ts", G + "world/layout.ts"], new=["Assets/source/kits/K1/", "web/public/assets/kits/K1/"],
  assets="In-house on CC0 materials (T0) or one commissioned kit (T2)", deps=["GX-B01", "GX-B02", "GX-A05"], decisions=["D24"],
  accept="All Hearthfen buildings use K1; calls per village chunk <= V5 budget",
  visual="VQ-over-1, VQ-kingdom-1 approved", perf="Village chunk merged to <= 8 calls", device="D1, one phone",
  risk="High (volume). Implements V5 A-20 with the V6 look")

T(id="GX-C02", title="Fortification kit K2", phase="C", priority="P1", lane="ART",
  outcome="Castles and walls look like stone that has stood for centuries",
  evidence="Towers are clean cylinders; walls repeat one tile texture",
  approach="Author K2 with broken variants; apply to kingdom walls, castle exterior, keep",
  files=[G + "world/zones/kingdom.ts", G + "world/zones/keep.ts"], new=["Assets/source/kits/K2/", "web/public/assets/kits/K2/"],
  assets="In-house on CC0 / commission (T2)", deps=["GX-B09"], decisions=["D24"],
  accept="Harrenvale walls, gatehouse and keep use K2",
  visual="VQ-kingdom-1..3, VQ-keep-1..3 approved", perf="Within region budget", device="D1, one phone",
  risk="Medium")

T(id="GX-C03", title="Interior kits K3/K4 with baked lighting", phase="C", priority="P1", lane="ART",
  outcome="Interiors look lit by fire and windows",
  evidence="Flat brick planes, grid floors, uniform light (kennel, castle, citadel)",
  approach="Author K3 gothic and K4 kennel; bake lightmaps in Blender Cycles; light probes for actors",
  files=[G + "world/dungeon.ts", G + "world/zones/kennel.ts", G + "world/zones/citadel.ts"], new=["Assets/source/kits/K3/", "Assets/source/kits/K4/"],
  assets="In-house on CC0", deps=["GX-B01", "GX-B02"], decisions=[],
  accept="Castle, kennel, keep and citadel interiors converted",
  visual="VQ-castle-1, VQ-kennel-1, VQ-citadel-1 approved", perf="Interior calls <= budget", device="D1, one phone",
  risk="Medium. Implements V5 G-16/A-23")

T(id="GX-C04", title="Rocks, cliffs and scatter K9", phase="C", priority="P1", lane="ART",
  outcome="Stone looks like stone",
  evidence="rockGeo() is procedural",
  approach="6 boulders, 4 cliff faces, scree; triplanar blend into terrain; LOD + impostor",
  files=[G + "engine/kit.ts"], new=["web/public/assets/kits/K9/"],
  assets="CC0 scans (Poly Haven) or Fab after written web-delivery confirmation", deps=["GX-B06"], decisions=["D24"],
  accept="All procedural rocks replaced",
  visual="VQ-over-2, VQ-hunt-1, VQ-waste-1 approved", perf="Within triangle budget via LOD", device="D1, one phone",
  risk="Low. Implements V5 A-21")

T(id="GX-B10", title="Foliage system and nature kits K5–K8", phase="B", priority="P0", lane="RN",
  outcome="Forests with character per region; grass that moves",
  evidence="treeGeo() cone trunks with spike roots; uniform lime grass",
  approach="Authored trees with 3 LODs + octahedral impostors in ChunkBatch slots; grass sets with density maps, colour variation, wind; region kits K5–K8",
  files=[G + "engine/kit.ts", G + "world/overworld.ts", G + "world/zones/hunt.ts", G + "world/zones/mire.ts", G + "world/zones/waste.ts"], new=[G + "engine/impostor.ts", "web/public/assets/kits/K5/"],
  assets="CC0 scans + in-house", deps=["GX-B01", "GX-B02"], decisions=[],
  accept="All regions use kit vegetation; densities per tier as specified",
  visual="VQ-over-3, VQ-hunt-1..2, VQ-mire-1 approved", perf="Forest-edge view within Low budget", device="P1, D1",
  risk="High (performance). Implements V5 G-11/G-12/A-22")

T(id="GX-C06", title="Water system", phase="C", priority="P1", lane="RN",
  outcome="Streams, ponds and the mire look like water",
  evidence="Blue sheet with a 256 canvas normal map",
  approach="Depth colour/absorption, two-map normals + flow map, IBL Fresnel, foam at intersections, reflection on High, refraction on Ultra; mire variant",
  files=[G + "engine/kit.ts"], new=[G + "engine/water.ts"],
  assets="CC0 normal maps", deps=["GX-B03"], decisions=[],
  accept="Creek and mire converted",
  visual="VQ-over-2, VQ-mire-2 approved", perf="Water <= 1 ms on D1 High", device="D1, one phone",
  risk="Medium")

T(id="GX-C07", title="Atmosphere: height fog, in-scattering, shafts", phase="C", priority="P1", lane="RN",
  outcome="Distance reads as air",
  evidence="FogExp2 beige; shafts only in the High grade",
  approach="Unified height/distance fog with sun in-scattering; fog cards in hollows; cheap shafts on High",
  files=[G + "engine/post.ts", G + "engine/kit.ts", G + "Game.ts"], new=[],
  assets=NO_ASSETS, deps=["GX-B04"], decisions=[],
  accept="Per-region fog settings tuned",
  visual=VQ_ALL, perf="< 0.5 ms on D1", device="D1, one phone",
  risk="Low. Implements V5 G-05/G-14 atmosphere parts")

T(id="GX-C08", title="Regional conversion: Harrenvale", phase="C", priority="P0", lane="ART",
  outcome="The market town reads as a busy fortified town",
  evidence="Empty grey square; clean towers",
  approach="Apply K1/K2/K10/K11; cobbles with gutters; market dressing",
  files=[G + "world/zones/kingdom.ts"], new=["web/public/assets/regions/kingdom/"],
  assets="Kits", deps=["GX-B09", "GX-C02", "GX-B08"], decisions=[],
  accept="VQ-kingdom-1..3 approved", visual="VQ-kingdom-1..3", perf="Region budget met", device="D1, one phone",
  risk="Medium")

T(id="GX-C09", title="Regional conversion: Cookie's Castle", phase="C", priority="P0", lane="ART",
  outcome="The nursery is uncanny, not cute",
  evidence="Bright toy props, square tiles",
  approach="Apply K3 + aged antique nursery props; dust and window light",
  files=[G + "world/dungeon.ts"], new=["web/public/assets/regions/castle/"],
  assets="In-house", deps=["GX-C03"], decisions=[],
  accept="VQ-castle-1..3 approved", visual="VQ-castle-1..3", perf="Interior budget met", device="D1, one phone",
  risk="Medium (tone)")

T(id="GX-C10", title="Regional conversion: Blackwood and the Kennels", phase="C", priority="P1", lane="ART",
  outcome="Cold pine forest and torchlit kennel runs",
  evidence="No pines; box platform; flat brick",
  approach="Apply K6/K9/K2 ruin; K4/K3 for the kennels",
  files=[G + "world/zones/hunt.ts", G + "world/zones/kennel.ts"], new=["web/public/assets/regions/hunt/", "web/public/assets/regions/kennel/"],
  assets="Kits", deps=["GX-C03", "GX-B10", "GX-B08"], decisions=[],
  accept="VQ-hunt-1..3 and VQ-kennel-1..3 approved", visual="VQ-hunt-*, VQ-kennel-*", perf="Region budgets met", device="D1, one phone",
  risk="Medium")

T(id="GX-C11", title="Regional conversion: Mire and Keep", phase="C", priority="P1", lane="ART",
  outcome="Pity and rot in the mire; a broken keep in the rain",
  evidence="Sheet water, perfect planks; dark grid court",
  approach="Apply K1 stilt/K7/water; K2/K3 for the keep",
  files=[G + "world/zones/mire.ts", G + "world/zones/keep.ts"], new=["web/public/assets/regions/mire/", "web/public/assets/regions/keep/"],
  assets="Kits", deps=["GX-C02", "GX-C06", "GX-B08"], decisions=[],
  accept="VQ-mire-1..3 and VQ-keep-1..3 approved", visual="VQ-mire-*, VQ-keep-*", perf="Region budgets met", device="D1, one phone",
  risk="Medium")

T(id="GX-C12", title="Regional conversion: Wasteland and Citadel", phase="C", priority="P1", lane="ART",
  outcome="Grief and ash; a throne hall of the dead",
  evidence="Smooth grey ground, tube ribs, teal disc; red carpet hall",
  approach="Apply K8/K9/K1 ruined; K3 decayed gothic; bone material",
  files=[G + "world/zones/waste.ts", G + "world/zones/citadel.ts"], new=["web/public/assets/regions/waste/", "web/public/assets/regions/citadel/"],
  assets="Kits", deps=["GX-C03", "GX-C04", "GX-B10", "GX-B08"], decisions=[],
  accept="VQ-waste-1..3 and VQ-citadel-1..3 approved", visual="VQ-waste-*, VQ-citadel-*", perf="Region budgets met", device="D1, one phone",
  risk="Medium")

T(id="GX-C13", title="Region streaming and impostor horizon", phase="C", priority="P1", lane="RN",
  outcome="Regions load fast and show the next landmark on the horizon",
  evidence="Zones load whole; no impostors",
  approach="Region packs with priority loading; landmark impostors (V5 G-14)",
  files=[G + "world/zone.ts", G + "engine/models.ts"], new=[G + "engine/stream.ts"],
  assets=NO_ASSETS, deps=["GX-B02", "GX-B10"], decisions=[],
  accept="Download and time-to-control budgets met (V6 §1.1)",
  visual="VQ-castle-3, VQ-waste-3 approved", perf="First download <= 15 MB Low", device="P1 on 4G profile",
  risk="Medium. Implements V5 P0-13/G-14")

# ---------------------------------------------------------------- Phase D
T(id="GX-D01", title="Realistic human base, rig and LODs", phase="D", priority="P0", lane="ART",
  outcome="The player no longer looks like a toy",
  evidence="KayKit chibi player (≈ 6.6k tris, palette texture, 41 joints)",
  approach="Route C1 (commission) per CHARACTER_AND_ANIMATION_TRANSFORMATION.md §3; ≈ 60-joint rig with KayKit names as aliases; LOD0–3",
  files=[G + "engine/models.ts"], new=["Assets/source/characters/base/", "web/public/assets/characters/base/"],
  assets="Commission (T1) — owner approval and quote required", deps=["GX-A05", "GX-B01"], decisions=["D22", "D24", "D25"],
  accept="Male/female bases with 8 heads pass the asset gate and VQ character scenes",
  visual="VQ-char-1..3 approved", perf="Within character budgets per tier", device="D1, P2",
  risk="High (cost, lead time). Supersedes V5 A-01/A-02 skeleton strategy")

T(id="GX-D02", title="Locomotion and combat animation set", phase="D", priority="P0", lane="AN",
  outcome="The player moves with weight",
  evidence="KayKit clips authored for chibi proportions; code poses",
  approach="Licence one mocap library (A1) after the web-delivery check; retime attacks to the combat data windows; starts/stops/turns; foot IK",
  files=[G + "engine/models.ts", G + "Game.ts"], new=["web/public/assets/anim/"],
  assets="Mocap library — owner approval required", deps=["GX-D01"], decisions=["D25"],
  accept="All gameplay actions mapped; combat windows unchanged (combat tests pass)",
  visual="Recorded clips of locomotion and a combat sequence approved", perf="Mixer cost within budget for 12 actors on P1", device="P1, D1",
  risk="High. Requires V5 Stage 1 combat contract. Supersedes V5 N-01/N-03/N-05 sources, keeps their goals")

T(id="GX-D03", title="NPCs: named and crowd on the base", phase="D", priority="P1", lane="ART",
  outcome="Villages are populated by people, not mascots",
  evidence="buildHuman primitives for villagers",
  approach="Named NPC heads/costumes; crowd randomiser over regional costume sets",
  files=[G + "play/npcs.ts", G + "engine/rig.ts"], new=["web/public/assets/characters/npc/"],
  assets="Commission (heads) + in-house costumes", deps=["GX-D01", "GX-D02"], decisions=["D24"],
  accept="All Hearthfen and Harrenvale NPCs converted",
  visual="VQ-over-1, VQ-kingdom-1, VQ-char-2..3 approved", perf="Crowd LODs keep budgets", device="P1, D1",
  risk="Medium. Implements V5 A-24 at the V6 look")

T(id="GX-D04", title="Soldier and knight families", phase="D", priority="P1", lane="ART",
  outcome="Guards and knights look armoured, not chibi",
  evidence="KayKit knights/barbarians",
  approach="Footman, archer, black-plate knight on the base",
  files=[G + "play/mobs.ts"], new=["web/public/assets/characters/soldiers/"],
  assets="Commission or in-house on base", deps=["GX-D01", "GX-D02"], decisions=["D24"],
  accept="Keep and citadel humanoid foes converted", visual="VQ-keep-1, VQ-citadel-1 approved", perf="Within budgets", device="D1, P2",
  risk="Medium. Implements V5 A-04 for humans")

T(id="GX-D05", title="Undead, goblins and toys", phase="D", priority="P1", lane="ART",
  outcome="Foe families look distinct and grounded",
  evidence="KayKit skeletons; buildHuman goblins with headScale 1.4; primitive toys",
  approach="Briefs in CHARACTER_AND_ANIMATION_TRANSFORMATION.md §4",
  files=[G + "play/mobs.ts", G + "engine/rig.ts"], new=["web/public/assets/characters/foes/"],
  assets="Commission (T1/T2)", deps=["GX-D01"], decisions=["D24"],
  accept="All non-boss humanoid foes converted", visual="Foe line-up board approved", perf="Within budgets", device="D1, P2",
  risk="Medium")

T(id="GX-D06", title="Canines and animals", phase="D", priority="P1", lane="ART",
  outcome="Wolves and hounds move and look like animals",
  evidence="Quaternius flat-colour GLBs; buildQuad primitives",
  approach="Canine base + 3 variants with fur cards; deer/stag/horse later",
  files=[G + "play/mobs.ts", G + "engine/rig.ts"], new=["web/public/assets/creatures/"],
  assets="Commission or licensed realistic base (web-delivery check)", deps=["GX-A05"], decisions=["D24"],
  accept="Wolf, black wolf and kennel hound converted with their animation set",
  visual="VQ-hunt-2 approved; creature board approved", perf="Within budgets", device="D1, P2",
  risk="Medium. Implements V5 N-06")

T(id="GX-D07", title="Shoulder camera and framing", phase="D", priority="P0", lane="RN",
  outcome="The world, not the player, fills the frame",
  evidence="camDist 5.6 m, +3 m, centred; portrait 7.2 m",
  approach="Values per GRAPHICS_ART_DIRECTION_V6.md §7; combat framing; collision; phone playtests",
  files=[G + "Game.ts"], new=[],
  assets=NO_ASSETS, deps=["GX-D01"], decisions=["D22"],
  accept="Playtest on a phone: targeting and readability not worse (3 testers)",
  visual="VQ-char-1, VQ-over-1 approved", perf="None", device="P2/P3 + D1",
  risk="Medium (gameplay feel). Flag cam.v6; old camera selectable for one release")

T(id="GX-D08", title="Retire chibi systems", phase="D", priority="P2", lane="RN",
  outcome="No chibi model can appear by accident",
  evidence="KayKit and procedural rigs are fallbacks during loading",
  approach="Replace fallbacks with LOD3 impostors or a neutral silhouette; remove KayKit GLBs from public/ once unused",
  files=[G + "engine/models.ts", G + "engine/rig.ts", "web/public/models"], new=[],
  assets=NO_ASSETS, deps=["GX-D03", "GX-D04", "GX-D05", "GX-D06"], decisions=[],
  accept="grep shows no runtime use of adv_*/skeleton_* GLBs or buildHuman for visible actors",
  visual=VQ_ALL, perf="Download shrinks by the retired files", device="Headless + D1",
  risk="Low")

# ---------------------------------------------------------------- Phase E
T(id="GX-E01", title="Grave King concept, model and arena", phase="E", priority="P0", lane="ART",
  outcome="The final boss is the image people screenshot",
  evidence="KayKit skeleton_warrior ×2.35 with a code crown (graveking.ts line 21)",
  approach="Concept → owner approval (D27) → model/rig/clips per brief §5.4; throne of grave markers; cloak of names",
  files=[G + "play/bosses/graveking.ts", G + "world/zones/citadel.ts"], new=["web/public/assets/bosses/grave_king/"],
  assets="Commission (T1) — owner approval and quote required", deps=["GX-D01", "GX-C12"], decisions=["D24", "D27"],
  accept="Boss fight playable with unchanged mechanics; VQ boss scenes approved",
  visual="VQ-boss-grave_king intro and fight approved", perf="Arena within budget", device="D1, P2",
  risk="High (cost). Supersedes V5 A-08")

T(id="GX-E02", title="Finlay model and rampart", phase="E", priority="P0", lane="ART",
  outcome="A man, not a mascot",
  evidence="Procedural buildHuman + plate",
  approach="Brief §5.3; helm-off phase 2 face",
  files=[G + "play/bosses/finlay.ts", G + "world/zones/keep.ts"], new=["web/public/assets/bosses/finlay/"],
  assets="Commission (T1)", deps=["GX-D01", "GX-D02", "GX-C11"], decisions=["D24", "D27"],
  accept="Fight playable, mechanics unchanged", visual="VQ-boss-finlay approved", perf="Within budget", device="D1, P2",
  risk="Medium. Supersedes V5 A-07")

T(id="GX-E03", title="Cookie and Boe", phase="E", priority="P1", lane="ART",
  outcome="The two creature bosses are uncanny and pitiable",
  evidence="buildCookie primitives; buildBoe primitives",
  approach="Briefs §5.1 and §5.2",
  files=[G + "play/boss.ts", G + "play/bosses/boe.ts", G + "engine/rig.ts"], new=["web/public/assets/bosses/cookie/", "web/public/assets/bosses/boe/"],
  assets="Commission (T2) or in-house (Cookie)", deps=["GX-C09", "GX-C10"], decisions=["D24", "D27"],
  accept="Fights playable, mechanics unchanged", visual="VQ-boss-cookie, VQ-boss-boe approved", perf="Within budget", device="D1, P2",
  risk="Medium. Supersedes V5 A-05/A-06")

T(id="GX-E04", title="Ultra tier", phase="E", priority="P2", lane="RN",
  outcome="Desktop players with strong GPUs see the best version",
  evidence="No Ultra tier exists",
  approach="Feature matrix column 'Ultra'; opt-in setting",
  files=[G + "Game.ts", "web/src/ui/Controls.tsx"], new=[],
  assets=NO_ASSETS, deps=["GX-B05", "GX-B10", "GX-C06"], decisions=["D23"],
  accept="Ultra budgets met on D2", visual="All 34 VQ scenes at Ultra approved by the owner", perf="p95 <= 16.7 ms on D2", device="D2",
  risk="Low. Implements V5 G-17")

T(id="GX-E05", title="Weather and effects pass", phase="E", priority="P1", lane="RN",
  outcome="Weather changes the mood on every tier",
  evidence="Rain and ash exist; no wetness, puddles or tier scaling",
  approach="GRAPHICS_ART_DIRECTION_V6.md §6 matrix",
  files=[G + "engine/particles.ts", G + "engine/fx.ts", G + "Game.ts"], new=[G + "engine/weather.ts"],
  assets="CC0 decals", deps=["GX-B06", "GX-C07"], decisions=[],
  accept="Rain, fog, wind, fire, ash per tier", visual="Weather variants of 6 VQ scenes approved", perf="Within budgets", device="D1, P2",
  risk="Low. Implements V5 G-15")

T(id="GX-E06", title="Boss intros, region arrivals and title scene", phase="E", priority="P1", lane="AN",
  outcome="Cinematic moments that match the new look",
  evidence="Static intros; title is a 2D key art",
  approach="Camera-path JSON tool; 4 boss intros; 9 arrivals; in-engine title",
  files=[G + "play/boss.ts", G + "Game.ts", "web/src/App.tsx"], new=[G + "engine/campath.ts"],
  assets=NO_ASSETS, deps=["GX-E01", "GX-E02", "GX-E03"], decisions=[],
  accept="All intros skippable; no gameplay tell hidden", visual="Recorded sequences approved", perf="Within budgets", device="D1, P2",
  risk="Low")

# ---------------------------------------------------------------- Phase F
T(id="GX-F01", title="Full VQ and performance verification", phase="F", priority="P0", lane="QA",
  outcome="The transformation is proven, not claimed",
  evidence="—",
  approach="All 34 scenes, all tiers, all reference devices; regression list",
  files=["Docs/perf/README.md"], new=["Docs/graphics/evidence/<release-date>/"],
  assets=NO_ASSETS, deps=["GX-E04", "GX-E05", "GX-E06", "GX-D08", "GX-C13"], decisions=[],
  accept="VQ #5 approved by the owner; all budgets met on real devices", visual=VQ_ALL, perf="All tiers", device="All available",
  risk="—")

T(id="GX-F02", title="Marketing re-shoot", phase="F", priority="P2", lane="ART",
  outcome="Store and title images match the game",
  evidence="Key/zone art provenance unknown; painterly style differs from the 3D",
  approach="In-engine shots at Ultra for key art and zone cards",
  files=["web/public/art"], new=[],
  assets="Own captures", deps=["GX-F01"], decisions=["D26"],
  accept="Key art and 9 zone cards replaced or provenance confirmed", visual="Owner approval", perf="Image sizes within budget", device="—",
  risk="Low")
