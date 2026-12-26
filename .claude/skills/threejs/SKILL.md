---
name: threejs
description: Use when the three.js web game of Veyrmarch (web/, the reference for the Godot port) has to be read or understood - where its models, materials, lights, instancing and post-processing are made, and how - or when one of its visual bugs must be told apart from its intended look. New work goes into Godot, see the skill godot.
---

# three.js in Veyrmarch: the reference

The game is made in Godot now (`native-godot/`, skill `godot`). This is how to find things in the web game and read them right.
Change `web/` only when Charlie asks for it.

Stack (verify in `web/package.json`): Vite 6, React 19 for menus and HUD only, three 0.186, TypeScript.
React never renders the world: `web/src/game/Game.ts` owns the renderer, scene and frame loop; React
(`web/src/ui`) talks to it through `window.__veyr` and events. Do not put three objects in React state.

## Where things live (`web/src/game/engine/`)

| Need | File |
| --- | --- |
| Load a GLB (Meshopt + KTX2) | `models.ts`, `ktx2.ts`, `ktx2-manifest.ts` |
| Shared materials and textures | `materials.ts`, `textures.ts` |
| Crowds and instancing | `crowd.ts`, `partmerge.ts` |
| Free GPU memory | `dispose.ts`, `refcount.ts` |
| Quality tiers (low / medium / high) | `lowTier.ts`, `post.ts` (owned by the lighting lane: ask before editing) |
| Sky, fog, weather, image-based light | `sky.ts`, `atmosphere.ts`, `ibl.ts` |
| Held weapons and armour | `weapons01.ts`, `npcdress.ts` |
| Skeletons and clips | `rig.ts`, `retarget.ts`, `anim/` |

## Rules that the tests and budgets enforce

1. **Budget on Low: 120 draw calls, 250k triangles.** Hearthfen is already over. Anything new must state
   its worst-case delta, measured with the `performance-profiling` skill, not guessed.
2. **One material per look, shared.** Never `new MeshStandardMaterial` per instance or per frame; clone
   only when a uniform truly differs, and then cache the clone.
3. **More than about eight copies of a mesh means `InstancedMesh`** (or the crowd path). Set
   `instanceMatrix.needsUpdate = true` only when a matrix changed.
4. **Everything created is disposed.** Use the helpers in `dispose.ts` and `refcount.ts`; a zone change must return
   `renderer.info.memory.geometries` and `.textures` to where they were (the bench's disposal run checks it).
5. **No allocation in the frame loop.** Reuse module-level `Vector3`/`Matrix4`/`Quaternion` scratch objects.
6. **Colour:** colour textures are sRGB, data textures (normal, roughness, occlusion) are linear. A washed
   out or too-dark model is nearly always a wrong `colorSpace`.
7. **Low tier has no composer.** An effect that only exists as a post pass does not exist on phones; give
   Low a cheap material-level stand-in or leave it out, and say which.

## Recipes

Add a static prop that appears many times:

```ts
const geo = gltf.scene.getObjectByProperty("isMesh", true).geometry;      // loaded once through models.ts
const mesh = new THREE.InstancedMesh(geo, sharedMaterial, spots.length);
const m = new THREE.Matrix4();
spots.forEach((s, i) => mesh.setMatrixAt(i, m.makeTranslation(s.x, s.y, s.z)));
mesh.instanceMatrix.needsUpdate = true;
mesh.computeBoundingSphere();            // or culling uses the first instance only
zoneGroup.add(mesh);                     // add it where the zone's other props go, so unloading the zone frees it
```

Read what the renderer is doing, in a running game (browser console, or `page.evaluate` in a script):

```js
__veyr.state()  // mode, zone, x / y / z, frameN
__veyr.perf()   // { calls, tris, geos, tex, progs, fps }: geos, tex and progs are totals and can be trusted;
                // calls and tris describe only the LAST render pass (often 1), so take frame counts from the bench
```

Find why something is black or missing:
1. Look for a page error first (`browser_console_messages`): most black frames are an exception in the frame loop.
2. Model missing: check the network tab for a 404 on `/models/...`, then `npm run check:assets`.
3. Model black: no light reaches it or its normals are bad; run `npm run check:normals`.
4. Only on one tier: reload with `localStorage.setItem("veyrmarch.quality", "low" | "medium" | "high")`.

## Checking API facts

three changes between releases and this repo is on 0.186. Before using an API from memory, read
`web/node_modules/three/src/...` or ask the `context7` MCP server for three.js docs at that version.
The `Three.js 3D Viewer` connector is r181 and is for quick throwaway previews only, not for game code.

## Before you say it works

`cd web && npx tsc --noEmit -p . && npm test`, then look at it in the game with the
`playwright-gameplay-test` skill and attach the screenshot. A unit test passing is not a visual check.
