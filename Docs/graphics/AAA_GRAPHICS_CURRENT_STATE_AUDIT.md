# Veyrmarch — AAA Graphics Current-State Audit (V6)

**Status: authoritative record of how the game looks on 29 November 2026.** Part of the V6 graphics package (`Docs/graphics/`). Read `GRAPHICS_OVERHAUL_HANDOVER.md` first for the package map.

---

## 0. The brutal summary

1. **Nothing has changed visually since V5.** Devin's post-V5 work (PR #1, #2, #7, now on `main` @ `10afe53`) was Stage 0 tooling: CI, Playwright, the benchmark harness, save fixtures, the seeded RNG, the performance HUD. `git diff eb6ca56 origin/main -- web/src/game/engine web/src/game/world web/public` touches only `perfhud.ts`, `rng.ts`, `rng.test.ts` and `sw.js`. That was by design — V5 put graphics in Stage 2 — but it means the owner is looking at the same game that V5 audited.
2. **The game looks like Roblox mainly because of its assets, not its renderer.** Every humanoid on screen — the player, villagers, guards, Finlay, the Grave King — is a KayKit "Adventurers/Skeletons" chibi: big head, mitten hands, ≈ 6k triangles, a single 1024 palette texture, no normal map. Buildings are unbevelled boxes with canvas-painted textures. The ground is vertex colour. Lighting is Lambert with a flat hemisphere fill and no image-based light.
3. **The title key art sells a different game.** The menu shows a painterly-realistic scene (a hooded traveller, a giant oak, a half-timbered village, a castle at golden hour). One click later the player is a chibi in a toy village. That expectation gap makes the 3D feel worse than it is.
4. **Even the cheap art is over budget.** 14 of 17 measured views exceed the V5 Low budget (≤ 120 draw calls / ≤ 250k triangles); overworld views are ≈ 3× over in triangles. New art cannot simply be added on top.
5. **RDR2/GTA VI fidelity is not reachable in a browser on phones.** A grounded-realistic look that nobody would call Roblox *is* reachable, mostly through replacing assets. That is the plan in this package.

---

## 1. What was inspected

