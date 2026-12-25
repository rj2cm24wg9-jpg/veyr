import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { GROVES, buildBirchGroves, groveSpots } = await import("./birch_groves.ts");
const { Colliders } = await import("./collide.ts");
const { CLEARINGS, VILLAGE } = await import("./layout.ts");

test("groveSpots is deterministic and respects its radius, spacing, and clearings", () => {
  for (const [index, g] of GROVES.entries()) {
    const spots = groveSpots(g, index, () => true);
    assert.deepEqual(spots, groveSpots(g, index, () => true));
    assert.ok(spots.length <= g.n);

    for (const [i, spot] of spots.entries()) {
      assert.ok(Math.hypot(spot.x - g.x, spot.z - g.z) <= g.r + 1e-9);
      assert.ok(Math.hypot(spot.x - VILLAGE.x, spot.z - VILLAGE.z) >= VILLAGE.r + 6 - 1e-9);
      for (const clearing of CLEARINGS) {
        assert.ok(Math.hypot(spot.x - clearing.x, spot.z - clearing.z) >= clearing.r + 2 - 1e-9);
      }
      for (const other of spots.slice(i + 1)) {
        assert.ok(Math.hypot(spot.x - other.x, spot.z - other.z) >= 2.6 - 1e-9);
      }
    }
  }
});

test("groveSpots respects the clear callback", () => {
  for (const [index, g] of GROVES.entries()) {
    const spots = groveSpots(g, index, (x) => x > g.x);
    assert.ok(spots.length <= g.n);
    assert.ok(spots.every((spot) => spot.x > g.x));
  }
});

test("Low draws no birches and has no walls where they would be, and still tells where they stand", () => {
  const root = new THREE.Group(), wood = new THREE.Group(), col = new Colliders();
  wood.userData.gathered = { add() {} }; // the wood's own ferns, which the road's join on Low
  root.add(wood);
  const trees = buildBirchGroves(root, () => 0, col, () => true, "low");
  assert.deepEqual(trees, GROVES.flatMap((g, index) => groveSpots(g, index, () => true)));
  assert.ok(trees.length >= 36 && trees.every((t) => !col.hit(t.x, t.z, 0.5)));
  assert.equal(root.children.length, 1);
});
