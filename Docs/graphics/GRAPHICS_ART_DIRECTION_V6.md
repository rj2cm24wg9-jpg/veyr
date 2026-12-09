# Veyrmarch — Graphics Art Direction V6 (AAA visual target and art bible)

**Status: authoritative graphics target from 29 November 2026, subject to owner decision D22.** Part of the V6 graphics package (`Docs/graphics/`).

**Relationship to existing documents.**
- `Docs/art/ART_DIRECTION_BIBLE.md` stays authoritative for **what** the world contains: regions, the "one wrong thing" principle, colour language per place, characters, bosses, lore.
- This document replaces the bible's **style lock** ("Stylised-real") and the V5 "painted-real" material intent (`Docs/art/ASSET_AND_GRAPHICS_PIPELINE.md` §1.1–1.2) with a **grounded-realistic** target, if D22 is approved.
- `Docs/VISUAL_AUDIT.md` (which aimed at "Valheim / Tunic / Genshin" stylisation) is superseded.

---

## 1. The owner's references, adapted honestly

The references are *Red Dead Redemption 2* and *GTA VI*. What makes those images work is not polygon count. It is five things, and each one can be adapted for a browser game in a dark medieval setting:

| What RDR2/GTA VI do | What Veyrmarch adopts | What Veyrmarch cannot copy, and why |
| --- | --- | --- |
| **Physically plausible materials**: wood that is dry or wet, metal that reflects sky, mud that is dark and glossy where it is wet | Photographic PBR texture sets (albedo, normal, ORM) on every surface; wetness as a material parameter driven by weather | Per-pixel tessellation, parallax occlusion on everything, 4–8k textures everywhere — memory and bandwidth on phones |
| **Light as the main storyteller**: low sun, long shadows, atmospheric haze, god rays through trees, deep warm interiors | IBL from a per-region sky, low-sun key times, cascaded shadows on desktop, height fog with sun in-scattering, fake volumetric shafts on High | Real-time global illumination, true volumetric clouds, ray-traced reflections |
| **Human proportions and believable people**: real heads, hands, faces, cloth that hangs | Realistic 7.5-head bodies, real faces, layered costumes, hair cards, cloth physics on cloaks only | Hundreds of unique mocapped NPCs, facial performance capture |
| **Dense, authored nature**: grass that moves, forests with undergrowth, mud ruts, puddles | Scanned rock/trunk/plant sets, instanced grass with wind, decals for mud, ruts and puddles, impostors at distance | Full-density foliage to the horizon on phones |
| **Cinematic camera and animation**: weight, momentum, turns that plant feet, a camera that breathes | Lower, wider, over-the-shoulder camera; motion-captured locomotion with turn-in-place and stops; IK feet on slopes | Thousands of contextual animations, physics-driven ragdoll blending everywhere |

**Honest statement of the target.** On a desktop at High or Ultra, Veyrmarch can look like a *good mid-budget grounded fantasy RPG* — darker, wetter, more lived-in, with real people and real materials. On phones it can look clean, textured and atmospheric. **It will not look like RDR2 or GTA VI on any device**, and no plan that claims otherwise is honest. The gap closes by choosing what matters most to the eye — light, materials, people and the ground — and spending there.

---

## 2. Style lock (proposed, D22)

> **Grounded realism, dark medieval, one wrong thing.**
> Real proportions. Real materials. Low, honest light. The world looks like it could exist; the wrongness is in what is there, not in how it is drawn.

