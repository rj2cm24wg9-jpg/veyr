import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FibreStands, bundleAt, flaxGeo, regrown, type FibreNode } from "./fibre.ts";

const node = (id: string, x: number): FibreNode => ({ id, x, y: 2, z: 0, max: 3, mesh: new THREE.Group() });
const heights = (f: FibreStands) => {
  const m = new THREE.Matrix4(), out: number[] = [];
  for (let i = 0; i < f.mesh.count; i++) { f.mesh.getMatrixAt(i, m); out.push(new THREE.Vector3().setFromMatrixColumn(m, 1).length()); }
  return out;
};
function field(...nodes: FibreNode[]) {
  const left = new Map(nodes.map((n) => [n.id, 3]));
  let regrow = 75;
  const f = new FibreStands(flaxGeo()), count = (n: FibreNode) => left.get(n.id)!;
  f.enter(nodes, count);
  const run = (s: number, x = 0) => { for (let t = 0; t < s; t += 1 / 30) f.update(1 / 30, count, () => regrow, 75, { x, y: 2, z: 0 }, (away) => (away < 50 ? 1 : 0)); };
  return { f, left, run, wait: (s: number) => void (regrow = s) };
}

test("flax: one bundle goes for each cut the realm counts, and the stand never gives or takes one itself", () => {
  const n = node("a", 1), { f, left, run } = field(n);
  run(0.1);
  assert.equal(f.mesh.count, 3);
  assert.ok(heights(f).every((h) => h > 1) && !f.falling.length);
  for (const now of [2, 1, 0]) {
    left.set("a", now);
    run(0.01);
    assert.equal(heights(f).filter((h) => h > 1).length, now);
    assert.equal(f.falling.length, 1);
    const at = bundleAt(n, now), fell = f.falling[0];
    assert.ok(Math.hypot(fell.x - at.x, fell.z - at.z) < 0.05, "the bundle that fell is the one that is gone");
    assert.ok(fell.mine, "and it comes to the hero standing over it");
    run(1.2);
    assert.equal(f.falling.length, 0);
    assert.equal(f.mesh.count, 3);
  }
});

test("flax: a spent stand grows back as its wait runs down, and stands ripe only once the realm says so", () => {
  const { f, left, run, wait } = field(node("a", 1));
  run(0.1);
  left.set("a", 0);
  run(1.2);
  let was = 0;
  for (const s of [75, 40, 10, 0]) {
    wait(s);
    run(0.1);
    const h = Math.max(...heights(f));
    assert.ok(h > was && h < 1);
    was = h;
  }
  left.set("a", 3);
  run(2);
  assert.ok(heights(f).every((h) => h > 1));
  assert.ok(regrown(75, 75) < 0.2 && regrown(0, 75) < 0.6);
});

test("flax: arriving at a stand someone already cut shows it cut, with nothing falling", () => {
  const n = node("a", 1), f = new FibreStands(flaxGeo());
  f.enter([n], () => 1);
  f.update(1 / 30, () => 1, () => 0, 75, { x: 0, y: 2, z: 0 }, () => 1);
  assert.equal(f.falling.length, 0);
  assert.equal(heights(f).filter((h) => h > 1).length, 1);
});

test("flax: every stand in sight is one draw, and none is made when there are none", () => {
  const { f, run } = field(node("a", 0), node("b", 20), node("c", 400));
  run(0.1);
  assert.equal(f.mesh.count, 6);
  for (const x of [0, 20]) assert.ok(f.mesh.boundingSphere!.containsPoint(new THREE.Vector3(x, 3, 0)));
  run(0.1, 200);
  assert.equal(f.mesh.visible, false);
  assert.ok(flaxGeo().index!.count / 3 <= 100);
});

test("flax: it shudders when taken hold of, and not when the game sizes the node back up", () => {
  const n = node("a", 1), { f, run } = field(n), m = new THREE.Matrix4();
  const upright = () => { f.mesh.getMatrixAt(0, m); return Math.abs(new THREE.Vector3().setFromMatrixColumn(m, 1).normalize().y - 1) < 1e-6; };
  run(0.1);
  assert.ok(upright());
  n.mesh.scale.setScalar(0.92);
  run(0.1);
  assert.ok(!upright());
  run(1);
  n.mesh.scale.setScalar(1);
  run(0.1);
  assert.ok(upright());
});
