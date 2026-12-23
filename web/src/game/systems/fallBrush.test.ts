import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FallBrush, outside } from "./fallBrush.ts";
import { tag } from "../engine/tag.ts";
import { Gathered } from "../engine/kit.ts";

const plants = (at: [number, number][], cat: "foliage" | "prop" = "foliage", tall = 0.66) => {
  const geo = new THREE.BoxGeometry(1, tall, 1).translate(0, tall / 2, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), at.length);
  at.forEach(([x, z], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
  return tag(mesh, cat);
};
const height = (m: THREE.InstancedMesh, i: number) => {
  const a = new THREE.Matrix4();
  m.getMatrixAt(i, a);
  return a.elements[5];
};
const view = { x: 5, z: 0 }, body = { x: 0, z: 0 };

test("the distance outside the triangle is 0 within it", () => {
  assert.equal(outside({ x: 1, z: 0 }, view, { x: 0, z: 2 }, { x: 0, z: -2 }), 0);
  assert.equal(outside({ x: -3, z: 0 }, view, { x: 0, z: 2 }, { x: 0, z: -2 }), 3);
});

test("plants before and under the body are pressed; those behind it and beside the view stand", () => {
  const root = new THREE.Group();
  const m = plants([[3, 0], [0, 1.5], [-3, 0], [4, 3]]);
  root.add(m);
  const b = new FallBrush();
  b.find(root, view, body, 0);
  b.press(1);
  assert.deepEqual([0, 1, 2, 3].map((i) => height(m, i) < 0.2), [true, true, false, false]);
});

test("trees and things that are not plants stand", () => {
  const root = new THREE.Group();
  const tree = plants([[3, 0]], "foliage", 9), box = plants([[3, 0]], "prop");
  root.add(tree, box);
  const b = new FallBrush();
  b.find(root, view, body, 0);
  assert.equal(b.count, 0);
});

test("released, or found anew, every plant is exactly what it was", () => {
  const root = new THREE.Group();
  const m = plants([[3, 0], [2, 0.4]]);
  root.add(m);
  const was = Array.from(m.instanceMatrix.array);
  const b = new FallBrush();
  b.find(root, view, body, 0);
  b.press(0.7);
  assert.notDeepEqual(Array.from(m.instanceMatrix.array), was);
  b.find(root, view, body, 1);
  assert.deepEqual(Array.from(m.instanceMatrix.array), was);
  b.press(1);
  b.release();
  assert.deepEqual(Array.from(m.instanceMatrix.array), was);
});

test("plants that are laid out anew as the view moves are pressed again, and all stand once it is over", () => {
  const spots = [[3, 0], [2, 0.4], [-3, 0], [30, 0], [0, 1]];
  const geo = new THREE.BoxGeometry(1, 0.66, 1).translate(0, 0.33, 0);
  const sown = () => new Gathered({ geo, mat: new THREE.MeshBasicMaterial() }, spots.map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0, z)));
  const g = sown(), plain = sown();
  tag(g.mesh, "foliage");
  const root = new THREE.Group();
  root.add(g.mesh);
  const heights = (m: THREE.InstancedMesh) => Object.fromEntries(Array.from({ length: m.count }, (_, i) => [m.instanceMatrix.array[i * 16 + 12], height(m, i)]));
  g.cull(0, 0, 80);
  const b = new FallBrush();
  b.find(root, view, body, 0);
  // the far one falls out of the draw, and every plant after it changes place
  for (const [x, dist] of [[0, 80], [2, 80], [4, 24], [-6, 24], [-6, 80]]) {
    g.cull(x, 0, dist);
    plain.cull(x, 0, dist);
    b.press(1);
    const now = heights(g.mesh), was = heights(plain.mesh);
    for (const at of Object.keys(was)) assert.ok(Math.abs(now[at] - was[at] * (["3", "2", "0"].includes(at) ? 0.1 : 1)) < 1e-6, `plant at ${at}, view at ${x}`);
  }
  b.release();
  assert.deepEqual(heights(g.mesh), heights(plain.mesh));
});
