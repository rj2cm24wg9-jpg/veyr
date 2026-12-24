# Veyrmarch graphics implementation specification

**V5, 29 November 2026.** Replaces V1–V4 (history in git). V5 corrects the measurement method, adds the per-pass budgets, the material architecture, the Low-tier design, NPC variety, environment briefs and asset production routes. Built against production commit `eb6ca56`, re-verified today. Authority for look: `Docs/art/ART_DIRECTION_BIBLE.md`. This document turns that bible into implementation: visual identity per region and actor, the rendering architecture and its quality tiers, the animation system, effects, the asset briefs, and the benchmark that proves each step. Task IDs refer to `Docs/programme/TRANSFORMATION_BACKLOG.md` (V4).

**Labels used throughout.** *Measured* = observed in this repository on 29 November 2026, with the method stated. *Target* = a starting goal to validate. *Unverified* = assumed and must be measured by Devin.

## 0. Where the graphics stand (measured)

| Item | Value | Method |
| --- | --- | --- |
| Material constructions in `web/src` | `MeshLambertMaterial` 56, `MeshPhongMaterial` 15, `MeshStandardMaterial` 13, `MeshBasicMaterial` 24 | `grep "new THREE.Mesh…Material"` (V3 reported 71/16/21/30 because it counted every mention, not constructions) |
| Image-based lighting, LOD, KTX2 | None | grep for `PMREM`, `scene.environment`, `THREE.LOD`, `KTX2` |
| Skinned-model culling | Disabled on every glTF mesh (`frustumCulled = false` in `engine/models.ts`) | Code |
| Models | 14 GLB, 4.5 MB, Meshopt + quantisation, WebP texture on humanoids | `public/models` |
| KayKit humanoid rig | 41 joints: `root hips spine chest head`, `upperarm/lowerarm/wrist/hand/handslot .l/.r`, `upperleg/lowerleg/foot/toes .l/.r`, plus IK control bones | GLB JSON |
| KayKit knight | ≈ 6,650 triangles, 1 atlas texture, 18 clips (`Idle`, `Walking_A`, `Running_A`, `Dodge_Forward`, `Blocking`, `Hit_A`, `Death_A`, four 1H attacks, `2H_Melee_Attack_Chop`, …) | GLB JSON |
| Quaternius wolf | ≈ 1,960 triangles, 51 joints, 7 clips (`Walk`, `Gallop`, `Attack`, `Idle_HitReact_Left`, `Death`, …) | GLB JSON |
| Benchmark (Low, 1280×720, headless counts) | Hearthfen square 254 calls / 779k tris / 36 programs; forest edge 233 / 759k; Harrenvale 221 / 407k; Mire 164 / 222k; further views in `Docs/perf/BENCH_BASELINE_2026-11-29.md` | §8 procedure, run today |
| Benchmark (Medium, 1280×720) | Same calls and triangles as Low; **108 shader programs** (Low 36), rising to 127 after six zones. High and the other viewports were not completed under SwiftShader | `Docs/perf/BENCH_BASELINE_2026-11-29.md` |
| Zone memory | Textures rise from 292 to 785 and programs only grow across zone visits; no unload path exists | PERF-03 |
| Frame times | **Not measured.** Headless SwiftShader runs at 1–3 fps and says nothing about phones | — |
| **V5 finding: batching already exists** | Foliage and clutter are already merged per material into 64 m chunks with distance culling (`engine/kit.ts` `ChunkBatch`, used by `overworld.ts`, `mire.ts`, `kingdom.ts` and `hunt.ts`). Repeated props use `Scatter` (instancing) and `Batch` (merging). The triangle excess is therefore mostly **dense merged forest with no LOD**, not unbatched trees. The remaining draw calls are mainly **unbatched buildings, props, actors and effects** | Code reading; BENCH-02 must confirm the split |
| **V5 finding: shader variants** | `customProgramCacheKey` embeds numeric parameters: `windy${strength}_${from}_${scale}`, `windyBaked${strength}`, `…|paint${amount}` and `…|water2|${flow}|${sc}|${murk}|…` (`engine/kit.ts` ≈ lines 109, 131, 195 and 811). **Every distinct value compiles a new program.** There are also 7 `ShaderMaterial`s (sky, two particle systems, two effects, the seal) and four built-in material types × skinning × map / vertex-colour variants | Code reading; PERF-04 |
| **V5 finding: the tiers in code** | **Low:** no shadows, no post, no MSAA, pixel ratio 1.0, draw distance 95 m, grass 0. **Medium:** one 1024 shadow map with radius 34, lite post, MSAA, pixel ratio 1.5, 150 m, grass 40. **High:** 4096 shadow map with radius 55, full post, pixel ratio 2.0, 200 m, grass 60. An automatic step-down runs when fps < 24. **No Ultra tier exists** | `Game.ts` ≈ lines 263–296, 3626, 3662, 3836 |
| **V5 finding: Medium and High counts are not trustworthy** | Medium reported **exactly** Low's 254 calls and 779,425 triangles, although Medium enables a shadow pass, MSAA and post-processing. `__veyr.perf()` reads `renderer.info.render` once after the frame. `info.autoReset` is on, and a post-processed frame makes several `renderer.render` calls (`engine/post.ts` ≈ line 142). The reading therefore depends on which render reset the counter last. Which part of the frame the 254 represents is **unknown**. **Low counts are valid**: one render call, no shadows, no post. BENCH-01 instruments each pass (`Docs/perf/README.md` §3) before any Medium or High count is quoted | Code reading of `Game.ts` ≈ line 5325 and `engine/post.ts` ≈ line 142; the anomaly in the V4 baseline |

The two conflicting V3 figures are both right about different scenes. 254 calls / 779k triangles is the Hearthfen square at Low. 119 / 303k was the cold-open Kingsroad spawn. From now on only the named benchmark views in `Docs/perf/README.md` are quoted.

## 1. Visual identity

### 1.1 The rule that makes Veyrmarch recognisable

**"Pale stone, dark timber, copper nails, wet moss, honey light, and one wrong thing."** This is the art bible's north star.

Every frame shows:

1. **A warm key light and a cool fill.** "Painted Dusk": key amber `#FFC890`, shadow violet-blue `#3A3050`.
2. **One readable silhouette in the foreground.** The player, a foe or a landmark.
3. **A landmark on the horizon** the player cannot reach yet.
4. **One "wrong" object that carries the region's story.** A toy, a collar bell, a drowned bell, a femur crown.

Surfaces are **stylised-real**:

- real proportions with simplified mid-frequencies;
- hand-painted albedo with photo-sourced roughness;
- macro wear (chips, soot, moss, wet edges), never pore detail.

The shared culture is the binding grammar: the same masonry, timber and copper fittings across regions, changed by **dressing and weather**, never by a new art style.

### 1.2 Global palette and material values

| Family | Albedo range (sRGB) | Roughness | Metal | Notes |
| --- | --- | --- | --- | --- |
| Pale stone | `#B8AE9C`–`#D9D0BE` | 0.75–0.9 | 0 | Moss in crevices by vertex mask |
| Dark timber | `#3B2A1E`–`#5A4330` | 0.7–0.85 | 0 | Grain in the normal map at 1k, end-grain on beams |
| Plaster / wattle | `#D8CBB2`–`#E8DFCB` | 0.9 | 0 | Soot gradient near roofs |
| Thatch | `#9A7A48`–`#B89A5E` | 0.95 | 0 | Alpha-card fringe |
| Slate | `#4A4C52`–`#5E626A` | 0.55 wet / 0.8 dry | 0 | Wet-map driven by weather |
| Copper fittings | `#B06A3A` (fresh), `#5E8A72` (verdigris) | 0.4 | 1.0 | Small, high-value accents |
| Iron / steel | `#5A5E64`–`#8A8F96` | 0.35–0.5 | 1.0 | Honed, never mirror (bible) |
| Black plate (Keep) | `#1C1D22` | 0.45 | 1.0 | Edge wear `#6A6E78` |
| Cloth | Region palette | 0.85–0.95 | 0 | — |
| Skin | Six tones from the creator | 0.55 | 0 | Subsurface faked with a warm rim term on High |

