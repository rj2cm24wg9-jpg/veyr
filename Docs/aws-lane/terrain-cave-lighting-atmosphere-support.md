# Cave Lighting & Atmosphere — Support Spec (W05)

> **PROPOSAL — NOT IMPLEMENTED**
> Devin owns implementation. This document is a support specification only.
> No assets are created by this spec.

---

## 1 · Overview

Destructible terrain caves need a lighting and atmosphere system that conveys
depth, danger, and exploration while staying within the **Low performance-tier
budget**. The system uses discrete darkness tiers, point/area light sources, and
lightweight post-processing to achieve readable visuals without real-time
global illumination.

---

## 2 · Darkness Tiers

| Tier | Name | Ambient Multiplier | Visibility Range | Trigger Condition |
|------|------------|-------------------|-------------------|----------------------------------|
| 0 | Surface | 1.0 | Full | Outdoors / open sky above |
| 1 | Mouth | 0.6 | 48 units | ≤ 8 blocks from cave entrance |
| 2 | Shallow | 0.3 | 32 units | > 8 and ≤ 24 blocks from entrance|
| 3 | Deep | 0.1 | 16 units | > 24 blocks from entrance |
| 4 | Abyss | 0.0 | 0 (light-only) | > 48 blocks from entrance |

- Tier is computed per-chunk column via a flood-fill distance from the nearest
  sky-exposed block.
- Transitions between tiers use a **linear blend over 4 blocks** to avoid hard
  seams.

---

## 3 · Light Sources

| Source Type | Radius | Intensity | Flicker | Notes |
|-------------------|--------|-----------|---------|-------------------------------|
| Player torch | 24 u | 1.0 | Yes | Attached to player; moves |
| Placed torch | 20 u | 0.9 | Yes | Static; survives destruction |
| Glowing ore | 10 u | 0.4 | No | Emissive terrain block |
| Lava seep | 14 u | 0.7 | Subtle | Tints orange; heat distortion |
| Explosion flash | 32 u | 2.0 | N/A | Decays over 0.3 s |

### 3.1 Light Propagation

- Use a **grid-based light map** (1 sample per block) updated incrementally
  when terrain is destroyed or a light source is added/removed.
- Propagation: BFS flood-fill with linear falloff clamped to source radius.
- Maximum **8 active point lights per chunk** rendered at once; excess lights
  are culled by distance to camera.

---

## 4 · Atmosphere Effects

| Effect | Tier Min | Method | Cost |
|----------------------|----------|-------------------------------|-----------|
| Fog (depth-based) | 1 | Fragment shader uniform | Negligible|
| Dust particles | 2 | CPU particle emitter (≤ 30) | Low |
| Ambient drip SFX | 2 | Randomised audio cue | Negligible|
| Vignette overlay | 3 | Full-screen quad blend | Low |
| Color grade (cool) | 1 | LUT shift in post-process | Negligible|

- All effects are **disabled at Tier 0** to keep surface rendering untouched.
- Particle counts are hard-capped; no GPU particles required.

---

## 5 · Performance Budget (Low Tier)

| Metric | Budget | Notes |
|-------------------------------|--------------|-------------------------------|
| Light-map update | ≤ 1 ms/frame | Amortised across 2 frames |
| Max point lights drawn | 8 per chunk | Forward additive pass |
| Atmosphere shader cost | ≤ 0.5 ms | Single full-screen pass |
| Particle draw calls | ≤ 2 | Batched instanced quads |
| Total cave overhead | ≤ 2 ms/frame | At 720p Low preset |

- Light-map recalculation on terrain destruction is **deferred 1 frame** to
  avoid spikes.
- If budget is exceeded, atmosphere effects degrade in order: particles →
  vignette → fog density halved.

---

## 6 · Readability Guidelines

- Player silhouette must remain distinguishable at **Tier 3** when torch is
  equipped (contrast ratio ≥ 3:1 against background).
- Interactable objects (pickups, switches) emit a subtle **rim highlight**
  (0.15 intensity additive) in Tier ≥ 2.
- Enemy eyes/weak-points use emissive materials visible up to 20 units in
  Tier 4.
- HUD elements are **never** dimmed by cave atmosphere.

---

## 7 · Integration Points

| System | Interface | Direction |
|-----------------------|-----------------------------------|-----------|
| Terrain destruction | `on_block_destroyed(pos)` | Inbound |
| Chunk manager | `get_sky_exposure(chunk_col)` | Query |
| Player inventory | `has_equipped("torch")` | Query |
| Audio manager | `play_ambient(zone, tier)` | Outbound |
| Post-process stack | `set_cave_params(tier, fog, lut)` | Outbound |

---

## 8 · Test Plan

| # | Test | Type | Pass Criteria |
|---|----------------------------------------------|---------|----------------------------------------|
| 1 | Tier computed correctly for straight tunnel | Unit | Tier matches expected at each depth |
| 2 | Tier transitions blend over 4 blocks | Unit | No value jumps > 1 tier per block |
| 3 | Light-map updates on block destruction | Integ | Affected cells recalculated within 2 fr |
| 4 | Max 8 lights per chunk enforced | Unit | 9th light culled; no render error |
| 5 | Torch attachment follows player position | Integ | Light pos == player pos each frame |
| 6 | Atmosphere disabled at Tier 0 | Unit | All effect uniforms at identity/off |
| 7 | Performance: cave overhead ≤ 2 ms | Perf | Profiler avg over 300 frames at Low |
| 8 | Readability: player visible at Tier 3 | Visual | Screenshot contrast ratio ≥ 3:1 |
| 9 | Degradation order respected under load | Perf | Particles drop first, fog last |
|10 | HUD unaffected by cave post-process | Integ | HUD alpha/color unchanged in Tier 4 |

---

## 9 · Open Questions

- [ ] Should Tier 4 require a torch to proceed, or allow slow navigation?
- [ ] Confirm lava seep heat distortion is acceptable on Low tier GPU.
- [ ] Decide if glowing ore is designer-placed only or procedural.

---

*End of spec.*