| Item | Result | Method |
| --- | --- | --- |
| Branches | `main` @ `10afe53` (PR #1 merged); `devin/veyrmarch-overhaul` @ `951cf11`; unmerged `feature/BENCH-01-per-pass` (966f479), `feature/U-01-design-tokens`, `feature/MP-T0-driver`, `feature/EC-00-campaign-sim`, `feature/P0-07-ci-and-playwright`, three `devin/1795…` branches | `git branch -a`, `git log` |
| Production | `dpl_GcH9p1gpivcae7WgoSdxxBrLroyz`, built from `main` @ `10afe53` — **D3 has effectively been done** (production now follows `main`) | Vercel API (read only) |
| Live bundle | `index.html` references `assets/index-BbI4VSBP.js`; a local build of `10afe53` produces `index-DcmX4AFY.js`. The hash differs, consistent with production environment variables being injected at build time. **Unverified** | Vercel file listing vs local `vite build` |
| Renderer | See `GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` §2 | Code reading |
| Model inventory | §4 | GLB JSON inspection |
| Texture inventory | All procedural canvas paint (`engine/textures.ts`) | Code reading |
| Visual capture | 34 scenes at Low 1280×720; 6 scenes each at 390×844 and 844×390 (Low) and at 1920×1080 (Medium) | Local build of `10afe53`, `vite preview`, Playwright + Chrome with SwiftShader (headless) |

### 1.1 Capture limits — read before judging the screenshots

- **The live site could not be loaded from this environment** (outbound network allowlist) and no browser on the owner's machine was connected. Every screenshot is from a local production build of the identical commit.
- **All captures are headless software rendering (SwiftShader) on a 2-core machine.** They are evidence of *what is drawn and how it is shaded*, never of frame rate or of how a real GPU would anti-alias. Per the brief, **no performance claim in this package rests on them.**
- **High could not be captured; Medium only partly.** Medium at 1280×720 stalled after the title, and High stalled after the title; the 4096 shadow map, MSAA, GTAO and pixel ratio 2 are too heavy for software rendering on two cores. A later **Medium 1920×1080 run of the four phone-set scenes did finish** (`med1920-*.jpg`): it shows the Medium shadow map and the lite post chain. It confirms the diagnosis — shadows and contrast improve the frame, but the chibi player, the box buildings, the uniform grass and the flat square are identical. High-tier GTAO, full bloom and the grade are not visible in this evidence. GX-A01 requires Devin to capture all scenes on a real desktop GPU (High, Ultra) and a reference phone (Low, Medium).
- Time-of-day: the "dusk" (19:36) and "night" (22:30) views were set through `__veyr.setHour` and still look like day. Either lighting interpolates slowly and the settle time was too short, or night is far too bright. GX-A01 re-captures with a longer settle; the art target (`GRAPHICS_ART_DIRECTION_V6.md` §4) requires night to read as night either way.

Evidence files: `Docs/graphics/evidence/2026-11-29/` (`low1280-*.jpg`, `low390-*.jpg`, `low844-*.jpg`, `*-stats.json`). Full-resolution PNGs are in the delivery zip.

---

## 2. Scene-by-scene evidence pack

Each scene: **Now** (what it looks like) · **Simplistic** (what gives it away) · **Why** (cause and class) · **Replace with** · **Target** (what the same camera should show after Phase C/D). Camera positions are the `scripts/shots.mjs`/capture views (zone, x, z, yaw, hour) and become the fixed VQ scenes (`GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` §6).

Classes: **AS** asset · **RE** rendering · **AD** art direction · **AN** animation · **WO** world building · **CA** camera · **PE** performance trade-off.

### 2.1 Menu and first frame

**00 Title (`low1280-00-title.jpg`, `low390-00-title.jpg`, `low844-00-title.jpg`)**
- *Now:* A strong painterly-realistic key art (golden-hour village, giant oak, castle), Cinzel title, leather-and-brass buttons. Portrait crop works.
- *Simplistic:* Nothing — this is the best image in the game.
- *Why it matters:* It sets an expectation the 3D cannot meet (AD).
- *Replace with:* Keep it until the 3D catches up; then replace with an **in-engine** title scene (Hearthfen at dawn, the real player model) so menu and game agree.
- *Target:* The first in-game frame looks like it belongs to the same world as the key art.

**00b First HUD frame (`low1280-00b-first-hud.jpg`)**
- *Now:* Chibi player centred, HUD panels in three corners, quest banner, hint box.
- *Simplistic:* The player's oversized hood-head reads instantly as a toy.
- *Why:* KayKit proportions (AS/AD); camera high and centred (CA).
- *Replace with:* Realistic player (GX-D01), shoulder camera (GX-D07).
- *Target:* An over-the-shoulder view of a human-scale traveller in a lived-in lane.

### 2.2 Hearthfen (overworld `over`)

**01 Hearthfen square — 1.5, −16, yaw 3.3, 10:00 (`low1280-01-hearthfen-square.jpg`)**
- *Now:* Half-timbered houses, stone well with a shingled roof, market stall, villagers, bright green grass tufts.
- *Simplistic:* Bright uniform lime grass cards; well and walls are flat-shaded cylinders/boxes; villagers are chibi; plaster walls are blank; the house beside the camera is a giant flat box face.
- *Why:* Canvas textures with no normal/roughness (AS/RE); Lambert lighting (RE); KayKit NPCs (AS); no bevels or trim (AS/WO); saturated grade (AD).
- *Replace with:* Modular PBR village kit (GX-B09) with trim sheet and bevels; scanned stone well; splatted ground with mud at paths and wear around the well (GX-B06); grass with colour variation and a density falloff; realistic villagers (GX-D03); grade retune (GX-B04).
- *Target:* A morning square of real stone and timber, damp ground, smoke and low sun, people at human scale.

**02 Hearthfen street — −6, −2, yaw 0.6, 15:30**
- *Now:* Forge with a glowing hearth, lantern post, timber frames.
- *Simplistic:* The lantern is a box-and-pyramid; beams are perfect rectangles; ground is flat brown.
- *Why:* Primitive props (AS); no decals (WO).
- *Replace with:* Prop kit (lantern, cart, barrels, tools) from scanned/authored PBR sources; ground decals (ruts, straw, puddles).
- *Target:* A working lane: soot on the forge stone, straw and mud underfoot, iron that reflects the fire.

**03 Smithy NPC — 6, 2, yaw 1.7, 11:00**
- *Now:* A KayKit villager beside the forge.
- *Simplistic:* Chibi body, palette-coloured clothes, no face detail.
- *Why:* AS/AD.
- *Replace with:* Named-NPC variant of the realistic base with unique head and apron (GX-D03).
- *Target:* A blacksmith you would recognise again.

**04 Hero close-up — 1.5, −20, yaw π, 10:00 (`low1280-04-hero-closeup.jpg`)**
- *Now:* The player from behind at the palisade gate; lantern post foreground.
- *Simplistic:* The player is a brown bell shape; the palisade is a row of identical cones; the lantern is a box with an orange cube.
- *Why:* AS; repeated primitives (WO).
- *Replace with:* Player (GX-D01), palisade logs as scanned trunks with variation, prop kit.
- *Target:* Cloth with folds and wear, a readable silhouette (hood, cloak, belt, weapon).

**05 Creek and bridge — 3, 42, yaw 0.2, 09:00 (`low1280-05-creek-water.jpg`)**
- *Now:* A flat blue-white ribbon of water, a plank bridge, trees with smooth tapered trunks and root "spikes".
- *Simplistic:* Water has no depth, shore or reflection; trunks are smooth cones with triangular roots.
- *Why:* Water shader (RE); procedural trees (AS).
- *Replace with:* Water system (GX-C06): depth colour, bank wetness, foam at rocks, reflection on High; scanned trunks and root flares (GX-B10).
- *Target:* A shallow stream over stones, dark where deep, light breaking on ripples.

**06 Forest edge — −4, 72, yaw 0.1, 13:00**
- *Now:* Path, arched fallen tree, bushes, grass.
- *Simplistic:* Uniform grass, bushes as noisy blobs, arch is a smooth tube.
- *Why:* AS/WO.
- *Replace with:* Forest kit with undergrowth clusters, ferns, fallen logs with moss, leaf-litter ground.
- *Target:* A path entering old woodland, light dappled, ground layered.

**07 Deep forest — −30, 100, yaw 0.8, 16:00 (`low1280-07-deep-forest.jpg`)**
- *Now:* Tall trunks, ferns, mushrooms, a hunter NPC.
- *Simplistic:* Trunks are untextured brown cylinders with spike roots; mushrooms are flat cones; NPC chibi.
- *Why:* AS.
- *Replace with:* Giant-oak hero trees with bark textures and root bridges (bible §8); scanned fungi; realistic hunter.
- *Target:* A dim, humid old forest with scale — the "Giant Forest" promised by the key art.

**08 Castle approach — 2, 138, yaw 0, 17:30**
- *Now:* Paved road between low walls, wheat fields, castle on the hill.
- *Simplistic:* Wheat as flat yellow cards; walls as plain boxes with tile texture; castle as clean geometric shapes.
- *Why:* AS/WO.
- *Replace with:* Wheat with height/colour variation and wind; stone wall kit; castle rebuilt from the fortification kit with weathering.
- *Target:* Late-afternoon light across a field to a fortress that looks besieged by time.

**09 Dusk village — 0, −10, yaw 2.6, 19:36** and **10 Night village — −2, −4, yaw 2.2, 22:30 (`low1280-10-night-village.jpg`)**
- *Now:* Both read as daylight (see §1.1).
- *Simplistic:* No darkness, so lanterns cannot do any work.
- *Why:* Lighting curve or settle time (RE/AD).
- *Replace with:* Time-of-day lighting per `GRAPHICS_ART_DIRECTION_V6.md` §4; lanterns with real falloff and local shadows on High.
- *Target:* Blue dark, warm windows, fire-lit faces.

### 2.3 Cookie's Castle (`castle`)

**11 Castle hall interior — 0, 40, yaw 0, 12:00 (`low1280-11-castle-hall-interior.jpg`)**
- *Now:* A long room with striped wallpaper, wainscot, a giant copper cup, lettered blocks, chibi skeleton guards, a chain of rings.
- *Simplistic:* Bright toy palette, perfect square floor tiles, no dust, no age.
- *Why:* AD (toy rendered as toy) + AS.
- *Replace with:* The same canon objects rendered as a real, giant, abandoned nursery: cracked lacquer on the blocks, tarnished copper with dents, mould on the wallpaper, warped boards, dust shafts.
- *Target:* Uncanny, not cute.

**12 Cookie arena — 0, 86 (`low1280-12-cookie-arena.jpg`) and boss shots 30/31 cookie**
- *Now:* Giant A/B blocks, a striped curtain, wooden floor; a rocking-horse foe in the foreground (procedural `buildRockingHorse()`); Cookie herself is a procedural penguin rig (`buildCookie()`: body, head, beak, flippers) built from primitives.
- *Simplistic:* Blocks look like Roblox props; the horse is faceted primitives; the boss is a primitive toy penguin.
- *Why:* AS/AD — both rigs are code-built shapes rigidly weighted to bones, posed in code (`engine/rig.ts`).
- *Replace with:* An authored antique rocking horse (carved wood, horsehair mane, chipped paint, iron runners) and Cookie as a giant, old, stitched penguin plush gone wrong — see the boss brief in `CHARACTER_AND_ANIMATION_TRANSFORMATION.md` §5.1.
- *Target:* Toys the size of houses that have been waiting in the dark for a century.

### 2.4 Medieval Kingdom / Harrenvale (`kingdom`)

**13 Harrenvale market — 0, 0, yaw 0.5, 15:00 (`low1280-13-harrenvale-market.jpg`, `low390-…`, `low844-…`)**
- *Now:* The best-looking world scene: half-timbered houses with jetties, stalls, a stone castle wall and towers.
- *Simplistic:* The square is a flat grey plane; towers are clean cylinders; walls repeat a single tile texture; a tiny chibi NPC in green in the middle of a huge empty square.
- *Why:* WO (empty space), AS (no ground detail, no kit wear), AD.
- *Replace with:* Cobbles with gutters and wear, crowd of realistic townsfolk, stone kit with buttresses and weathering, banners with cloth sim on High.
- *Target:* A busy market under a fortress, wet cobbles, hanging signs.

**14 Kingsroad — 0, −120, yaw 0, 11:00**
- *Now:* Road, low walls, fields.
- *Simplistic:* Same as 08.
- *Why/Replace/Target:* As 08, with road ruts and roadside clutter (milestones, gibbet, carts).

### 2.5 Hunting Grounds / Blackwood (`hunt`)

**15 Blackwood — −28, −70, yaw 0.4, 14:00** and **16 Hunting grounds deep — 10, 40, yaw 1.2, 17:00**
- *Now:* Darker forest; a raised stone platform with tile cap; bushes.
- *Simplistic:* Platform is a box with a repeated brick texture; bushes are uniform blobs; pines are absent where the bible asks for vertical pines.
- *Why:* AS/WO/AD.
- *Replace with:* Pine forest kit (bark, needles, frost fern), ruined hunting lodge from the stone kit, mist cards.
- *Target:* A cold dark pine forest in mist; the lodge as a ruin, not a box.

### 2.6 Royal Kennels (`kennel`)

**17 Kennels interior — 0, 40, yaw 0, 20:00**
- *Now:* Brick corridor, rugs, kennel gates; "DEED DONE" banner.
- *Simplistic:* Brick walls are flat planes; floor grid; rugs as flat quads.
- *Why:* AS/RE (no normal/AO).
- *Replace with:* Dungeon/kennel kit (vaulted runs, iron bars, straw, bowls, chains — bible), baked lighting.
- *Target:* Torchlit vaulted runs, straw and iron, the red-collar motif.

**Boss — Boe, the Collared Hound (`low1280-30-boss-boe-intro.jpg`, `31-…-fight.jpg`)**
- *Now:* A small brown spaniel with a red collar in a dark arena with bones.
- *Simplistic:* The dog reads as a plush toy (flat colour, no fur); the arena's centrepiece is a box tower.
- *Why:* AS — Boe is a code-built rig (`buildBoe()` in `play/bosses/boe.ts`): primitive parts rigidly weighted to bones, flat colours, no fur.
- *Replace with:* Boss brief §5.2 of `CHARACTER_AND_ANIMATION_TRANSFORMATION.md` — a real cocker spaniel enlarged to horse size, matted fur cards, a collar with a bell, phase-3 ear-wings.
- *Target:* Pity and dread: a beloved dog grown wrong.

### 2.7 Dark Mire / Drear (`mire`)

**18 Mire — Drear village — −36, 50, yaw 0.4, 14:00 (`low1280-18-mire-drear.jpg`)** and **19 Mire water — 0, 0**
- *Now:* Stilt houses, plank walkways, bell, dead trees, reeds, dark water; player half-submerged.
- *Simplistic:* Water is a uniform grey-blue sheet; planks are perfect; dead trees are thin black lines.
- *Why:* RE (water), AS.
- *Replace with:* Black, oily, reflective mire water with scum and floating debris; rotten timber; willow and reed kit; drifting fog.
- *Target:* Pity and rot (bible): knee-deep black water, green-black tile, a bell under the surface.

### 2.8 Keep (`keep`)

**20 Keep court — 0, 40, yaw 0, 12:00 (`low1280-20-keep-court.jpg`)**
- *Now:* Dark tiled court in rain; chibi knights; banners.
- *Simplistic:* Knights are KayKit chibi; floor is a uniform grid.
- *Why:* AS.
- *Replace with:* Realistic armoured soldiers (GX-D04), courtyard paving with puddles in rain.
- *Target:* Black-plate soldiers in rain-soaked stone.

**Boss — Finlay, Captain of the March (`low1280-31-boss-finlay-fight.jpg`)**
- *Now:* A chibi knight on a rain-lit ruined rampart with braziers (Finlay is built with the procedural `buildHuman()` rig plus plate pieces, `play/bosses/finlay.ts`).
- *Simplistic:* Chibi knight; ruins are dark boxes; nothing marks him as a captain.
- *Why:* AS/AD.
- *Replace with:* Brief §5.3 — stocky, blonde, field-captain black plate, long sword; helm off in phase 2.
- *Target:* A man, not a mascot.

### 2.9 Undead Wasteland (`waste`)

**21 Wasteland — 0, 0, yaw 0.3, 13:00 (`low1280-21-wasteland.jpg`)** and **22 Waste camp — −26, −92, yaw 0.5, 18:00**
- *Now:* Ash-grey ground, a giant rib-cage arch, bare trees, black poles, a teal shrine disc around the player, falling ash.
- *Simplistic:* The ribs are smooth white tubes; the shrine is a flat teal disc; poles are black sticks; terrain is a smooth grey surface.
- *Why:* AS/RE/AD.
- *Replace with:* Scanned bone material, weathered and cracked ribs half-buried; ash-dust terrain with drifts; shrine as carved stone with a cold light; ruined posts with cloth.
- *Target:* Grief, not gore-poster: ash wind, cloth, a citadel on the horizon, almost no red.

### 2.10 Grave Citadel (`citadel`)

**23 Citadel hall — 0, 40, yaw 0, 12:00**
- *Now:* Red carpet down a dark hall, green braziers, chibi barbarian guards with spiked helmets.
- *Simplistic:* Guards are KayKit barbarians — the most cartoon-like models in the game.
- *Why:* AS.
- *Replace with:* Undead guard family (GX-D05), hall from the gothic kit, candles and cold seal light.
- *Target:* A throne hall of the dead.

**Boss — The Grave King (`low1280-30-boss-grave_king-intro.jpg`, `31-…-fight.jpg`)**
- *Now:* The KayKit `skeleton_warrior.glb` scaled ×2.35 with a crown added in code (`play/bosses/graveking.ts` line 21), in front of a fan-shaped throne. Scaling a chibi keeps chibi proportions.
- *Simplistic:* **The final boss of the game is the least threatening silhouette in it.** Short, big-headed, with a toy crown.
- *Why:* AS/AD.
- *Replace with:* The commissioned Grave King (§5.4 of `CHARACTER_AND_ANIMATION_TRANSFORMATION.md`): 2.6 m, rotted-gold crown fused to the skull, a cloak stitched from the names of the dead, grave iron, a sceptre and the Grave Blade.
- *Target:* The image people screenshot.

### 2.11 Phone viewports

**390×844 portrait (`low390-*.jpg`) and 844×390 landscape (`low844-*.jpg`)**
- *Now:* Portrait: the player occupies ≈ 15% of the screen height at the centre; HUD and controls take the top and bottom fifths. Landscape: HUD panels, minimap and the large banner ("THE MARCH MARKS YOU") cover ≈ 40% of the frame on arrival.
- *Simplistic:* The world is a strip between UI; what little is visible is dominated by the chibi player.
- *Why:* CA (portrait distance 7.2 m but centred), UI density (UI is outside this package's scope except for framing).
- *Replace with:* Camera framing per `GRAPHICS_ART_DIRECTION_V6.md` §7; banner duration and size reviewed under the UI lane (U-xx, V5).
- *Target:* On a phone in landscape, the world is the picture.

---

## 3. Systems not reachable in this audit

| System | Why not reached | Who closes it |
| --- | --- | --- |
| High (and non-existent Ultra) visuals; Medium for all but four scenes | SwiftShader stalls (§1.1) | GX-A01 on desktop GPU + reference phone |
| Character creator, inventory/bag, journal, pause | Not captured this round (V5 `VISUAL_AUDIT.md` covered them at `707cc91`; no code changes since in `ui/`) | GX-A01 |
| Weapons close-up, armour sets | No inventory scripting in the capture | GX-A01 |
| Cinematics (boss intros as authored) | Only the boss intro frame was captured | GX-A01 |
| Weather variety (only the rain in Keep/Finlay and ash in Waste were seen) | Weather is not exposed as a `__veyr` hook | GX-A01 adds a hook |
| Real night and dusk | See §1.1 | GX-A01 |
| Real frame times | Forbidden to infer from headless | GX-A04 on D6 devices |

---

## 4. Asset inventory (Measured)

| Asset | Count | Detail | Verdict |
| --- | --- | --- | --- |
| KayKit Adventurers (knight, barbarian, mage, rogue, rogue_hooded) | 5 GLB | 5.7–6.7k tris, 1024 palette atlas, no normal map, 41 joints, 18 clips; CC0 | **Replace** for player, NPCs, soldiers and bosses. Keep only as greybox stand-ins until replacements land |
| KayKit Skeletons (mage, minion, rogue, warrior) | 4 GLB | 4.6–5.9k tris, 13 clips; CC0 | **Replace** (undead family) |
| Procedural rigs (`engine/rig.ts`: `buildHuman`, `buildQuad`, `buildCookie`, `buildRockingHorse`; `buildBoe` in `play/bosses/boe.ts`) | Code | Primitive parts rigidly weighted to bones, flat vertex colours, every pose computed in code. Used for villagers (`play/npcs.ts`), goblins, redcaps and toy soldiers (`play/mobs.ts`), Finlay, Cookie, Boe and the rocking horse; and as the fallback while GLBs load | **Replace** — this is the second chibi system |
| Quaternius animals (deer, horse, husky, stag, wolf) | 5 GLB | 1.9–3.7k tris, flat `baseColorFactor`, no textures; CC0 | **Replace** wolves and hounds first (combat foes), deer/stag/horse second |
| Key art | `keyart.webp` 1920×1280, `keyart-sm` 960×640 | Painterly-realistic | Keep for now; replace with in-engine shot later |
| Zone art | 9 × `zone-*.webp` 1260×540 | Painterly | Keep; regenerate after Phase D to match the 3D |
| World textures | ≈ 15 canvas-painted textures, 32–512 px | Procedural, no PBR maps | **Replace** with the material library |
| World meshes | All procedural (`props.ts`, `kit.ts`, `zones/*.ts`, ≈ 7,500 lines of zone code) | Boxes, cylinders, extrusions, cards | **Replace** with kits; keep layout data and gameplay positions |
| Total shipped art | 4.5 MB models + 1.4 MB art | — | A grounded-realistic look needs ≈ 60–150 MB total, streamed per region (`GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` §4) |

---

## 5. Why it looks like Roblox — ranked causes

| Rank | Cause | Class | Share of the problem (judgement) | Fix |
| --- | --- | --- | --- | --- |
| 1 | Chibi KayKit humanoids everywhere (player, NPCs, soldiers, Finlay, Grave King) | AS + AD | ≈ 30% | Realistic character base + families + boss commissions (Phase D) |
| 2 | Box-built buildings and props without bevels, trims or wear | AS + WO | ≈ 15% | Modular PBR kits (Phase C) |
| 3 | No PBR, no IBL: Lambert + hemisphere fill | RE | ≈ 12% | PBR factory + IBL (Phase B) |
| 4 | Canvas textures; no normal/roughness/AO detail | AS + RE | ≈ 10% | Material library + KTX2 (Phase B/C) |
| 5 | Vertex-colour terrain, uniform lime grass | AS + RE | ≈ 10% | Terrain splat + grass system (Phase B/C) |
| 6 | Bright saturated grade with lifted shadows; night not dark | AD + RE | ≈ 7% | Grade retune + time-of-day (Phase B) |
| 7 | Camera high, far and centred | CA | ≈ 6% | Shoulder camera (Phase D) |
| 8 | Toy motifs rendered as toys | AD | ≈ 4% | Re-art direction of canon "wrong things" (Phase C/E) |
| 9 | Chibi animation set | AN | ≈ 4% | Realistic locomotion + combat set (Phase D) |
| 10 | Untextured animals | AS | ≈ 2% | Creature replacements (Phase D) |

The percentages are an informed judgement for prioritisation, not a measurement.

---

## 6. Additional capture runs

- **Medium 1920×1080** (scenes 00, 00b, 01, 06, 13, 21): completed. Counts as reported by `__veyr.perf()` — Hearthfen square 254 calls / 779k triangles (identical to Low, the V5 anomaly again), forest edge 226 calls / 755k triangles, Harrenvale 221 / 407k, Wasteland 268 / 337k. **These Medium call/triangle figures are not trustworthy** (V5 finding: `renderer.info` resets per render call; BENCH-01 per-pass instrumentation is unmerged) and are not quoted as budget evidence. The **program count is meaningful: 108 → 119 shader programs on Medium against a budget of 44**, reproducing the V5 finding. Frame rates from this run (0.3–0.9 fps) are SwiftShader artefacts and mean nothing.
