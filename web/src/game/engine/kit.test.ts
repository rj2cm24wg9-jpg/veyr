import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Scatter } from "./kit.ts";

// one chunk (size 64) centred at (32, 32) holding 10 instances
function build() {
  const sc = new Scatter([{ geo: new THREE.BoxGeometry(1, 1, 1), mat: new THREE.MeshBasicMaterial() }], 64);
  for (let i = 0; i < 10; i++) sc.add(10 + i, 0, 10, 0);
  const root = new THREE.Group();
  sc.build(root);
  return { sc, mesh: root.children[0] as THREE.InstancedMesh };
}

test("Scatter.cull: distance bands thin instance count and restore when near", () => {
  const { sc, mesh } = build();
  const dist = 100;
  // chunk centre is (32,32); player x offsets move along x only
  const at = (d: number) => sc.cull(32 + d, 32, dist);

  at(10);
  assert.equal(mesh.count, 10);
  assert.equal(mesh.visible, true);

  at(60);
  assert.equal(mesh.count, 5);
  assert.equal(mesh.visible, true);

  at(90);
  assert.equal(mesh.count, 3);
  assert.equal(mesh.visible, true);

  at(dist + 64 * 0.75 + 1);
  assert.equal(mesh.visible, false);

  at(10);
  assert.equal(mesh.count, 10);
  assert.equal(mesh.visible, true);
});

test("Scatter.cull: distance 0 hides everything (Low grass ring)", () => {
  const { sc, mesh } = build();
  sc.cull(32, 32, 100);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 10);
  // Low passes a grass distance of 0: nothing draws, instead of a quarter of every tuft within 36 m
  sc.cull(32, 32, 0);
  assert.equal(mesh.visible, false);
  sc.cull(32, 32, 100);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 10);
});
