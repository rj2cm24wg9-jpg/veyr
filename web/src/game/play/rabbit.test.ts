// The wild rabbit (rabbit.ts): one mesh per part that moves on its own, all in the foe's own material.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { rabbitBody } from "./rabbit.ts";

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const g = rabbitBody(mat);
const meshes: THREE.Mesh[] = [];
g.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));

test("a rabbit is four draws: body, head and the two ears", () => {
  assert.equal(meshes.length, 4);
  for (const m of meshes) assert.equal(m.material, mat, "every part is the foe's own material, so a hit flashes all of it");
});

test("the parts the animation moves are still there, each holding its own mesh", () => {
  const head = g.getObjectByName("head")!;
  const ears = [g.getObjectByName("earL")!, g.getObjectByName("earR")!];
  assert.ok(head && ears[0] && ears[1]);
  for (const e of ears) assert.equal(e.parent, head, "the ears turn with the head");
  for (const o of [head, ...ears]) assert.equal(o.children.filter((c) => (c as THREE.Mesh).isMesh).length, 1);
});

test("the colours are baked into the mesh: fur, belly, nose, eyes", () => {
  const colours = new Set<string>();
  for (const m of meshes) {
    const c = m.geometry.getAttribute("color");
    assert.ok(c, "a baked part carries vertex colours");
    for (let i = 0; i < c.count; i++) colours.add([c.getX(i), c.getY(i), c.getZ(i)].map((x) => x.toFixed(3)).join());
  }
  assert.ok(colours.size >= 4, `fur, pale, pink and dark all present (${colours.size})`);
});

test("the body keeps its size: about 0.5 m long and 0.45 m tall to the ear tips", () => {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(size.z > 0.4 && size.z < 0.6, `length ${size.z.toFixed(3)}`);
  assert.ok(size.y > 0.4 && size.y < 0.55, `height ${size.y.toFixed(3)}`);
});
