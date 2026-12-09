# Veyrmarch — Graphics Performance and Quality Tiers (V6)

**Status: authoritative tier definitions and the permanent visual quality gate from 29 November 2026.** Part of the V6 graphics package.

**The V5 budgets are not weakened.** The per-pass budgets in `Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §4.3 and the measurement method in `Docs/perf/README.md` remain in force word for word. This document adds: a feature matrix for the new look, texture-memory and download budgets, the Ultra tier definition, the hardware test matrix, and the visual quality gate.

**Evidence rule (from the brief, restated):** headless Chrome and SwiftShader results are **never** evidence of graphics performance. They may be used for draw-call/triangle/program counts on Low (one pass, V5 method) and for layout screenshots. Every frame-time claim needs a real device or a real desktop GPU, named, with the browser version.

---

## 1. Budgets (V5, unchanged — copied for convenience; V5 is the source of truth)

| Budget | Low (phone) | Medium (phone) | High (desktop) | Ultra (desktop) |
| --- | --- | --- | --- | --- |
| Total draw calls | ≤ 120 | ≤ 180 | ≤ 400 | ≤ 505 |
| Main pass triangles | ≤ 250k | ≤ 450k | ≤ 1.5M | ≤ 2.5M |
| Shadow pass triangles | 0 | ≤ 150k | ≤ 600k | ≤ 1M |
| Shader programs, cold, Hearthfen | ≤ 28 | ≤ 44 | ≤ 52 | ≤ 60 |
| Frame time (real device) | p95 ≤ 33.3 ms | p95 ≤ 33.3 ms | p95 ≤ 16.7 ms | p95 ≤ 16.7 ms |

**Where the game is today (Low, headless counts, 29 Nov 2026):** 14 of 17 views over budget; Hearthfen square 254 calls / 779k triangles / 36 programs (`GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` §2.1). **Phase A must bring today's game inside Low before Phase C adds art.**

### 1.1 New budgets added by V6 (additions, not relaxations)

| Budget | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| GPU texture memory, one region resident | ≤ 96 MB | ≤ 160 MB | ≤ 512 MB | ≤ 1 GB |
| Max texture size on screen | 512 | 1024 | 2048 | 2048 (4096 for hero/boss only) |
| First download before play (cold, compressed) | ≤ 15 MB | ≤ 20 MB | ≤ 30 MB | ≤ 30 MB |
| Region pack (streamed, compressed) | ≤ 12 MB | ≤ 20 MB | ≤ 45 MB | ≤ 70 MB |
| Time from "Play" to control on 4G (≈ 10 Mbit/s) | ≤ 20 s | ≤ 25 s | — | — |
| JS heap after six zones and a return | ≤ +20% over cold (PERF-03) | same | same | same |

Rationale: KTX2 textures stay compressed in GPU memory (ETC1S ≈ 1 bit/pixel for colour, UASTC ≈ 8 bits/pixel for normals). A region at 1k needs ≈ 40–80 unique texture sets; the Low/Medium figures leave room for characters and effects. **Targets; to be validated on the D6 reference devices (GX-A04).**

---

## 2. Feature matrix per tier

| Feature | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Materials | Standard factory, Low variant (diffuse + normal, packed ORM sampled once, no IBL specular on foliage) | Full PBR | Full PBR | Full PBR + clearcoat for wet/metal |
| IBL | Diffuse SH only | PMREM 128 | PMREM 256 | PMREM 256 + local probes |
| Shadows | **Blob decals + one actor-only shadow** (D21 option c) | 2 cascades, 40 m, 1024 | 3 cascades, 1024–2048 | 4 cascades, 2048, contact shadows on actors |
| AO | Baked per asset | Baked + GTAO half-res (if budget allows; else baked only) | GTAO half-res | GTAO full-res |
| Fog/atmosphere | Height + distance fog | + sun in-scattering | + fake volumetric shafts | + more shaft samples |
| Terrain | 4-layer splat, no height blend | 4–6 layers, height blend | 6–8 layers + triplanar cliffs | + detail normal close up |
| Grass density | 0.25 | 0.5 | 1.0 | 1.5 |
| Tree LOD distances | Impostor from 40 m | 60 m | 100 m | 150 m |
| Water | Depth colour + normals | + foam | + reflection | + refraction |
| Characters | LOD1 at all distances for crowds, hair alpha-test | LOD0 within 10 m | LOD0 within 20 m | LOD0 within 30 m, cloth sim |
| Post | Tone map + grade in one pass | + quarter-res bloom | + half-res bloom, AO, shafts | + SMAA/TAA |
| Pixel ratio | 1.0 (0.85 dynamic floor) | 1.5 | 2.0 | native |
| Draw distance | 95 m + impostors | 150 m + impostors | 200 m + impostors | 300 m + impostors |

Dynamic resolution and the existing automatic step-down below 24 fps (`Game.ts`) stay.

---

## 3. Ultra tier

Desktop only, opt-in in Settings (V5 G-17). Ultra must never be the tier used to judge the VQ gate on its own: the owner approves High and Medium/Low separately, because most players will see those.

---

## 4. Real-hardware test matrix

Blocked on D6 (reference devices) for phones. Proposed (from V5 §8.3, extended):

| Slot | Device class | Tier to prove |
| --- | --- | --- |
| P1 | Low-end Android (e.g. 4 GB RAM, Mali-G52 class) | Low |
| P2 | Mid Android (Snapdragon 7-series) | Medium |
| P3 | iPhone two generations old | Medium |
| P4 | Current iPhone | High (phone) |
| P5 | iPad | Medium/High |
| D1 | Desktop with integrated GPU (Intel Iris Xe / AMD 780M class) | Medium/High |
| D2 | Desktop with mid discrete GPU (RTX 3060 class) | High/Ultra |

Each measurement records: device, OS, browser + version, tier, view id, resolution, pixel ratio, p50/p95/p99 frame time over 30 s, draw calls per pass (GX-A02), GPU memory estimate, thermal state after 10 minutes.

---

## 5. Performance gate (per graphics PR)

1. Low counts inside budget on all 34 VQ views (headless allowed **for counts only**).
2. Per-pass counts inside budget on Medium/High/Ultra (needs BENCH-01 per-pass instrumentation, GX-A02; until then, no Medium+ count is quoted).
3. Frame-time evidence on at least one real device per tier touched by the PR.
4. No regression > 5% in p95 frame time on the tier's reference device without an owner-approved exception.

---

## 6. The permanent visual quality gate (VQ)

### 6.1 Fixed scenes (34)

| Set | Scenes |
| --- | --- |
| Regional (27) | Three per region, listed in `ENVIRONMENT_AND_WORLD_VISUAL_TRANSFORMATION.md` §3 (`VQ-over-1` … `VQ-citadel-3`). Each has fixed zone, x, z, yaw, hour, weather, seed |
| Bosses (4) | Cookie, Boe, Finlay, Grave King — intro frame and a fight frame at fixed time after the intro |
| Characters (3) | Player close-up (front, three-quarter), named NPC close-up (Tanic), crowd at 10 m |

Cameras are stored in `web/scripts/vq-scenes.json` (new, GX-A01) and captured with `web/scripts/vq.mjs` (new), extending `scripts/shots.mjs`.

### 6.2 Capture rules

- Same camera, same time of day, same weather, same seed **before and after** every graphics change.
- Captured on: D2 desktop at High (and Ultra if touched), and one reference phone at Low and Medium. Until D6, a phone the owner has at hand is acceptable and must be named.
- Headless captures may be attached for layout diffing; they are labelled `HEADLESS` and are never the approval image.
- Output: side-by-side before/after images per scene, plus a contact sheet, committed under `Docs/graphics/evidence/<date>/` or attached to the PR.

### 6.3 Approval

- **Human approval by the owner is required to merge any PR in the graphics lane.** The reviewer marks each scene: *better*, *same*, *worse*, with a note.
- **Reject** if any scene is *worse* without an accepted reason, if the change breaks the art direction (`GRAPHICS_ART_DIRECTION_V6.md` §2), or if a performance gate fails.
- A rejected PR gets a written list of scenes and reasons; Devin revises and re-captures **the same cameras**.
- Checkpoint gates: **VQ #1** after the Hearthfen vertical slice (end of Phase B; go/no-go for T1 art spend), **VQ #2** after Phase C (all regions' environments), **VQ #3** after Phase D (characters), **VQ #4** after Phase E (bosses, cinematics), **VQ #5** release.

### 6.4 What "passing" means at VQ #1 (so the bar is clear)

At the Hearthfen square, creek and deep-forest cameras on desktop High: a viewer who has not seen the game would describe it as "a realistic medieval village/forest", not "a cartoon" or "Roblox". The owner asks two or three people who have not seen the game and records their one-sentence descriptions in the PR. On a reference phone at Medium the same scenes must look textured, lit and grounded, with no box edges and no flat-colour surfaces.
