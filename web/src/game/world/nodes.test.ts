import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as THREE from "three";
registerHooks({
  resolve(specifier, context, next) {
    return next(/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
const { zoneNodes } = await import("./nodes.ts");
const { setLowTierModels } = await import("../engine/lowTier.ts");
const { ZONES } = await import("../data/zones.ts");
const { NODE_DEFS } = await import("../data/world.ts");
const { Colliders } = await import("./collide.ts");

const mats = { grass: new THREE.MeshStandardMaterial(), foliage: new THREE.MeshStandardMaterial() };

for (const low of [true, false])
  test(`everything there is to gather goes up in every land ${low ? "on Low" : "above Low"}`, () => {
    setLowTierModels(() => low);
    for (const zone of Object.keys(ZONES) as (keyof typeof ZONES)[]) {
      const root = new THREE.Group(), placed = NODE_DEFS.filter((d) => d.zone === zone && d.x !== undefined && d.z !== undefined);
      // one piece that cannot join the others would take the whole land down with it
      const nodes = zoneNodes(mats as never, root, new Colliders(), zone, () => 0);
      const ids = new Set(nodes.map((n) => n.id));
      assert.deepEqual(placed.filter((d) => !ids.has(d.id)).map((d) => d.id), [], zone);
    }
  });
