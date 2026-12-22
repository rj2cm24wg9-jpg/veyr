import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { batchStarterProp } from "./staticProps.ts";

function prop() {
  const parent = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const parts = [new THREE.Mesh(new THREE.BoxGeometry(), material), new THREE.Mesh(new THREE.BoxGeometry(), material)];
  parts[1]!.position.set(4, 2, -1);
  parts[1]!.rotation.y = 0.6;
  parent.add(...parts);
  return { parent, material, parts };
}

test("W02 prop batching preserves the Medium and High meshes and production Low", () => {
  for (const [quality, starter] of [["medium", true], ["high", true], ["low", false]] as const) {
    const { parent, parts } = prop();
    batchStarterProp(parent, parts, quality, starter);
    assert.deepEqual(parent.children, parts);
  }
});

test("W02 Low combines geometry and keeps the material, baked transforms and parent visibility", () => {
  const { parent, parts, material } = prop();
  parent.visible = false;
  const expected = new THREE.Box3().setFromObject(parent, true);
  batchStarterProp(parent, parts, "low", true);
  assert.equal(parent.visible, false);
  assert.equal(parent.children.length, 1);
  const mesh = parent.children[0] as THREE.Mesh;
  assert.equal(mesh.material, material);
  assert.equal(mesh.geometry.index!.count, 72);
  const actual = new THREE.Box3().setFromObject(parent, true);
  assert.ok(actual.min.distanceTo(expected.min) < 1e-6);
  assert.ok(actual.max.distanceTo(expected.max) < 1e-6);
});