| Rule | Detail |
| --- | --- |
| Proportions | Humans 7–7.5 heads. No oversized heads, hands or weapons. Creatures at real anatomy, then pushed one step (longer jaw, heavier shoulders) |
| Materials | Photographic, physically based, worn. Every surface has wear at edges, dirt at the base, moisture where water collects |
| Colour | Desaturated earth base (60–75% of a frame), one warm light family, one accent per region from the bible's palette. No pure saturated primaries outside UI, blood, magic and the "wrong thing" |
| Value | Real blacks. Shadows are allowed to be dark; the V5 grade's lifted toe is removed. Night is dark and lit by fire, moon and lanterns |
| Shape | Bevelled, broken silhouettes. No unbroken 90° edges on any world object larger than a crate |
| Wear and age | Everything is used: stone chipped, timber weathered grey on the sun side, cloth frayed, metal pitted |
| Magic | Rare, cold-coloured, with a physical source (a seal, a bell, a crown). Never a coat of glow over a scene |
| The "wrong thing" | Rendered with the same realism as everything else. Cookie's nursery is a real, giant, centuries-old nursery — painted wood blocks with cracked lacquer, a stained striped canopy, dust in the light — **uncanny, not cute** |

---

## 3. Why the current game reads as Roblox (summary — evidence in `AAA_GRAPHICS_CURRENT_STATE_AUDIT.md`)

| # | Cause | Class |
| --- | --- | --- |
| 1 | Chibi KayKit characters (big heads, mitten hands, 6k tris, palette texture) as player, NPCs and every humanoid boss including the Grave King | Asset + art direction |
| 2 | Box-built buildings with no bevels and flat canvas textures | Asset + world |
| 3 | Lambert lighting with no IBL: every material reacts to light the same way | Rendering |
| 4 | Vertex-coloured terrain with no texture detail | Asset + rendering |
| 5 | Bright, saturated, lifted-shadow grade; night that reads as day | Art direction + rendering |
| 6 | Camera close and high behind a centred chibi player | Camera |
| 7 | Toy-like set dressing (bright toy blocks, giant cup) without age or material realism | Art direction |
| 8 | Flat-colour, untextured animals and a dog boss that reads as a plush toy | Asset |
| 9 | Animations authored for chibi proportions (KayKit set) | Animation |
| 10 | Painterly key art promises a game the 3D does not deliver | Art direction (expectation gap) |

---

## 4. Lighting bible

| Situation | Key | Fill | Atmosphere | Notes |
| --- | --- | --- | --- | --- |
| Hearthfen morning (hero time) | Low sun 12–20° elevation, 3,800–4,500 K, strong | IBL from a clear-morning HDRI, cool | Light haze, smoke columns, shafts through smoke on High | The establishing look of the game |
| Overcast day (default in Mire, Blackwood) | Soft directional at 25–35°, 6,500 K, weak | IBL from overcast HDRI, strong | Distance fog, desaturated | Wet materials on |
| Dusk | Sun at 2–6°, 2,800–3,200 K | IBL warm/violet gradient | Long shadows, fog picks up sun colour | Lanterns light at 19:00 |
| Night | Moon key 0.05–0.12 of day, 7,500 K | IBL dark blue at 2–4% | Fog darker than sky; fire and lanterns are the light | **Must read as night.** The 22:30 Hearthfen capture still looks like late afternoon (evidence 10; whether the time hook applied is verified in GX-A01) |
| Interiors | Fire, candles, windows (light cards + local shadows on High) | Baked lightmap or probe | Dust motes in window shafts | Characters lit by probes, never black (G-06) |
| Boss arenas | One motivated key (brazier, moon, seal) + a rim | Low fill | Height fog, embers or rain | Each boss has an authored light rig |

Exposure: fixed per region and time, interpolated — no auto-exposure flicker. Tone mapping: ACES (or AgX if GX-B04 shows better skin and foliage) with **real blacks**.

---

## 5. Material library (target)

Each entry is one material in the `mat(role, look)` factory (`GRAPHICS_RENDERING_ARCHITECTURE_AUDIT.md` §4), with a texture set and per-instance looks (tint, wetness, wear). Resolution per tier: Ultra 2k, High 2k/1k, Medium 1k, Low 512 with the Low variant.

