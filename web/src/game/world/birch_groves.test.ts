import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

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

const { GROVES, groveSpots } = await import("./birch_groves.ts");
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
