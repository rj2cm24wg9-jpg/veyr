import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { mineCenter, ORES, SEAMS, seamDamage, type Ore } from "../data/mining.ts";
import { DARTS, GLANCE, nextDig, proven, prospector, STEP, threads, trail, type Dig } from "./seam-prospect.ts";

const dig = (id: string, ore: Ore, x: number, z = 0, left: number = ORES[ore].hits): Dig => ({ id, ore, x, y: 0, z, left });
const never = () => null;

test("a sounding points to the nearest seam that is ready and that the pick can break", () => {
  const here = dig("here", "copper", 0), stone = dig("stone", "stone", 9), iron = dig("iron", "iron", 3), spent = dig("spent", "copper", 2, 0, 0);
  assert.equal(nextDig([here, stone, iron, spent], here, 2, never), stone);
  assert.equal(nextDig([here, stone, iron, spent], here, 4, never), iron, "a stronger pick is sent to better ore when it is nearer");
  assert.equal(nextDig([here], here, 2, never), null);
  assert.equal(nextDig([here, iron], here, 2, never), null, "never to ore the pick would skate off");
});

test("with every seam spent, it points to the one that will be back first", () => {
  const here = dig("here", "stone", 0, 0, 0), a = dig("a", "stone", 2, 0, 0), b = dig("b", "stone", 20, 0, 0);
  assert.equal(nextDig([here, a, b], here, 2, (id) => (id === "b" ? 90 : 10)), b);
  assert.ok(nextDig([here, a, b], here, 2, never), "and to one of them when that is not known");
});

test("a blow proves no more than the pick can do", () => {
  for (const { tier } of Object.values(ORES)) for (let pick = tier; pick < 9; pick++) {
    const ore = (Object.keys(ORES) as Ore[]).find((o) => ORES[o].tier === tier)!;
    assert.ok(proven(tier, seamDamage(ore, pick)) <= pick);
    assert.ok(proven(tier, 1) >= tier);
  }
});

test("richer ore runs in more threads", () => {
  assert.deepEqual((["stone", "coal", "graveiron", "ruby"] as const).map(threads), [1, 2, 3, 3]);
});

test("in the mine the trail keeps to the gallery floor, and everywhere it heads for the seam", () => {
  const mine = SEAMS.filter((s) => s.zone === "mine");
  for (const a of mine) for (const b of mine) if (a !== b) {
    const path = trail({ x: 17000 + a.x, z: a.z }, { x: 17000 + b.x, z: b.z }, 17000);
    assert.ok(path.length <= DARTS);
    for (const p of path) assert.ok(Math.abs(p.x - 17000 - mineCenter(p.z)) <= 2.2001, `${a.id} to ${b.id}`);
  }
  const near = trail({ x: 0, z: 0 }, { x: 10, z: 0 }, null), far = trail({ x: 0, z: 0 }, { x: 40, z: 0 }, null);
  assert.ok(near.every((p, i) => p.z === 0 && (!i || Math.abs(p.x - near[i - 1].x - STEP) < 1e-9)));
  assert.equal(far.length, DARTS);
  assert.ok(far.at(-1)!.x > 36, "a far rock is reached with the same number of darts");
  assert.deepEqual(trail({ x: 0, z: 0 }, { x: 2, z: 0 }, null), [], "rocks side by side need no trail");
});

test("over water the darts run level between the rocks, not along the bed", () => {
  const { mesh, sound } = prospector(new THREE.Group(), (x) => (x > 3 && x < 9 ? -4 : 0), null), at = new THREE.Matrix4();
  sound(dig("a", "stone", 0), dig("b", "stone", 12), GLANCE);
  for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, at); assert.ok(at.elements[13] > -0.4); }
});

test("the cue is not drawn until a rock is sounded, and stops being drawn when it is over", () => {
  const root = new THREE.Group(), { mesh, sound } = prospector(root, () => 0, null), real = performance.now;
  assert.equal(mesh.visible, false);
  sound(dig("a", "copper", 0), dig("b", "ruby", 12), GLANCE);
  const at = new THREE.Matrix4();
  mesh.getMatrixAt(0, at);
  assert.ok(at.elements[13] >= 0, "over land the darts lie on the ground");
  assert.equal(mesh.visible, true);
  assert.ok(mesh.count * 8 <= 720, `${mesh.count * 8} triangles at the most`);
  const drawn = () => (mesh.onBeforeRender as () => void)();
  drawn();
  assert.equal(mesh.visible, true);
  try { performance.now = () => real.call(performance) + (GLANCE + 2) * 1000; drawn(); } finally { performance.now = real; }
  assert.equal(mesh.visible, false);
});