| Family | Materials (minimum) | Source route |
| --- | --- | --- |
| Stone | Pale limestone ashlar, rubble wall, flagstone, cobble, slate roof, worn steps, mossy stone, ruin stone (black-green), grave stone | CC0 scans (Poly Haven, ambientCG) + Fab/Megascans (licence check §6 of the asset plan) |
| Timber | Oak beam (fresh/weathered grey), planks, wattle, shingle, charred wood, wet dock timber | CC0 + Substance-style authoring in Blender |
| Plaster/daub | Lime plaster (clean, stained, cracked), daub over wattle | CC0 + decals |
| Roofing | Thatch (fresh, rotten, mossy), red clay tile, slate | Authored trim + CC0 |
| Ground | Grass/soil, mud (dry, wet, rutted), forest floor (leaf litter, pine needles), gravel road, sand, ash/bone dust, snow (future), peat | CC0 scans; splatted by height blend |
| Metal | Iron (forged, rusted), steel (polished, scratched), bronze/copper (patina), gilt (worn), black iron, grave iron | Authored + CC0 |
| Cloth and leather | Wool, linen, hessian, velvet (royal), waxed leather, fur, mail | CC0 + authored |
| Organic | Bark (oak, pine, birch, willow, dead), bone, horn, flesh/rot (sparing) | Scans |
| Water | River, still pond, mire (black, oily), puddle (decal) | Shader + flow maps |
| Special | Toy lacquer (cracked, faded), candle wax, glass, seal stone | Authored |

---

## 6. Weather and effects (scalable)

| Effect | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Rain | Screen-space streaks, wet material flag | + puddle decals, splash particles near camera | + ripples in puddles, wet darkening by exposure | + drips from roofs |
| Fog/mist | Height fog | + animated fog cards in hollows | + sun in-scattering | + volumetric shafts |
| Wind | Grass sway | + tree sway | + gust waves across fields | + cloth on banners |
| Fire | Sprite flames + light | + smoke sheets | + heat shimmer | + embers lit by fire |
| Snow/ash (Wasteland) | Particles | + ground accumulation in mask | + breath vapour | — |
| Blood/impacts | Decal | + particles | + wet sheen | — |

---

## 7. Camera direction

| Mode | Today | Target |
| --- | --- | --- |
| Exploration | 5.6 m back, +3 m high, centred, FOV 60° | 3.6–4.2 m back, +1.7 m (shoulder height), player offset 0.45 m right of centre, FOV 55° landscape; portrait 65° at 5.5 m |
| Combat | Same | Pulls to 4.5 m, lowers, frames the target; soft lock-on framing |
| Interiors | 5.4 m | 2.8–3.2 m with collision; ceiling-aware |
| Bosses | 7.4 m | Per-boss authored distance; low angle for the reveal (V5 §1.5 cinematic language stays) |

The camera change is cheap and is one of the biggest single shifts away from the Roblox read (the chibi player in the centre third of every frame is the first thing a viewer sees). It must be tuned with **human playtests on a phone** for readability (GX-D07).

---

## 8. The visual quality gate (permanent)

Defined in full in `GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` §6. In brief: 27 fixed scenes (3 per region) plus 4 boss scenes and 3 character close-ups, captured at the same camera before and after every graphics change, on a desktop GPU (High) and a reference phone (Medium/Low); **merge requires human approval by the owner** against this document. Headless renders may be attached for layout but are never evidence of quality or performance.

---

## 9. Owner decision D22 — art target

| Option | What it means | Recommendation |
| --- | --- | --- |
| (a) **Grounded-realistic** (this document) | Real proportions, photographic PBR, dark honest light | **Recommended.** It is what the references ask for, the only option that removes the Roblox read, and it is reachable in three.js |
| (b) Stylised-real / painterly (current bible + V5) | Painted textures, slightly heroic proportions, Valheim-like | Cheaper. It will still look "game-like" and the owner has already rejected the result of moving in this direction |
| (c) Photoreal | Scanned everything, MetaHuman-class characters | Not reachable on phones in a browser; the uncanny valley risk with limited animation is high |
