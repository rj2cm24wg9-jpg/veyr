# Veyrmarch — Environment and World Visual Transformation (V6)

**Status: authoritative environment plan from 29 November 2026.** Part of the V6 graphics package. Region content (what each place contains and feels like) stays in `Docs/art/ART_DIRECTION_BIBLE.md` §1 and §7–§9 and in the V5 environment briefs (`Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §1.3 and §6). This document says **how each region changes from today's look to the grounded-realistic target**, and defines the modular kit architecture that makes that affordable.

The nine shipped regions (zone ids and world offsets from `world/zones/index.ts`): Hearthfen and the Giant Forest edge (`over`, 0), Cookie's Castle (`castle`, 1200, indoor), Medieval Kingdom/Harrenvale (`kingdom`, 3000), Hunting Grounds/Blackwood (`hunt`, 5000), Royal Kennels (`kennel`, 7000, indoor), Dark Mire/Drear (`mire`, 9000), the Keep (`keep`, 11000, indoor), Undead Wasteland (`waste`, 13000) and the Grave Citadel (`citadel`, 15000, indoor).

---

## 1. Modular kit architecture

### 1.1 Kits (shared across regions; dressing changes per region, never the style)

| Kit | Pieces (minimum) | Texture strategy | Triangles per piece | Regions |
| --- | --- | --- | --- | --- |
| **K1 Timber-frame village** | Walls 2/4 m (plaster+timber, wattle, stone plinth), corners, jetty beams, doors, shutters, windows with glass, roofs (thatch, tile, slate) at 45°/60°, ridges, chimneys, porches, stairs, fences | One 2048 trim sheet (beams, mouldings, edges) + tiling 1–2k sets (plaster, thatch, tile) + vertex-colour grime mask | 300–1,500 | over, kingdom, mire (stilt variant), waste (ruined variant) |
| **K2 Fortification** | Curtain walls, towers (round/square), crenellations, gatehouse, portcullis, stairs, buttresses, broken pieces | Ashlar + rubble tiling, trim for edges, moss/water-stain decals | 500–2,500 | kingdom, castle exterior, keep, citadel |
| **K3 Interior / gothic** | Vaulted bays, columns, arches, floors, stairs, doors, windows with tracery, fireplaces, furniture set | Trim + tiling; baked lightmaps | 300–2,000 | castle, keep, citadel, kennel |
| **K4 Dungeon/kennel** | Kennel runs, iron bars, gates, troughs, chains, straw piles | As K3 + metal | 200–1,200 | kennel, keep cells |
| **K5 Nature — temperate** | Oak (giant + normal), birch, beech, bushes (3), ferns (3), grass sets (3), flowers, fallen logs, stumps, roots, mushrooms | Scanned bark/leaf atlases | Trees 4–10k + impostor; plants 50–600 | over, hunt (partly) |
| **K6 Nature — pine/cold** | Pines (3), dead pine, frost fern, moss boulders | Scanned | As K5 | hunt |
| **K7 Nature — wetland** | Willow, dead trees (3), reeds, lily pads, scum decals, peat banks | Scanned | As K5 | mire |
| **K8 Nature — dead/ash** | Dead trees, bone deposits, ash drifts, charred stumps | Scanned + authored bone | As K5 | waste |
| **K9 Rocks and cliffs** | Boulders (6), cliff faces (4), scree, ledges, standing stones | Scanned, triplanar blend into terrain | 1–5k | all exteriors |
| **K10 Props** | Barrels, crates, sacks, carts, market stalls, tools, lanterns, signs, banners, candles, bones, weapons racks | Shared prop atlas 2048 | 100–3,000 | all |
| **K11 Roads and decals** | Road splines (dirt, cobble, paved), ruts, puddles, mud, leaves, blood, cracks, moss | Decal atlas | — | all |

### 1.2 Kit rules

- Every kit piece snaps on a 0.5 m grid with pivots at the base; bevel widths are consistent (2–4 cm) so pieces read as one building.
- Static kit pieces are **merged per chunk at load** (V5 G-13) and drawn with one material per texture set; a village costs a handful of draw calls instead of hundreds.
- The procedural building functions in `world/props.ts` become **assemblers** that read a building description (`{ footprint, storeys, roof, style, wear }`) and place kit pieces. Gameplay positions, doors and colliders stay where they are.
- Variation comes from per-instance looks (tint, wear, wetness, moss amount) — never from new materials (V5 rule: no numbers in program cache keys).

---

## 2. Terrain and ground

| Element | Today | Target |
| --- | --- | --- |
| Surface | Vertex-coloured grid, 2 m step | Same mesh (keeps collision), shaded with a 4–8 layer splat per region; height-blended transitions; macro variation texture to break tiling at distance |
| Cliffs | Steep terrain | K9 cliff meshes blended with triplanar rock |
| Paths and roads | Vertex colour | Spline roads (K11) with mud edges and wheel ruts |
| Wetness | None | Per-layer wetness driven by weather and a hand-painted "wet mask" around water |
| Grass | Uniform lime tufts | Three grass sets per region with colour variation, density map, distance fade, wind; flowers and weeds in clusters |
| Decals | None | Mud, leaves, puddles, stains, blood (K11) |

Splat weights are painted per region at 0.5 m texel resolution (one RGBA + one extra map) and stored with the zone data. **New file:** `world/zones/<region>/splat.ktx2` (or `.png` → KTX2 in build).

---

## 3. Region plans

Each region lists: **today** (evidence id from `AAA_GRAPHICS_CURRENT_STATE_AUDIT.md` §2), **kits**, **materials**, **hero assets**, **lighting/weather**, **fixed VQ scenes** (three per region — the permanent before/after cameras).

### 3.1 Hearthfen and the Giant Forest edge (`over`)
- **Today:** 01–10. Toy village, uniform grass, cone trees.
- **Kits:** K1 (thatch/tile), K5 (giant oak hero), K9, K10, K11.
- **Materials:** limestone, lime plaster (clean/stained), oak (fresh/grey), thatch (fresh/mossy), red tile, mud, leaf litter.
- **Hero assets:** the bell frame (the village silhouette), Tanic's workshop, the well, the giant oaks with root bridges, the creek bridge.
- **Light/weather:** hero morning (`GRAPHICS_ART_DIRECTION_V6.md` §4), drizzle, pollen haze, chimney smoke.
- **VQ scenes:** VQ-over-1 square (1.5, −16, yaw 3.3, 10:00); VQ-over-2 creek bridge (3, 42, 0.2, 09:00); VQ-over-3 deep forest (−30, 100, 0.8, 16:00).

### 3.2 Cookie's Castle (`castle`)
- **Today:** 11–12. Bright nursery, square tiles, toy blocks.
- **Kits:** K3, K10 (giant-scale nursery props authored as aged antiques).
- **Materials:** cracked lacquer, faded paint on wood, tarnished copper, mouldy wallpaper, warped oak boards, dust.
- **Hero assets:** the giant rocking horse (Cookie), letter blocks, the copper cup, the striped canopy, the chain of rings.
- **Light:** high windows with dust shafts; candle clusters; the arena lit like a forgotten playroom at dusk.
- **VQ scenes:** VQ-castle-1 hall (0, 40, 0, 12:00); VQ-castle-2 arena (0, 86); VQ-castle-3 exterior on its hill (seen from Hearthfen, new camera, GX-A01 defines).

### 3.3 Medieval Kingdom / Harrenvale (`kingdom`)
- **Today:** 13–14. Best current scene; empty grey square; clean towers.
- **Kits:** K1 (jettied town houses), K2, K10 (market), K11 (cobbles).
- **Materials:** pale limestone, wet cobble, slate, painted timber, banners (split-sun).
- **Hero assets:** the fortress on the hill, the market cross, the gatehouse.
- **Light/weather:** afternoon sun, passing rain with wet cobbles.
- **VQ scenes:** VQ-kingdom-1 market (0, 0, 0.5, 15:00); VQ-kingdom-2 Kingsroad (0, −120, 0, 11:00); VQ-kingdom-3 gatehouse close-up (GX-A01 defines).

### 3.4 Hunting Grounds / Blackwood (`hunt`)
- **Today:** 15–16. Dark forest without pines; box platform.
- **Kits:** K6, K9, K2 (ruined lodge in stone and timber), K10 (hunting stands, antler racks).
- **Materials:** pine bark, needles, frost fern, wet rock, old timber.
- **Hero assets:** the ruined lodge shrine, collars on posts, the Kennels' cave mouth.
- **Light/weather:** cold dim light, low fog, mist cards.
- **VQ scenes:** VQ-hunt-1 Blackwood (−28, −70, 0.4, 14:00); VQ-hunt-2 deep (10, 40, 1.2, 17:00); VQ-hunt-3 cave mouth (GX-A01 defines).

### 3.5 Royal Kennels (`kennel`)
- **Today:** 17 and Boe's arena. Flat brick, grid floor.
- **Kits:** K4, K3.
- **Materials:** brick (soot, damp), straw, iron (rusted), leather, red collar cloth.
- **Hero assets:** Boe's den, the bell gate.
- **Light:** torchlit amber, baked lightmaps.
- **VQ scenes:** VQ-kennel-1 runs (0, 40, 0, 20:00); VQ-kennel-2 Boe arena (0, 116); VQ-kennel-3 bell gate (GX-A01 defines).

### 3.6 Dark Mire / Drear (`mire`)
- **Today:** 18–19. Grey sheet water, perfect planks.
- **Kits:** K1 (stilt variant), K7, K10 (bells, nets, eel traps).
- **Materials:** black oily water, rotten wet timber, green-black tile, peat.
- **Hero assets:** the drowned bell, Drear's bell tower, the stilt village.
- **Light/weather:** overcast, drifting fog, drizzle; lantern light on water.
- **VQ scenes:** VQ-mire-1 Drear (−36, 50, 0.4, 14:00); VQ-mire-2 open water (0, 0, 0.4, 14:00); VQ-mire-3 drowned bell (GX-A01 defines).

### 3.7 The Keep (`keep`)
- **Today:** 20 and Finlay's rampart. Dark grid, chibi knights, box ruins.
- **Kits:** K2, K3, K10.
- **Materials:** black-green ruin stone, wet flagstone, black plate, cloth.
- **Hero assets:** the broken rampart, braziers, the gate.
- **Light/weather:** rain at night, brazier key light.
- **VQ scenes:** VQ-keep-1 court (0, 40, 0, 12:00); VQ-keep-2 Finlay arena (0, 124); VQ-keep-3 rampart overview (GX-A01 defines).

### 3.8 Undead Wasteland (`waste`)
- **Today:** 21–22. Smooth grey ground, tube ribs, teal disc shrine.
- **Kits:** K8, K9, K1 (ruined), K10 (cloth, grave markers).
- **Materials:** ash dust, bone (weathered, cracked), charred wood, rag cloth, cold stone.
- **Hero assets:** the giant rib arch half-buried, the Ash Road, the citadel silhouette on the horizon (impostor).
- **Light/weather:** flat cold light, ash wind, low sun at 18:00.
- **VQ scenes:** VQ-waste-1 Ash Road (0, 0, 0.3, 13:00); VQ-waste-2 camp (−26, −92, 0.5, 18:00); VQ-waste-3 citadel view (GX-A01 defines).

### 3.9 Grave Citadel (`citadel`)
- **Today:** 23 and the Grave King's throne. Red carpet, green braziers, chibi barbarians.
- **Kits:** K3 (gothic, decayed), K10 (candles, reliquaries, banners of names).
- **Materials:** grave iron, rotted gold, black marble, wax, bone.
- **Hero assets:** the throne (rebuilt as a throne of interlocked grave markers), the seal, the hall.
- **Light:** cold seal light as key, candle clusters, deep blacks.
- **VQ scenes:** VQ-citadel-1 hall (0, 40, 0, 12:00); VQ-citadel-2 throne arena (0, 112); VQ-citadel-3 approach (GX-A01 defines).

---

## 4. Water, vegetation, ruins and interiors — cross-region systems

| System | Target | Tier scaling |
| --- | --- | --- |
| Water (GX-C06) | Depth colour + absorption, normal-mapped ripples from two scrolling maps + flow map, Fresnel reflection of the IBL, screen-space or planar reflection on High+, foam at intersections, wet banks | Low: depth colour + normals; Medium: + foam; High: + reflection; Ultra: + refraction |
| Vegetation (GX-B10) | Authored trees with 3 LODs + octahedral impostors; instanced grass with distance fade; wind (trunk bend + leaf flutter) | Density 0.25 / 0.5 / 1.0 / 1.5 of authored |
| Ruins | K2/K3 broken variants + rubble scatter + moss decals | Same |
| Interiors | Baked lightmaps (Blender Cycles) on K3/K4 rooms; light probes for actors | Lightmap resolution per tier |

---

## 5. Order of regions

1. **Hearthfen** (first impression, vertical slice, VQ gate #1).
2. **Harrenvale** (best existing scene; proves K1 + K2 together).
3. **Cookie's Castle** (first boss; proves K3 and the "uncanny, not cute" direction).
4. **Blackwood** and **Kennels**, then **Mire**, **Keep**, **Waste**, **Citadel** — campaign order (D16).
