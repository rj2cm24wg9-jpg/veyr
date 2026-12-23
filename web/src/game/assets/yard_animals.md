# yard_hen.bin, yard_cat.bin

Hearthfen's hens (three coats) and ginger yard cat, drawn by `engine/yardAnimals.ts`.

- **Source:** baked from `threejs-procedural-animals` (https://github.com/majidmanzarpour/threejs-procedural-animals,
  pinned at c95ae49), the copy already in `src/game/vendor/procedural-animals`.
- **Licence:** MIT; the notice is kept beside that copy. No generated or purchased art, £0.
- **Changes:** skin re-wrapped and decimated in headless Blender, clips resampled into vertex-animation tables, tabby
  stripes and white markings painted on the vertices, the cat's washing and tail posed to read across the yard.
- **Size:** hen 760 triangles, 318 KB; cat 1,300 triangles, 607 KB.
- **Rebuild:** `node scripts/yard-animals/bake.mjs` from `web/` (about 20 seconds, needs Blender 5.3).
