import assert from "node:assert/strict";
import { test } from "node:test";
import { Excavation, intersects, type Volume } from "./excavation.ts";

const patch = { minX: 0, minZ: 0, maxX: 16, maxZ: 16 };
const flat = () => new Excavation(() => 0, patch, () => false);

test("a pick ray finds successive layers downward and uncut rock sideways", () => {
  const earth = flat();
  for (let k = 0; k < 4; k++) {
    const hit = earth.target([1, 1.6, 1], [0, -1, 0], 4);
    assert.deepEqual(hit, [0, 0, k]);
    assert.ok(earth.cut(hit!));
  }
  assert.deepEqual(earth.target([1, -0.4, 1], [1, 0, 0], 3), [1, 0, 0]);
  assert.equal(earth.target([1, -0.4, 1], [-1, 0, 0], 3), null);
});

test("adjoining blocks across chunk boundary remove hidden faces; the rim follows exact terrain heights", () => {
  const height = (x: number, z: number) => x * 0.1 - z * 0.2;
  const earth = new Excavation(height, patch, () => false);
  earth.cut([3, 0, 0]);
  earth.cut([4, 0, 0]);
  let faces = 0;
  earth.faces(({ corners }) => {
    assert.equal(corners.every(([x]) => x === 8), false);
    for (const [x, y, z] of corners)
      assert.ok(Math.abs(y - height(x, z)) < 1e-9 || Math.abs(y + 0.5 - height(x, z)) < 1e-9);
    faces++;
  });
  assert.equal(faces, 8);
});

test("collision supports the excavated floor, refuses a tall wall and climbs a one-block step", () => {
  const earth = flat();
  for (let k = 0; k < 4; k++) earth.cut([0, 0, k]);
  assert.equal(earth.floor(1, 0, 1), -2);
  assert.deepEqual(earth.walk(1.5, 1, 1.8, 1, -2, 1.7), { x: 1.5, z: 1 });
  for (let k = 0; k < 3; k++) earth.cut([1, 0, k]);
  assert.deepEqual(earth.walk(1.8, 1, 2.2, 1, -2, 1.7), { x: 2.2, z: 1 });
  assert.equal(earth.floor(2.2, -2, 1), -1.5);
  earth.cut([2, 0, 4]);
  assert.equal(earth.fits(5, -2.5, 1, 1.7), false);
});

test("optional local snapshots round-trip; old, corrupt and protected edits are safe", () => {
  const fixture: Volume = { min: [4.2, -4, 2.2], max: [5.8, 1, 3.8] };
  const earth = new Excavation(() => 0, patch, (b) => intersects(b, fixture));
  assert.match(earth.issue([2, 1, 0])!, /protected/);
  assert.equal(earth.cut([2, 1, 0]), false);
  earth.restore(undefined);
  assert.deepEqual(earth.snapshot(), []);
  earth.restore([[0, 0, 0], [0, 0, 0], [2, 1, 0], [-9, 0, 0], [1, 2, 0.3], null]);
  assert.deepEqual(earth.snapshot(), [[0, 0, 0]]);
  const copy = flat();
  copy.restore(JSON.parse(JSON.stringify(earth.snapshot())));
  assert.deepEqual(copy.snapshot(), earth.snapshot());
  assert.equal(copy.floor(1, 0, 1), -0.5);
});
