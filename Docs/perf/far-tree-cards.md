# Far-tree cards for Low (plan, not yet built)

Status: measured and designed, not implemented. It waits for a free feature-branch slot.

## What the measurements show

Setup: HEADLESS (SwiftShader), Low, 1280x720, seed 1, views from `scripts/bench/views.json`. The build is `claude/rabbit-draws`
@ 199ce10a. A scratch copy, never committed, exposed the scene. A script kept only the ChunkBatch meshes that are visible and
inside the camera frustum. It labels a mesh "far" when it is the second of a same-name, same-material pair of siblings and has
fewer triangles (`ChunkBatch.build` adds the far twin straight after its near mesh). Distances run from the camera to each
chunk mesh's bounding-sphere centre.

| View | leaf near (calls / tris) | leaf far (calls / tris) | flat near | flat far | bark |
| --- | --- | --- | --- | --- | --- |
| forest_edge (2) | 2 / 32,245 | 6 / 46,428 | 3 / 34,904 | 4 / 5,576 | 1 / 17,544 |
| hearthfen (1) | 2 / 33,354 | 4 / 17,180 | 2 / 19,088 | 3 / 330 | 1 / 17,544 |
| harrenvale (3) | 1 / 1,326 | 5 / 24,758 | 4 / 26,616 | 5 / 18,142 | 1 / 5,436 |

These views also have one `flat` bucket with no far twin: 19,592 triangles each in forest_edge and hearthfen.

The frustum count gives forest_edge 8 leaf calls and 78.7k triangles. The bench gives 9 calls and 91.8k for the same view. The
one-chunk gap is a mesh on the frustum edge, not a second source of cost.

On Low, far leaf chunks hold **about 60% of the leaf triangles in forest_edge**, and most of the leaf cost in harrenvale. Each
far tree (the PERF-04 `far` geometry: half the crown cards at 1.4x size, plus the PERF-06 thin trunk) still costs 110–318
triangles. Far chunks lie 44–166 m from the camera. There, fog (FogExp2 0.007 with the height factor) is only 25–60% thick, so
just dropping the trees would show.

## Design

Replace each far tree with **crossed cards that carry a baked picture of that tree**: three vertical quads 60° apart (6
triangles) and no top quad. Bushes share the leaf bucket and already use their near geometry as their far one. They stay as
they are; they are small.

1. **Bake, Low only, once per tree kind at world build.**
   - Render each tree variant's `whole` geometry with `M.foliage` and the bark material into a `WebGLRenderTarget`. That is the
     two seeds of every kind in `overworld.ts` line 155, plus `giant` (line 157) and the seed-12 oak (line 819): up to 10
     variants.
   - Use an orthographic camera, side-on, with flat neutral lighting (hemisphere only), so the scene's own lights shade the
     card at runtime.
   - One 1024x1024 RGBA atlas holds 16 cells of 256x256. Mipmaps on, with `alphaTest` 0.45 to match `M.foliage`.
   - A second pass bakes the side-on normals into a matching atlas. Without it, crossed cards light flat and show their
     edges, so the normal atlas is part of the minimum build.
   - Cost: 2 textures, about 7 MB with mips (colour atlas 5.6 MB; normal atlas baked at 512x512, 1.4 MB) and one new program (the card material). The bake is a few ms at load, off the
     frame path.
2. **Geometry.**
   - `treeGeo` returns a `card` geometry next to `far`: 3 quads sized to the tree's `height`/`radius` and UV'd to its cell in
     the atlas.
   - Every vertex gets the tree's own `hue` tint in its vertex colour, so tree-to-tree colour variation survives.
   - Normals come from the normal atlas in the fragment shader. A cheap fallback: normals bent out from the trunk axis, as
     `crown()` already does.
3. **ChunkBatch.**
   - `add()` takes an optional `farMat`. `build()` makes the far mesh with `farMat ?? b.mat`.
   - Draw calls are unchanged: still one far mesh per chunk, and far chunks keep merging.
   - Far meshes stop casting shadows (`castShadow = false`). Low's shadow camera does not reach 70 m+ in any case.
4. **Sway.**
   - The far cards get no wind, so the material has no `windyBaked` wrapper.
   - At 70 m+ the crown's sway is under a pixel at 1280x720, so nothing visible is lost.
5. **The switch at 70 m.**
   - `LOD_NEAR_LOW` stays at 70. The near/far swap already happens per chunk at that distance, so the pop is no bigger than the
     one from today's far twin.
   - If the screenshots show a pop, add a dither cross-fade over 8 m using the existing `cull()` distance.

## What it should save (estimate, to confirm with the bench)

Far leaf cost becomes the far tree count times 6 triangles. At about 130 triangles per far tree today, forest_edge has roughly
350 far trees, so 46.4k becomes about 2.1k.

| View | today (calls / tris) | estimate after |
| --- | --- | --- |
| forest_edge | 163 / 389,278 | about −44k tris, calls unchanged |
| harrenvale | 138 / 285,060 | about −23k tris |
| hearthfen | 85 / 280,594 | about −16k tris |

This alone does not bring forest_edge under the 250k budget. The next cost on that view is `flat` near clutter (34.9k). The
largest pieces there are mushrooms at 276 triangles and flowers at 160, and they would be a separate, smaller slice.

## Checks before merge

- `scripts/bench.mjs --run cold --tier low --views 1-6`, plus a disposal run, against main.
  - Leaf triangles must fall.
  - Calls, programs and textures may rise only by the card material and its two atlases.
- Screenshots of views 1–3 next to main, at noon and dusk. The far tree line must read the same: silhouette, colour, no white
  fringe on the alpha cut, and no flat-lit band.
- Medium and High must not change (the card path is Low only). Check with bench views 1–3 on Medium.
- Unit tests:
  - card geometry: 6 triangles, UVs inside its atlas cell, bounds within 10% of `whole`
  - `ChunkBatch` far mesh uses `farMat` when one is given

## Rejected along the way

- **`LOD_NEAR_LOW` 70 → 40.** forest_edge 389k → 352k. Nearby mushrooms vanished and the crowns looked coarse in the
  screenshot.
- **Shorter draw distance.** At 180 m the fog is only about 46% thick, so the edge would pop.
- **Drive library trees** (Kenney, Quaternius, gobkit, the Meshy pines). They are whole models with no impostors, and they
  would change the forest's look.
