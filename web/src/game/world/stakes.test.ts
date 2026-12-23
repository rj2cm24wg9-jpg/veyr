import assert from "node:assert/strict";
import { test } from "node:test";
import { InstancedMesh, Matrix4, Vector3 } from "three";
import { POCKETS } from "./excavationOre.ts";
import { reading, type Stake } from "./prospect.ts";
import { createStakeView } from "./stakes.ts";

const COAL = POCKETS.findIndex((p) => p.ore === "coal");
/** which way the settled pennant of a lone stake flies, in the world */
function flies(s: Stake, found = false) {
  const view = createStakeView(() => 0);
  view.show([s], () => found, s);
  for (let i = 0; i < 60; i++) view.update(0.05);
  const flags = view.root.children[1] as InstancedMesh, m = new Matrix4();
  flags.getMatrixAt(0, m);
  flags.geometry.computeBoundingBox();
  assert.ok(flags.geometry.boundingBox!.max.x > 0.8, "modelled along +x");
  const tip = new Vector3(1, 0, 0).transformDirection(m);
  view.dispose();
  return tip;
}

test("the pennant points where the label says, with north at +z as on the map", () => {
  const toward: [Stake, string, [number, number, number]][] = [
    [{ x: -69, z: 14, pocket: COAL }, "north", [0, 0, 1]],
    [{ x: -69, z: 27, pocket: COAL }, "south", [0, 0, -1]],
    [{ x: -75, z: 21, pocket: COAL }, "east", [1, 0, 0]],
    [{ x: -63, z: 21, pocket: COAL }, "west", [-1, 0, 0]],
    [{ x: -69, z: 21, pocket: COAL }, "below", [0, -1, 0]],
  ];
  for (const [s, bearing, dir] of toward) {
    assert.equal(reading(s)!.bearing, bearing);
    assert.ok(flies(s).dot(new Vector3(...dir)) > 0.99, bearing);
  }
  assert.ok(flies(toward[0][0], true).y > 0.99, "flown upright once found");
});

test("silent ground leaves the stake bare, and an empty cut draws nothing", () => {
  const view = createStakeView(() => 0);
  assert.equal(view.root.visible, false);
  view.show([{ x: -69, z: 14, pocket: -1 }], () => false);
  const [poles, flags] = view.root.children as InstancedMesh[];
  assert.deepEqual([view.root.visible, poles.count, flags.visible], [true, 1, false]);
  view.show([], () => false);
  assert.equal(view.root.visible, false);
});