### 1.3 Region sheets

Each region: one signature colour, one material dressing, one weather, one landmark, and its horizon.

| Region (zone id) | Signature colour | Palette | Materials and dressing | Light | Weather | Architecture / silhouette | Wrong object and story props | Landmark (in region) | Horizon (next) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Hearthfen** (`over`, village) | Honey green `#9BAA5A` | Honey `#E8C27A`, moss `#5F7A3A`, plaster, red tiles `#A2533A` | Half-timber, thatch, wattle fences, smoke, laundry lines, beehives (Penn) | Warm, low sun mornings, shafts through smoke | Drizzle, pollen haze | Steep thatched roofs; the bell frame as the village silhouette | Toy soldiers left on doorsteps; the penguin rhyme chalked on a wall | The bell frame | Cookie's Castle on its hill, lit from within |
| **Giant Forest** (`over`, wild) | Moss gold `#B8A24A` | Bark `#4A3A2A`, roots, fern `#4E6E34` | Giant roots as bridges, toy-coloured mushrooms near the castle | Shafts through canopy | Mist in hollows | Trunks 4–8 m wide; roots as walls | A music box half-swallowed by a root | The giant hollow tree | Kingdom towers to the east |
| **Cookie's Castle** (`castle`) | Toy red `#C8382E` | Nursery pastels over grey stone; brass `#C9A24A` | Oversized blocks, wallpaper over stone, wind-up keys | Warm interior candles, cold window light | — | Nursery fossilised into a keep | Every toy faces the throne | The music box in the courtyard | — |
| **Harrenvale and the Kingdom** (`kingdom`) | Wheat gold `#D6B45A` | Pale walls, banner blue `#2E4A7A`, split-sun gold | Market stalls, banners, wheat fields, a quarry, gallows | Clear noon, long dusk | Rain fronts, fog mornings | Crenellated walls, square towers, church spire | Voss's wax seals on every door; a struck-out name on the ledger board | The Royal Fortress on the hill | The Mire's drowned bell tower south |
| **Hunting Grounds / Blackwood** (`hunt`) | Pine black-green `#2E3A2C` | Bark black, frost-grey fern | Lodge timbers, hunting stands, antler racks | Cold, dim, low fog | Mist | Vertical pines, the ruined lodge | Collars on posts | The ruined lodge shrine | The Kennels' cave mouth |
| **Royal Kennels** (`kennel`) | Collar red `#9A2A22` | Straw, iron bars, leather | Kennel runs, bowls, chains, the bell gate | Torchlit amber | — | Long vaulted runs | Boe's red collar motif everywhere | Boe's den | — |
| **Dark Mire / Drear** (`mire`) | Cold teal `#3E7A72` | Black water `#0E1A18`, rot green `#5A6A2A`, wax candle | Boardwalks, stilt houses, reeds, bells on posts | Overcast, low contrast, will-o'-wisps | Fog, spore drift | Leaning stilt houses; a sunken chapel | Bells that ring with no rope | The drowned bell tower | The Black Keep across the water |
| **Black Keep** (`keep`) | Rain grey `#5C6068` | Black plate, wet slate, iron | Barracks, armoury racks, crypt niches | Grey rain sky (as shipped), lightning silhouettes | Rain (always) | Brutal square keep, the broken ring at the top | Armour stands with no one in them | The broken ring | Ash below, white sky |
| **Undead Wasteland** (`waste`) | Ash rose `#B89A98` | Ash `#C8C0B8`, bone `#E0D6C2`, cloth rags | Dead villages, rib bridges, banners, graves | Flat white sun, no shadows' warmth | Ash fall | Collapsed roofs, the mesa | Names scratched on everything | Necromancer towers | The Dead Citadel on the mesa |
| **Dead Citadel** (`citadel`) | Corpse green `#6A8A5A` | Green-grey stone, gold leaf `#C8A040` | Vaulted nave, femur throne, roll-hall carvings | Ghost-green fill, gold key on the throne | — | Spired, ribbed | The roll of the March carved floor to ceiling | The Throne of Femurs | The salt road's white glare (epilogue) |

### 1.4 Characters, enemies, bosses, equipment

| Subject | Visual direction | Silhouette rule (must read at 30 px tall on a phone) |
| --- | --- | --- |
| **Player** | Human 7–7.5 heads (bible §3). Practical clothes that show wear; armour reads by slot; the equipped weapon is always visible, on the hand or on the back | Shoulders wider than hips; a clear weapon line; a cloak or hood edge to break the back view |
| Villagers | Same base mesh at 6–8k triangles; aprons, hats, tools; schedule props | One prop per role (a basket, a hammer) |
| Harrenvale people | Cleaner cloth, blue and gold; guards in tabards | Tabard and spear for guards |
| Drear people | Waxed coats, bells on belts | Hunched, lantern held |
| Wolves, hounds | Real animals, readable fur masses; black wolves larger, red eyes (exists) | Head low when stalking, high when alerted |
| Goblins, Redcap | Short, wiry; the Redcap with a red cap and a cleaver | Big head, long arms |
| Bandits, deserters | Ragged leather; deserters in broken plate | Deserters taller with a shield |
| Drowned | Bloated cloth, weeds, chains | Slumped, arms forward |
| Witches | Long coats, bell charms, bone staffs | Tall hats, long sleeves |
| Black guards, keep knights | Black plate, no plumes; keep knights larger | Square shoulders, kite shields |
| Skeletons, undead knights | KayKit-style bone with March tabards in rags | Shield and spear lines |
| Ghosts | Translucent cloth, faces hidden | Fading edges; solid when attacking |
| Necromancers | Robes, censers, bone masks | Staff higher than the head |
| **Cookie** | Plush over brass armature (bible); button eyes; a caller's coat | Round and comic in phase 1; spiky armature in phase 2 |
| **Boe** | A real cocker spaniel (bible: "keep him recognisable"), red collar; ear-wings in phase 3 | Dog silhouette until phase 3 |
| **Finlay** | Stocky, blonde, field-captain black plate (bible), long sword, no shield; helm off in phase 2 | Broad, low stance |
| **Grave King** | Tall crowned skeleton king in rotted gold and green; sceptre and Grave Blade; a cloak of names | Taller than every foe; the crown is the read |
| Weapons | Family by silhouette (blade, head, haft); tier by material (copper, iron, steel, black iron, grave iron) | A mace head is never sword-shaped |
| Armour | Leather (laced, stitched), iron (riveted mail), steel (plate edges), houndhide (fur trims), Black Knight (black plate), grave iron (green-black, bone rivets) | Each set changes the shoulder line |

### 1.5 UI and cinematics

- **UI:** keep leather and brass. Cinzel for titles and Alegreya Sans for text, both self-hosted (P0-05). Item art is painted icons, lit consistently from the top left. Panels have a single texture with no gradients over art.
- **Cinematic language:** short shots (2–4 s), slow dolly, low angle for bosses, letterbox 2.35:1 on wide screens and 2:1 on phones. Never hide a gameplay tell. Every shot is skippable after the first viewing.

## 2. The player character (brief A-02 / A-03)

