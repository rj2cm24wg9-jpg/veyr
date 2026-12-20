import assert from "node:assert/strict";
import { test } from "node:test";
import { Excavation, type Block } from "./excavation.ts";
import { STARTER_PATCH, starterProtection } from "./excavationProtection.ts";

const height = (x: number, z: number) => x / 20 + z / 40;

test("surveyed overworld footprints protect their foundation, not unrelated ground", () => {
  for (const [i, j] of [[-17, 31], [41, 0], [20, 57], [0, 80], [110, 1]]) {
    const patch = { minX: i * 2, minZ: j * 2, maxX: i * 2 + 2, maxZ: j * 2 + 2 };
    const field = new Excavation(height, patch, starterProtection(height, patch));
    assert.match(field.issue([i, j, 0])!, /protected/);
    assert.match(field.issue([i, j, 7])!, /protected/);
    const bottom = field.volume([i, j, 7]);
    assert.equal(field.protectedVolume({ min: [bottom.min[0], bottom.min[1] - 2, bottom.min[2]],
      max: [bottom.max[0], bottom.min[1] - 1, bottom.max[2]] }), false);
  }
  const field = new Excavation(height, STARTER_PATCH, starterProtection(height));
  assert.equal(field.issue([-35, 10, 0]), null);
  assert.equal(field.issue([-32, 10, 7]), null, "adjacent block does not overlap the return route");
});

test("a legacy snapshot keeps compatible cuts but cannot undercut the return lane or climb-out landing", () => {
  const legacy = new Excavation(height, STARTER_PATCH, () => false);
  const allowed: Block[] = [[-35, 10, 0], [-35, 10, 1], [-35, 10, 2], [-34, 10, 0], [-34, 10, 1], [-33, 10, 0]];
  const protectedBlocks: Block[] = [[-31, 10, 7], [-37, 10, 0]];
  for (const block of [...allowed, ...protectedBlocks]) assert.equal(legacy.cut(block), true);
  const field = new Excavation(height, STARTER_PATCH, starterProtection(height));
  field.restore(undefined);
  assert.deepEqual(field.snapshot(), []);
  field.restore(JSON.parse(JSON.stringify(legacy.snapshot())));
  assert.deepEqual(field.snapshot(), allowed);
  for (const block of protectedBlocks) assert.equal(field.cut(block), false);
  assert.equal(field.belowSurface(-69, field.floor(-69, Infinity, 21), 21), true);
  assert.equal(field.belowSurface(-73, field.floor(-73, Infinity, 21), 21), false);
});
