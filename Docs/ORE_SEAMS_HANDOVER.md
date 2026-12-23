# Ore seams: handover

Branch `claude/ore-seam-strikes`, off main. No PR: the coordinator assigns the slot. Live check is still owed after merge.

- **Owns:** `web/src/game/world/{mining,seam-*}.ts`, `web/scripts/seam-strikes.mjs`, `tools/asset-pipeline/ore_seam.py`. Nothing else; strike sparks and dust belong to `claude/festive-cannon-hlbe59` (`play/miningfx.ts`, `Game.ts`).
- **How it works:** `Game.ts` calls `showDamage(left)` on every seam each frame. `seam-state.ts` turns a change into a look (lumps, stage, when); `seam-rock.ts` draws it all in the shader, one instanced mesh a shape and zone. `seam-memory.ts` keeps when each seam broke, per character on the device, so sprouts resume after a reload. It is a picture only: the realm alone decides hits, yield and respawn.
- **Stages:** spent = ash heap; sprouting = eight steps, each a sprout, a rise of the heap (`heapAt`, under a metre because rubble has no collider) and colour climbing it; ready = full rock with a gleam over its ore. The shader and `seam-state.ts` share their constants.
- **Wound:** `seam-wound.ts` picks the rock corner nearest a blow (it comes from the camera's side) and the order the lumps fall in. It lasts until the seam returns, and `seam-memory.ts` keeps it across a reload.
- **Fallen ore:** lumps knocked off lie on the ground (`slopeAt` in `mining.ts` gives them its slope) until the break gathers them. They are a picture of hits taken and cannot be picked up. What a seam pays is always ore already lying there (tested for every ore).
- **Break and return:** the rock moves in 14 chunks of neighbouring facets (`chunks`), each about the middle its vertices carry in `aLump`; no extra triangles.
- **Temper:** `temper(hits)` in `seam-state.ts` sets how a rock answers a blow, from the blows its ore already takes, so a new ore needs no table. `seam-strikes.mjs --ores` shows coal, iron, grave iron and ruby.
- **Overlap:** `claude/inspiring-keller-nngoef` (PROG-02, held) and four `devin-b*` branches also edit `mining.ts`, from the old rock. Whichever lands second must be merged by hand.
- **Meshes:** edit `ore_seam.py`, never `seam-meshes.ts`. `blender --background --python tools/asset-pipeline/ore_seam.py -- web/src/game/world/seam-meshes.ts`. Limit 180 triangles a rock (tested).
- **Play it:** Vite dev server on 5173, then `node scripts/seam-strikes.mjs --out shots [--phone] [--dpr 2]` from `web/`. `--film` takes a frame every 50 ms of a blow, the break and the return (about 6 minutes headless). It holds the drawing clock to photograph short moments and moves the respawn row on instead of waiting 150 s.
- **Known:** `scripts/mining.mjs` stops at an old prompt wording on main too. A seam broken on another device sprouts from the start. Untested: real phone, live realm. At `05f41acc` it merged cleanly with `claude/festive-cannon-hlbe59` (`4845ad43`) and the playthrough passed.