> **Built, 24 Dec 2026, and differently from this brief.** Every player is one of five realistic people on one 52-joint skeleton (`mixamorig:` names, not KayKit's), with nine fitted suits of armour, two levels of detail and no animation clips.
> What exists and how to add to it: `Docs/art/CHARACTER_PIPELINE.md`. The brief below stays as the record of what was asked for.

| Requirement | Specification |
| --- | --- |
| Purpose | Replace the KayKit adventurer as the player and as the base for named NPCs |
| Proportions | 7–7.5 heads; height 1.78 m (male base) / 1.68 m (female base); hands 1.1× real scale (bible "slightly larger hands") |
| Body variants | Two base bodies (the creator's `body` 0–2 maps to them plus a broad build blend shape) |
| Polygons | LOD0 14–16k triangles (body + head + default clothes); LOD1 6k; LOD2 2.5k (beyond 25 m) |
| Head | Separate mesh with three face presets and blend shapes for blink and jaw (N-07 (deferred)); hair as mesh cards (six styles) with a shaved option (exists in code) |
| Textures | One 2048 atlas (High) / 1024 (Medium) / 512 (Low): albedo, normal, ORM (occlusion-roughness-metal). Skin tone and hair colour by shader parameters, not by textures |
| Skeleton | **Use the KayKit joint names and hierarchy** (`root, hips, spine, chest, head, upperarm.l …, handslot.l/.r, upperleg.l …, toes.r`) so every existing KayKit clip retargets with zero renaming. Add `neck`, `clavicle.l/.r`, `jaw`, `cloak.1–3`, `back_slot`, `hip_slot.l/.r`. Drop the IK control bones from the export (runtime IK is code) |
| Equipment | Modular skinned meshes per slot (head, chest, hands, legs, feet, cloak), each weighted to the same skeleton; body parts under armour hidden by a per-slot mask to avoid clipping |
| Attachment points | `handslot.r` main hand, `handslot.l` off hand, `back_slot` two-handed weapon when sheathed, `hip_slot.l` one-handed when sheathed |
| Materials | One lit material (standard + painted chunk) per mesh; dye colours by parameter (the creator's coat colour) |
| Export | glTF 2.0 binary, +Y up, metres, applied transforms, single skin, animations separate (§5) |
| Loaded by | `engine/models.ts` `ModelActor`, `play/gear.ts` `syncGear` (same interface as today) |
| Provenance | Commissioned or built in house with full rights assigned to the owner; source `.blend` delivered |
| Variants required | Two bodies × three faces × six hair styles; armour sets: leather, iron, steel, houndhide, Black Knight, grave iron; cloak |
| Acceptance | At 844×390 Low, the player's shoulders, weapon and cloak read in a back view at the default camera (5.8 m); A/B screenshot against today's model approved by the owner |
| Cost | **Not approved.** Indicative effort 60–120 artist hours for the base and rig, 15–30 hours per armour set; the owner obtains quotes (D5) |

### 2.1 Player character: what makes it look better in play (V5 additions)

| Area | Requirement | How it is checked |
| --- | --- | --- |
| Silhouette | <ul><li>Shoulders 1.25× hip width, read in back view at 5.8 m.</li><li>Every chest piece changes the shoulder line (pauldron, fur trim, leather collar).</li><li>The equipped weapon is always visible, in the hand or on the back or hip socket.</li></ul> | VR-02 back-view screenshot per armour set at 844×390 Low; three testers name the set from the silhouette (≥ 4/6 sets) |
| Head and face | <ul><li>Separate head mesh at 3–4k triangles of LOD0's budget.</li><li>Eyes with a separate wet layer only on High.</li><li>Blend shapes `blink`, `jaw_open`, `brow_down`.</li><li>Three face presets per body.</li></ul> | Creator screenshots of each preset at 1280×720 High |
| Hands | 1.1× scale (bible); four-finger curl pose for the grip, two for the off-hand. The weapon grip must be within 1 cm of the palm's centre | Unit: the distance between the `handslot.r` socket and the palm landmark after export, ≤ 1 cm |
| Cloth and armour | <ul><li>Layering order skin → underlayer → armour → cloak.</li><li>Each slot hides the body regions it covers through a per-slot mask (no clipping).</li><li>A cloak uses 3 bones (`cloak.1–3`), with spring motion in N-04.</li></ul> | Clip check: 20 poses per set, no skin pixels visible through armour (render test) |
| Materials | <ul><li>Leather roughness 0.6–0.75, metal 0.3–0.45 with metalness 1 on plate.</li><li>Cloth 0.85.</li><li>A painted macro pass in the albedo, so it never looks like raw scan.</li></ul> | Material reference sheet (§1.2) per set |
| Motion | Natural speeds as §5.4; turn-in-place and starts/stops (N-01); directional reactions (N-03) | N-01 foot-slide test; the CB-08 human feel check |
| LOD | <ul><li>LOD0 at 0–12 m; LOD1 at 12–25 m; LOD2 beyond 25 m.</li><li>Remote players in co-op use LOD1 by default.</li><li>The local player never drops below LOD1.</li></ul> | BENCH counts with four players |
| Equipment visibility | <ul><li>Every one of the 6 armour sets and 6 weapon families changes the model.</li><li>Since 24 Dec 2026 each worn piece draws the matching part of a fitted suit and hides the body under it (`engine/people-cut.ts`, `Docs/art/CHARACTER_PIPELINE.md`).</li></ul> | Screenshot per set and family |

### 2.2 NPC variety (V5)

Today named NPCs and crowds reuse the five KayKit adventurer bodies with colour changes. V5 makes important characters memorable and crowds varied, without a model per villager.

| Tier | Who | Construction | Budget |
| --- | --- | --- | --- |
| **Named, story-critical** | Tanic, Mara, Elspeth, Voss, Phem, Caldus, Finlay (out of armour), Odo | Base body + **unique head** + one **unique costume piece** (Tanic's too-fine workshop coat; Caldus's last-rites stole) + a signature prop | 10–14k triangles; 1024 atlas |
| **Named, minor** | The remaining shipped named NPCs | Base body + one of 8 heads + a costume from the regional kit + a role prop | 8–10k triangles; shared regional atlas |
| **Crowd** | Unnamed villagers, guards, priests | Base body + randomised head (8) × hair (6) × regional costume (3 per region) × palette (4) × role prop | 6–8k triangles (LOD1 of the base); shared atlas |

**Rules.**

1. No two named NPCs in the same zone share both head and costume. A unit test checks the NPC tables.
2. Each region has its own costume set:
   - Hearthfen: aprons and work clothes;
   - Harrenvale: blue and gold tabards;
   - Drear: waxed coats with bells;
   - Wasteland priests: last-rites stoles.
3. The **one prop per role** silhouette rule (§1.4) holds for every crowd member.

**Until the new base exists (D4/D5):** Devin can produce the variety on the KayKit bodies through head swaps (the 5 GLBs), the palette and prop attachment. That is task A-24 (P2), and it needs no commission.

## 3. Environments

### 3.1 Approach

Keep the zone builders and their procedural *placement* (`world/zones/*.ts`, `world/overworld.ts`). Replace procedural *geometry* with kit pieces loaded as instanced glTF. A builder call such as `cottage(x, z, rot)` keeps its signature and places kit pieces instead of boxes, so zones migrate one builder at a time (A-20a…).

### 3.2 Kits

| Kit | Pieces (first pass) | Budget per piece | Texture | Used in |
| --- | --- | --- | --- | --- |
| **Medieval building kit** | Wall 2 m and 4 m (stone, plaster+timber, wattle), corner, door frame and door, window frame and shutter, beam set, roof sections (thatch, slate, tile) at 45° and 60°, ridge, chimney, gable, stair, balcony, porch post, fence, wall cap | 300–1,500 | One 2048 trim sheet (stone, timber, plaster, thatch, slate, tile strips) + tiling 1024 sets | Hearthfen, Harrenvale, Drear, Wasteland villages (dressed) |
| **Castle kit** | Curtain wall, tower (square, round), battlement, gatehouse, arch, buttress, vault rib, column, floor tiles | 500–2,500 | Same trim sheet + castle stone set | Castle, Fortress, Keep, Citadel |
| **Ruins kit** | Broken walls, fallen columns, collapsed roofs, rubble piles | 300–1,200 | Same | Waste, Hunt, Keep |
| **Rocks and cliffs** | 6 rocks, 4 cliff faces, 2 boulders, 3 scree piles | 300–1,000 | Rock set 1024 + triplanar | All outdoor |
| **Trees** | Oak (giant variant), pine, birch, dead tree, willow (Mire), bushes ×3, fern ×2, flowers ×4, reeds | Tree 1.5–2.5k + cards; plants 50–300 | Foliage atlas 2048 | By region |
| **Props** | Barrel, crate, sack, cart, well, market stall, anvil, bench, beehive, laundry line, grave set (5), banner set, bell (3 sizes), lantern, torch, campfire, chains, cages | 100–1,000 | Props atlas | All |
| **Interior dressing** | Tables, beds, shelves, books, candles, rugs, weapon racks, armour stands, crypt niches | 100–800 | Props atlas | Interiors |
| **Region specials** | Nursery blocks and toys (castle); stilt house kit (Drear); femur throne and court niches (Citadel); rib bridge (Waste) | 500–3,000 | Region atlas 1024 | One region each |

### 3.3 Terrain and ground

- **Splat terrain (G-10).** Four layers per zone from a 512 weight texture: grass, dirt, rock and path, with a region swap for the fourth (mud in the Mire, ash in the Waste).
- **Shading.** Triplanar blending on slopes over 35°. Macro tint noise at 40 m scale to kill tiling.
- **Paths.** Painted into the weight map from the existing road splines.
- **Ground cover.** Grass ring (G-11) with density by tier. Flowers are clustered by authored masks, not random.

### 3.4 Landmarks and horizon

Each landmark in §1.3 is a single authored glTF (3–8k triangles) with an impostor (two octahedral views baked to a 512 atlas) for the horizon (G-14). Each zone shows the next zone's landmark impostor at the right bearing.

### 3.5 Environment briefs by category (V5)

**The rule that governs every brief.** A piece of dressing earns its place only if it does at least one of these:

- improves **readability**: paths, cover, danger;
- tells a **story** of the place;
- **guides** the player: landmarks, light, colour leading lines;
- **rewards** looking.

Generic filler (random barrels, scattered crates) is removed rather than added. G-13 and EX-01 reviews reject it.

| Category | Construction and budget | Region identity (from §1.3) | Low behaviour | Acceptance |
| --- | --- | --- | --- | --- |
| **Forests and foliage** | <ul><li>Hero trees: 3 species per region at 1.5–2.5k triangles with cards, plus `ChunkBatch` LOD (G-12a).</li><li>Understorey in clusters of 5–12, never uniform scatter.</li><li>Clearings every 40–60 m for combat space.</li></ul> | <ul><li>Giant Forest: giant oaks with root bridges.</li><li>Blackwood: vertical pines and frost fern.</li><li>Mire: willows and reeds.</li><li>Waste: dead trees only.</li></ul> | Draw distance 100 m, impostors beyond | Forest-edge benchmark view inside budget; three clearings visible from the forest path |
| **Villages and settlements** | <ul><li>Kit buildings (A-20).</li><li>Every building has a door, a light and one story prop (beehive, laundry, forge).</li><li>Streets 4–6 m wide for co-op.</li></ul> | <ul><li>Hearthfen: half-timber and thatch.</li><li>Harrenvale: pale stone and banners.</li><li>Drear: stilt houses and bells.</li></ul> | Merged per chunk (G-13) | Hearthfen square view ≤ 120 calls at Low |
| **Buildings and interiors** | Interior dressing kit (A-23); every interior has one visible light source (window or hearth) and one readable exit | Kennels: straw and runs; Keep: armoury racks; Citadel: roll-hall carvings | Emissive in place of lights | Screenshot set per interior; light-source check |
| **Castles and ruins** | Castle kit and ruins kit; ruins show **why** they fell (scorch, collapse direction) | Cookie's nursery-over-stone; Keep brutal squares; Citadel spires | Same meshes, LOD1 beyond 40 m | Silhouette screenshots from the approach |
| **Terrain and ground** | Splat terrain (G-10): four layers, triplanar on slopes, macro tint, paths painted from road splines | Mud (Mire), ash (Waste), straw (Kennels) as the fourth layer | Same splat, no normal maps | No visible tiling at 30 m (screenshot review) |
| **Rivers and water** | Existing water shader with flow and depth tint; banks with reeds or stones; knee-deep water slows (RG-03) | Mire: black water; Wasteland: still, dead river | No glitter, opaque edge | Water readable as shallow or deep in screenshots |
| **Rocks and cliffs** | Rock set (A-21) with triplanar; cliffs bound zones visibly | Grey granite (Hearthfen); wet slate (Keep); bone-white (Waste) | LOD1 beyond 30 m | No floating rocks (ground-contact test) |
| **Paths and roads** | Painted into the splat; edge stones or ruts; signposts at junctions | Kingsroad cobbles near Harrenvale; boardwalks in the Mire | Same | Every main-quest destination reachable by a visible path (E2E route check) |
| **Props and landmarks** | Props atlas; one landmark per region (§1.3), visible from the region entrance | Bell tower, castle, cathedral, Keep, Citadel | Impostor at distance | The landmark is visible in the region-entry screenshot |
| **Graves, dungeons, arenas** | Grave set (5) with shipped inscriptions (`data/naming.ts`); arenas round or oval with clear edges and no camera traps | Grave King court with six niches and two braziers (BS-01); Finlay's broken ring | Same geometry | Boss camera never clips the arena wall (BT-*-06) |
| **Lighting, fog, atmosphere** | IBL per zone (G-01); height fog per region; time of day as shipped | Honey dusk (Hearthfen); grey rain (Keep); flat white (Waste) | Fog and grade only | Screenshots at four hours per region |
| **Weather and effects** | Weather state machine (G-15): clear, overcast, rain, fog, ash | Keep: always rain; Waste: ash fall | Particles near the camera only | Weather cost ≤ 1 ms on desktop (headless counts plus device) |

## 4. Rendering architecture

### 4.1 Implementation order (V5)

The order is fixed: each step depends on the previous one being measured.

1. **BENCH-01** (measurement corrected, all tiers and viewports) → **BENCH-02** (attribution by pass and builder). Nothing visual changes before both are filed.
2. **Budget recovery.**
   - **P0-12:** skinned-actor culling.
   - **PERF-03:** zone lifecycle.
   - **PERF-04:** program-key hygiene.
   - **G-13:** merge village buildings and props per material per chunk.
   - **G-12a:** LOD on the existing procedural forest chunks.

   These buy budget back; the target is that every Low view is inside its budget (§4.3) *before* step 3.
3. **G-01:** IBL / PMREM (the precondition for PBR looking right).
4. **G-02:** material unification through the factory (§4.4), one zone per PR behind a flag.
5. **G-03:** shadows (CSM on Medium and High, blob shadows on Low) and **G-04** (post by tier).
6. **G-10:** splat terrain, and **G-11:** the grass ring.
7. **G-12b:** LODs for kit assets as they arrive, and **G-14:** impostors.
8. **G-05:** atmosphere; **G-15:** weather; **G-16:** interior light plans.
9. **A-10:** KTX2, as soon as the first image textures ship. It is a pipeline step, not a look change.
10. **G-17:** Ultra (desktop extras), last and optional.

### 4.2 Features, cost, fallback, test

Costs are **targets** until measured on the reference phones (P0-09).

**Tiers (V5).** Three tiers ship: Low, Medium and High. **Ultra** is an optional desktop tier (G-17, P2) built last. It is never required by the game-complete gate, and no other task may depend on it. The bible's four-tier list stands, with Ultra later.

| Feature | What it does | Low | Medium | High | Ultra (G-17) | Expected cost (to verify) | Test |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tone mapping | ACES filmic (exists) | ✓ | ✓ | ✓ | ✓ | ~0 | Screenshot compare |
| Colour grade | LUT per region and hour | ✓ (folded into the output pass) | ✓ | ✓ | ✓ | < 0.3 ms on phone | Grade screenshot set |
| IBL / PMREM | Sky to cube, environment lighting | 32 px, per zone | 64 px, per hour | 128 px | 256 px | Regeneration 2–6 ms, amortised over 10 frames | Frame spike log |
| PBR materials | Standard material + painted chunk | ✓ (no normal maps) | Normal maps on heroes | Normal + ORM everywhere | Same | Programs within the §4.3 targets (28 / 44 / 52 at a cold Hearthfen start) | `renderer.info.programs` |
| Shadows | Directional | Blob decals under actors | CSM 2 cascades @1024 | CSM 3 @2048 | CSM 4 @4096 | Medium: +1 shadow pass ≈ +40–60% of opaque draw calls | Draw-call delta |
| Ambient occlusion | Contact darkening | Baked vertex AO only | Baked | Baked + GTAO/N8AO half res | Full res | 1.5–3 ms High desktop | Frame log |
| Bloom | Glow on emissives | — | Half-res, 3 mips | Full chain | Same | 0.8–1.5 ms Medium phone | Device |
| Fog / scattering | Height fog + sun in-scatter (`engine/shading.ts`) | Height fog + in-scatter | Same | + light shafts (screen-space, fog-gated) | Same | Shafts 1 ms High | Screenshot at 09:00 forest |
| Water | Existing shader + depth tint | No glitter, opaque edge | Normal | + depth fade | + planar reflection in two hero spots | Reflection doubles scene cost in view; hero spots only | Device |
| Vegetation wind | Vertex shader sway | ✓ (cheap) | ✓ | ✓ | ✓ | Negligible | Visual |
| Grass ring | Instanced blades | Off | 25 m | 45 m | 60 m | Medium ≤ 40k blades | Count |
| Weather | Rain, wetness, ash | Rain particles near camera only; wetness uniform | Same + puddle decals | + splashes | Same | ≤ 1 ms | Device |
| Anti-aliasing | MSAA, and a temporal resolve on High (`engine/temporal.ts`) | Off (pixel ratio 1) | MSAA 2× | MSAA 2× + TAA over 16 positions | Same | — | Edge screenshot |
| Contact shadows | Short march toward the sun through last frame's depth | — | — | ✓ | ✓ | Unmeasured on a real GPU | Before/after screenshot |
| Screen reflections | Smooth surfaces and water march last frame's picture, falling back to the HDR environment | — (environment only) | — (environment only) | ✓ | ✓ | Unmeasured on a real GPU | Before/after screenshot |
| Motion blur | Per-object velocity, a fixed 1/110 s shutter; Settings switch, off with reduced motion | — | — | ✓ | ✓ | Unmeasured on a real GPU | Before/after screenshot |
| Pixel ratio cap | — | 1.0 | 1.5 | 2.0 | Device | — | — |
| Draw distance | — | 100 m + impostors | 150 m | 200 m | 260 m | — | Benchmark |

**Not adopted:**

- real-time global illumination;
- volumetric fog with ray marching;
- WebGPU as the only path;
- a new engine.

None of these are justified on phones at this scale. Screen-space reflections were on this list until 23 Dec 2026; the owner asked for them, and they run on High only.

### 4.3 Budgets per tier and per render pass (V5)

The totals are unchanged from V3 and are **not** weakened. V5 splits them by pass, so it is visible whether shadows and post can fit. All counts are per frame, measured with the corrected method (`Docs/perf/README.md` §3).

| Budget | Low (phone) | Medium (phone) | High (desktop) | Ultra (desktop, optional G-17) |
| --- | --- | --- | --- | --- |
| Main pass draw calls | ≤ 115 | ≤ 115 | ≤ 250 | ≤ 300 |
| Shadow pass draw calls | 0 (blob decals are in the main pass) | ≤ 55 (2 cascades, casters only, distance 40 m) | ≤ 130 (3 cascades) | ≤ 180 (4 cascades) |
| Post and UI full-screen passes | ≤ 5 | ≤ 10 | ≤ 20 | ≤ 25 |
| **Total draw calls** | **≤ 120** | **≤ 180** | **≤ 400** | ≤ 505 |
| Main pass triangles | **≤ 250k** | ≤ 450k | ≤ 1.5M | ≤ 2.5M |
| Shadow pass triangles | 0 | ≤ 150k | ≤ 600k | ≤ 1M |
| Shader programs, cold start in Hearthfen | ≤ 28 | ≤ 44 | ≤ 52 | ≤ 60 |
| Textures, single zone, cold | ≤ 300 | ≤ 320 | ≤ 340 | — |
| Texture growth after six zones and a return | ≤ +20% over cold (PERF-03) | Same | Same | Same |
| Frame time (real device only) | p95 ≤ 33.3 ms | p95 ≤ 33.3 ms | p95 ≤ 16.7 ms | p95 ≤ 16.7 ms |
| Measured today (Hearthfen square, Low, 1280×720) | 254 calls / 779k tris / 36 programs / 292 textures | Not validly measured | Not measured | Does not exist |

**Can the features fit?** Medium adds a shadow pass. In three.js that pass re-draws every shadow-casting mesh once per cascade. Fitting 55 shadow calls needs three things:

1. Only actors, buildings and big rocks cast.
2. Foliage chunks cast only within 40 m.
3. Merged chunks cast as one call each.

So the main-pass reduction from step 2 of §4.1 is a **precondition** for G-03, not a nice-to-have. If BENCH-02 shows the main pass cannot reach 115 at Medium after the recovery tasks, the response is **not** to raise the budget. It is to:

- cut the Medium shadow distance (40 → 25 m);
- drop the second cascade;
- or take Medium's shadows to blob shadows plus a single cascade for actors only.

Whichever is chosen is recorded in the stage report.

**Shader programs.** The program targets are measurable, because `renderer.info.programs` lists every compiled `WebGLProgram` with its cache key. They are achievable if PERF-04 removes the per-value cache keys and G-02 folds the four material types into the factory's few bases. They are still **targets until BENCH-02 attributes the 36 / 108**. If the attribution shows a floor above the target (for example, three.js compiling depth variants for every custom-chunk material), Devin files the evidence and the owner decides. The target never changes silently.

### 4.4 Material architecture (V5; G-02 and PERF-04)

**One factory, few bases, parameters as uniforms.** `web/src/game/engine/materials.ts` becomes the only place that constructs world materials. Zone builders ask for a material by *role*.

```ts
// engine/materials.ts (target interface; G-02)
type Role = "stone" | "plaster" | "timber" | "thatch" | "slate" | "metal" | "cloth" | "foliage" | "bark"
          | "ground" | "water" | "skin" | "emissive" | "toy" | "bone";
type Look = { tint?: number; roughness?: number; paint?: number; wet?: number; wind?: WindParams; atlasTile?: number };
function mat(role: Role, look?: Look): THREE.Material;   // cached by (role, feature flags), never by numeric look values
```

**Bases.** Each base is one `MeshStandardMaterial` program per feature combination. Numeric looks (tint, roughness, paint amount, wind strength, water flow) are **per-instance attributes or uniforms**, so they never form part of `customProgramCacheKey`.

| Base | Features | Used by |
| --- | --- | --- |
| `world` | Painted chunk; vertex colour; atlas map | Buildings, props, rocks |
| `world+wind` | `world` + sway, driven by a vertex attribute | Foliage, cloth, banners |
| `terrain` | Splat with four layers and triplanar on slopes | Ground |
| `water` | Water chunk with flow uniforms | Water |
| `actor` | Skinned `MeshStandardMaterial` + rim chunk (from `engine/rig.ts` `rimPatch`) | Player, NPCs, foes |
| `unlit` | `MeshBasicMaterial` | UI-in-world, decals |

**Rules (enforced by a unit test in PERF-04).**

1. No `customProgramCacheKey` may contain a number.
2. No zone file calls `new THREE.Mesh*Material` directly; `grep` in CI fails the build.
3. Each base's program count, read from `renderer.info.programs` after warm-up, is reported in the BENCH output.
4. Material *instances* are cached by role and look, so two cottages with the same look share one material.
5. Texture atlases are per kit (trim sheet, props, foliage, weapons), so merging per material is possible (G-13).

### 4.5 Making Low attractive, not an emergency fallback (V5)

Low is the tier most players on phones will see. **Its look is designed, not subtracted.**

| Low technique | Purpose | Cost |
| --- | --- | --- |
| Baked vertex AO on every kit piece and chunk (exists as `aoTint`; extend it to kit assets) | Grounds objects without SSAO | 0 at runtime |
| Blob shadow decals under every actor and large prop (pooled) | Contact and readability | 1 merged call |
| Rim light chunk on characters (exists: `rimPatch`) | Silhouettes read against busy ground | 0 |
| Colour grade folded into the tone-mapping output pass (no composer) | Keeps each region's palette (`ZONE_GRADES`) | ≈ 0 |
| Height fog (exists: `installHeightFog`) tuned per region | Depth and atmosphere at 95–100 m | 0 |
| Landmark impostors at the horizon (G-14) | Sense of place beyond the draw distance | 1–2 calls |
| Ground texture variation (splat macro tint) in place of grass | Fields don't look bare | 0 |
| Emissive flicker in place of lights (fire, lanterns) | Night still reads | 0 |
| Boss tells, decals and red-tell flashes identical to High | Gameplay never depends on tier | — |

**Acceptance (VR-01 Low set).**

- The owner and two testers rate the Low screenshots of all six benchmark views at ≥ 3/5 for "looks intentional", against today's Low.
- No view looks flat-shaded or unlit.

### 4.6 Sources of draw calls (to attribute in BENCH-02)

| Source | Today | V5 treatment |
| --- | --- | --- |
| Procedural buildings in `overworld.ts` and zone builders (many meshes per building) | Not merged | G-13: merge per material per 32 m chunk; instance repeated whole buildings |
| Props (barrels, fences, graves) | Some `Scatter` instancing | G-13: every repeated prop instanced through `Scatter` |
| Foliage and clutter | `ChunkBatch`: one call per material per 64 m chunk | G-12a: two LOD levels per chunk (full, 35% decimated) + impostor cards beyond 120 m |
| Actors (players, foes, NPCs) | Culling disabled on skinned glTF meshes | P0-12: precomputed bounds |
| Effects (particles, decals, glows) | Several systems | One call per system (exists); count them in BENCH-02 |
| Water, sky, terrain | 1–4 calls | Unchanged |

## 5. Animation system

### 5.1 Strategy

- **One humanoid skeleton** (the KayKit names, §2), used by:
  - the player;
  - NPCs;
  - every humanoid foe, including skeletons, which already share it;
  - Finlay;
  - the Grave King.
- **One quadruped convention** for wolves, hounds, boars and Boe, based on the Quaternius wolf rig.
- Bosses with unique bodies (Cookie) keep their own rig and the procedural `Poser`.

### 5.2 Clip naming

`<Family>_<Action>_<Variant>`, for example:

- `Sword_Light_1`, `Sword_Heavy`, `Sword_Charged`, `Sword_Run_Attack`;
- `Loco_Run_F`, `Loco_Strafe_L`, `Loco_Turn_180`;
- `React_Hit_Back`, `React_Stagger`, `React_Knockdown`, `React_GetUp`;
- `Death_Fwd`;
- `Roll_F`;
- `Block_Idle`, `Parry`;
- `Emote_Point`.

KayKit names stay valid through an alias table (`1H_Melee_Attack_Chop` → `Sword_Light_1`) so nothing breaks during migration.

### 5.3 Markers (one format, shared by code and art)

Sidecar `clips.json` beside each model (glTF has no standard event track, and Blender's exporter does not export pose markers):

```json
{ "Sword_Light_1": { "len": 0.60, "windup_end": 0.18, "active": [0.18, 0.30], "cancel_from": 0.45,
                     "trail": [0.15, 0.32], "step": [0.0, 0.2, 0.35], "sfx": { "swing": 0.16 } } }
```

`tools/assets/export_markers.py` writes it from Blender pose markers. For KayKit clips the file is authored once by hand. One accessor (`engine/anim/markers.ts`) serves gameplay (the hit window), effects (the trail), audio (swing) and footsteps (`step`). **Gameplay reads damage windows only from here**, so animation and hits cannot disagree (CB-01).

### 5.4 Blending architecture

`engine/anim/` contains:

| Module | Role |
| --- | --- |
| `Locomotion` | 1D blend by actual speed at the controller's nodes: idle < 0.3, walk 1.6, run 4.2, sprint 6.4 m/s (gameplay design §13.1 is the single source); clip playback rate = node speed ÷ the clip's measured `speed` in `clips.json`, clamped 0.8–1.25; start, stop and 180° turn clips; 2D strafe blend under lock |
| `ActionSlot` | One full-body action at a time with cross-fade-in 0.08 s and out 0.15 s; its normalised time drives the markers |
| `UpperLayer` | Additive upper-body clips: drink, cast, block-while-moving |
| `FootIK` | Two-bone IK per leg from `groundAt`, ±25 cm, blended out during actions |
| `LookAt` | Head and chest toward the lock target or dialogue partner, clamped 60° |

### 5.5 Migration from today's code, with the existing KayKit models (V5)

**What exists** (GLB inspection, 29 November).

- The five adventurer bodies share one 41-joint skeleton. `adv_knight.glb` carries the 18 shared clips:
  - attacks: `1H_Melee_Attack_Chop`, `…_Slice_Diagonal`, `…_Slice_Horizontal`, `…_Stab`, `2H_Melee_Attack_Chop`;
  - defence and movement: `Blocking`, `Dodge_Forward`, `Idle`, `Walking_A`, `Running_A`;
  - reactions: `Hit_A`, `Death_A`;
  - other: `Cheer`, `Interact`, `Sit_Floor_Idle`, `Spellcast_Shoot`, `Unarmed_Melee_Attack_Punch_A/B`.
- The four skeleton GLBs share the same 41 joints with 13 clips (adding `Idle_Combat`, `Spellcast_Raise` and `Walking_D_Skeletons`).
- The five Quaternius animals each have their own rig (38–51 joints) and 7 clips (`Walk`, `Gallop`, `Attack` or `Attack_Headbutt`, `Idle_HitReact_Left`, `Death`, `Eating`, `Idle`).

**Steps.**

1. **N-00:** wrap `ModelActor.pose()` behind `ActionSlot`. Behaviour is identical, proven by seeded frame captures.
2. **N-02:** hand-author `clips.json` for the 18 adventurer clips and 13 skeleton clips.
   - Markers: `windup_end`, `active`, `cancel_from`, `trail`, `step`, `sfx`. Natural `speed` for the locomotion clips.
   - Gameplay reads hit windows only from these files from then on (CB-01).
   - **Rule: a clip whose visible contact falls outside its `active` window fails CT-02**, so a weapon can never visibly hit outside its collision window.
3. **N-01:** `Locomotion` on `Idle` / `Walking_A` / `Running_A` at the node speeds in §5.4. Sprint plays `Running_A` at `6.4 / speed(Running_A)`. Strafe under lock-on uses `Walking_A` with procedural hip yaw until strafe clips exist.
4. **CB-02:** family movesets map onto the existing attack clips.
   - **Sword:** `Slice_Horizontal`, `Slice_Diagonal`, `Chop`.
   - **Mace:** `2H_Chop` for the heavy and `Chop` for the light.
   - **Spear:** `Stab`.

   Timing is distinguished by playback rate, from `swingScale` today. Each family's `clips.json` entry declares its own windows.
5. **N-03:** directional reactions, as additive offsets on `Hit_A` (front/back/left/right) and as a procedural stagger and knockdown, until A-01's clip list delivers real clips.
6. **N-06:** quadrupeds keep their Quaternius rigs. A `clips.json` per animal gives `Attack` its windows, and the wolf `Gallop` gets a natural speed.
7. **Bosses.**
   - **Cookie** and the rocking horse keep the procedural `Poser`.
   - **Finlay** already wears the knight body (commit `d194a0d`), so his tables move to `clips.json` timing in BS-04.
   - **The Grave King** uses `skeleton_warrior.glb` as placeholder until A-08, with timing from `bossTables.ts`, since Poser-driven attacks have no clips.

**One timing source.** The shared contract is `engine/anim/markers.ts` (CB-00).

- `hitWindow(clip)`, `trail(clip)`, `sfxAt(clip)` and `steps(clip)` all read `clips.json`, falling back to the action's `hitAt` when a clip has no entry.
- Gameplay (CB-01), the trail (F-01), audio (CB-07, AU-02) and footsteps (AU-01) all call this module, so they cannot disagree.
- Procedural bosses expose the same interface from their tables.

### 5.6 Required clip list (minimum viable set, per humanoid)

| Category | Clips | Today (KayKit) |
| --- | --- | --- |
| Locomotion | Idle, Walk, Run, Sprint, Start, Stop, Turn180, Strafe L/R/B | Idle, Walking_A, Running_A (rest missing) |
| Defence | Block_Idle, Block_Hit, Parry, Guard_Break | Blocking (others missing) |
| Evasion | Roll F/B/L/R | Dodge_Forward only |
| Reactions | Hit F/B/L/R, Stagger, Knockdown, GetUp | Hit_A only |
| Death | Death F/B | Death_A |
| Per family (×6) | Light 1–3 (2 for slow families, 4 for daggers), Heavy, Charged, Run_Attack, Finisher | Four 1H attacks + one 2H chop shared |
| Other | Drink, Cast, Interact, Talk gestures ×3 | Spellcast, Interact |

**Source order:**

1. KayKit CC0 clips that fit.
2. Mixamo, baked into our glTF only (licence: no raw redistribution).
3. Hand-keyed in Blender for the family signature attacks.
4. Commissioned (owner decision).

**Never** uncleaned generative motion as final.

## 6. Effects and presentation

| Effect | High | Low fallback | Gameplay-critical? |
| --- | --- | --- | --- |
| Weapon trail | Ribbon from marker `trail` window, tinted by family | Shorter ribbon, no texture | No |
| Impact by surface | Particles + decal + sound (flesh, bone, wood, metal, cloth, toy, water) | Sound + 4 particles | No |
| Hit-stop and shake | By family (campaign design §6.5) | Same (hit-stop is feel, bible) | No |
| Dust (roll, land, footsteps) | Puffs + prints in mud and snow | Puffs only | No |
| Water splash | Ring + droplets | Ring | No |
| Fire / embers | Flicker light + particles | Emissive flicker, no light | No |
| Ember spell | Trail, impact light, scorch | Trail only | No |
| Boss tells | Body pose + ground decal + sound | **Identical on Low** (bible §26: the tell must survive) | **Yes** |
| Unparryable tell | Red flash on the weapon + distinct sound | Same | **Yes** |
| Rain and wet | Particles near camera, wet sheen | Particles, no sheen | No |
| Boss intro shot | Shot system (C-01) | Same, cheaper post | No |
| Victory / reward | Card, light shaft, music sting | Card, sting | No |
| Region reveal | Name card + 3 s shot of the landmark | Name card | No |

Readability rule: no gameplay-critical information depends on post-processing, particles or colour alone. Every tell has a pose, a shape and a sound.

## 7. Asset briefs (prioritised)

Priority is visible gain per cost. **No commission is approved** (D5).

| # | Asset | Use | Tris (LOD0/1/2) | Texture | Rig / anim | Variants | Licence | Loaded by | Task |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Player base + rig | Player, NPC base | 15k / 6k / 2.5k | 2048 atlas | KayKit-compatible skeleton; clip set §5.6 | §2 | Owned, source delivered | `models.ts`, `gear.ts` | A-01, A-02 |
| 2 | Medieval building kit + trim sheet | Every settlement | 300–1,500 per piece | 2048 trim + 1024 sets | — | Stone, plaster, wattle; three roofs | Owned or CC0 base re-painted | Zone builders | A-20 |
| 3 | Terrain layer sets | All outdoor | — | 1024 per layer (albedo, normal, ORM) | — | Grass, dirt, rock, path, mud, ash | CC0 (ambientCG / Poly Haven) graded | `engine/terrain.ts` | G-10 |
| 4 | Trees and plants | Forest, Hunt, Mire | 1.5–2.5k + cards | 2048 foliage atlas | Wind vertex colour | Five species | Owned or CC0 | `engine/kit.ts` | A-22 |
| 5 | Rocks and cliffs | All outdoor | 300–1,000 | 1024 + triplanar | — | 15 pieces | Owned or CC0 | Zone builders | A-21 |
| 6 | Armour sets on the new base | Player | 2–5k per piece | 1024 per set | Skinned to the base | Six sets | Owned | `gear.ts` | A-03 |
| 7 | Weapons per family and tier | Player, foes | 800–2,500 | Shared 1024 weapon atlas | Grip point aligned to `handslot` | Six families × five metals | Owned | `play/weapons.ts` | EC-02 |
| 8 | Grave King + arena kit | Final boss | 18–22k; arena pieces 500–3,000 | 2048 | Humanoid skeleton, unique clip set | Phases: crowned, cracked crown | Commission or in house | `bosses/graveking.ts`, `zones/citadel.ts` | BS-01, A-08 |
| 9 | Finlay | Boss | 16–20k | 2048 | Humanoid; helm-off state | Helm on/off | Same | `bosses/finlay.ts` | A-07 |
| 10 | Boe | Boss | 12–15k | 2048 | Quadruped + wing bones | Collar glow, ear-wings | Same | `bosses/boe.ts` | A-06 |
| 11 | Cookie | Boss | 12–15k | 2048 | Own rig (Poser kept) | Coat closed/open | Same | `boss.ts` | A-05 |
| 12 | Foe family hero meshes | Most fought foes | 3–8k | 1024 | Humanoid or quadruped | Goblin, bandit/deserter, drowned, witch, black guard, ghost, necromancer | Same | `play/mobs.ts` | A-04 |
| 13 | Props, interiors, region specials | Dressing | 100–3,000 | Atlases | — | §3.2 | Owned or CC0 | Zone builders | A-23 |
| 14 | Landmark impostors | Horizon | 3–8k + 512 impostor | — | — | One per region | Owned | `zones/*` | G-14 |
| 15 | Hunt elites, courtiers, toy soldiers, nursery props | Gameplay additions | Reuse + attachments | Existing | Existing | Campaign design | — | mobs, bosses | EX-02, BS-01, RG-01 |

**Export standard for all assets.**

- glTF 2.0 binary.
- Meshopt + quantisation.
- KTX2: ETC1S for colour, UASTC for normals.
- Names per art bible §28.
- One row in `Docs/art/ASSET_REGISTER.csv`, giving source, licence, author, date, tool, and AI assistance (yes/no and how it was cleaned).

### 7.1 Production route, dependencies and acceptance per asset (V5)

**Routes.**

| Route | Meaning | Approval |
| --- | --- | --- |
| **D** | Devin can make it in code, procedurally or in Blender, or by assembling CC0 sources | None needed |
| **P** | Purchase of an existing licensed pack | Owner approval (D5) |
| **C** | Commission from an artist | Owner approval (D5) |

**Every asset** also gets:

- an `ASSET_REGISTER.csv` row (P0-04);
- an `npm run assets:check` pass, covering licence, budgets and export;
- a before/after screenshot at the six benchmark views where it appears.

| # | Asset | Route (and fallback) | Geometry and LOD | Textures and material | Rig and clips | Export | Depends on | Integration path | Acceptance (beyond the common checks) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Player base + rig | **C** (fallback: KayKit bodies with A-24 variety) | 15k / 6k / 2.5k at 0 / 12 / 25 m | 2048 / 1024 / 512 atlas; albedo, normal, ORM; skin and hair as uniforms; `actor` base | 41 KayKit joints + neck, clavicle, jaw, cloak.1–3, back_slot, hip_slot.l; clip list §5.6 | glb, +Y up, metres, one skin, clips separate | D4, D5, A-01 | `engine/models.ts` `ModelActor`; `play/gear.ts` `syncGear` | §2.1 checks; foot-slide < 5 cm; grip within 1 cm |
| 2 | Building kit + trim sheet | **D**: Blender over CC0 trims (P if quality is short) | 300–1,500 a piece; LOD1 at 40 m | 2048 trim + 1024 sets; `world` base | — | glb, meshopt, KTX2 | A-10, A-11 | `cottage()` and similar builder calls keep their signatures (§3.1); G-13 merge | Hearthfen square ≤ 120 calls at Low; VR-01 approval |
| 3 | Terrain layer sets | **D**: ambientCG / Poly Haven CC0, graded | — | 1024 per layer (albedo, normal, ORM); `terrain` base | — | KTX2 | A-10 | `engine/terrain.ts` (G-10) | No visible tiling at 30 m; ≤ 1 extra program |
| 4 | Trees and plants | **D**: Blender + CC0 bark and leaf textures | 1.5–2.5k + cards; chunk LOD | 2048 foliage atlas; `world+wind` | Wind weights in vertex colour | glb | A-11 | `engine/kit.ts` `treeGeo` replaced by kit meshes in `ChunkBatch` | Forest-edge view ≤ 250k triangles at Low |
| 5 | Rocks and cliffs | **D**: Blender sculpt + decimate, triplanar | 300–1,000 | 1024 + triplanar | — | glb | A-11 | `rockGeo` replaced | No floating rocks (ground-contact test) |
| 6 | Armour sets on the new base | **C** (fallback: KayKit grafts as today) | 2–5k a piece | 1024 a set | Skinned to #1 | glb | #1 | `gear.ts` | §2.1 clipping test, 20 poses |
| 7 | Weapons per family and tier | **D**: Blender, 6 families × 5 metals sharing heads and hafts | 800–2,500 | Shared 1024 weapon atlas; metal colour by uniform | Grip point matches `handslot` | glb | A-11 | `play/weapons.ts` `weaponModel` | Grip ≤ 1 cm; family readable at 30 px (three testers) |
| 8 | Grave King + arena kit | Arena **D**; King **C** (fallback: `skeleton_warrior.glb` + crown and cloak attachments) | King 18–22k; arena pieces 500–3,000 | 2048 | Humanoid skeleton; throne idle, sit-to-stand, sweep, kneel command, throw and catch, retreat, death | glb | BS-01 (placeholder first) | `bosses/graveking.ts`, `zones/citadel.ts` | BT-GRAVEKING set; owner VR approval |
| 9 | Finlay | **C** (fallback: shipped knight body) | 16–20k | 2048 | Humanoid; helm on and off | glb | A-01 | `bosses/finlay.ts` | BT-FINLAY set |
| 10 | Boe | **C** (fallback: shipped) | 12–15k | 2048 | Quadruped + wing bones | glb | N-06 | `bosses/boe.ts` | BT-BOE set |
| 11 | Cookie | **C** (fallback: shipped procedural) | 12–15k | 2048 | Own rig with Poser | glb | — | `boss.ts` | BT-COOKIE set |
| 12 | Foe hero meshes | **D** for edits of the KayKit and Quaternius bases (tabards, weeds, chains); **C** for new bodies | 3–8k | 1024 | Shared humanoid or quadruped | glb | A-01 | `play/mobs.ts` | Each family distinguishable at 30 px |
| 13 | Props, interiors, region specials | **D** | 100–3,000 | Props atlas | — | glb | A-11 | Zone builders | §3.5 dressing rule review |
| 14 | Landmark impostors | **D**: baked from the landmark meshes | 512 octahedral atlas | — | — | KTX2 | #2, G-12b | `zones/*` (G-14) | Landmark visible on region entry |
| 15 | Hunt elites, courtiers, toy soldiers | **D**: reuse plus attachments | Reuse | Existing | Existing | glb | EN-01 | mobs, bosses | Silhouette distinct from base foes |

**Priority for visible gain.** The order is:

1. #2 (buildings);
2. #3 (terrain);
3. #4 (trees);
4. #7 (weapons);
5. #8 arena;
6. #5 (rocks);
7. #13 (props);
8. #14 (impostors);
9. #15 (Hunt elites, courtiers, toy soldiers).

These are all route **D**, so they need no spending, and they cover the whole visible world. The **C** items (#1, #6, #8 King, #9–#12) follow only if D5 is approved; each has a shipped fallback, so nothing is blocked.

## 8. Benchmark and screenshot procedure

**Moved in V5** to the single benchmark package, `Docs/perf/README.md`. It covers tiers, the twelve views, viewports, cold, warm, traversal and disposal runs, per-pass counting, memory, real-device frame times and screenshot comparison.

This section previously defined the procedure. It is kept only as a pointer, so the two cannot disagree.

**Rule.** Every graphics PR attaches the before/after BENCH JSON and screenshots for the views it touches: Low and High, at 844×390 and 1280×720. Counts follow the README §3 method. Frame-time claims need the device method in README §6.

## 9. Pipeline steps (unchanged in substance)

1. Source in Blender under `art/source/…` (LFS or external store; never in `web/public`).
2. Export glTF.
3. `tools/assets/import.mjs` (A-11) runs gltf-transform: dedupe, prune, weld, simplify for LODs, meshopt, KTX2, resample.
4. Checks against budget, bone names and licence row. The script fails if any check fails.
5. Output to `web/public/models/<category>/`.
6. Register the asset.

## 10. Audio direction (summary; tasks AU-* in the backlog)

Audio carries gameplay information:

- every attack tell has a sound;
- every surface has footsteps;
- every material has an impact.

Keep the synthesised system for UI and ambience beds, and add recorded foley for:

- footsteps on grass, dirt, stone, wood, water and ash;
- weapon impacts on flesh, bone, wood, metal, shield and toy;
- armour movement in leather, mail and plate.

Also:

- **Bosses:** each gets a motif (exists) and a tell sound per attack.
- **Regions:** each gets an ambience bed with three layers (base, wildlife, weather).
- **Music:** stems already cross-fade; add a victory sting and a reward sting.
- **Format:** Opus ≤ 96 kbps, streamed.
- **Sources:** CC0/CC-BY only, registered.
