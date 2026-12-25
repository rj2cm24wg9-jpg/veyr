// The Standard Bearer's standard: one draw, light enough for a phone, standing over his head and clear of his face.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { hangStandard, standardGeometry } from "./standard.ts";

test("the standard is one light mesh that rises over a 1.72 m body and hangs behind it", () => {
  const g = standardGeometry();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  assert.ok((g.index ? g.index.count : g.attributes.position.count) / 3 <= 320, "triangles");
  assert.ok(max.y > 2.5 && max.y < 3.1, `top ${max.y}`);
  assert.ok(min.y > 0.9, `foot ${min.y}`);
  assert.ok(max.z < -0.08, "it never comes through his chest");
  for (const name of ["position", "normal", "uv"]) assert.ok(name in g.attributes, name);
});

test("it is hung from the chest bone where it was drawn, whatever way that bone points, and moves with it", () => {
  const root = new THREE.Group(), chest = new THREE.Bone();
  root.scale.setScalar(1.45);
  chest.name = "chest";
  chest.position.set(0.02, 1.1, -0.03);
  chest.rotation.set(0.3, 1.2, -0.4);
  root.add(chest);
  const mesh = hangStandard(root, new THREE.MeshBasicMaterial())!;
  root.updateMatrixWorld(true);
  const tip = (p: THREE.Vector3) => mesh.localToWorld(p.clone());
  assert.ok(tip(new THREE.Vector3(0, 2, 0)).distanceTo(new THREE.Vector3(0, 2 * 1.45, 0)) < 1e-5, "it stands upright in the body's own space");
  chest.rotation.x += 0.5;
  root.updateMatrixWorld(true);
  assert.ok(tip(new THREE.Vector3(0, 2, 0)).distanceTo(new THREE.Vector3(0, 2 * 1.45, 0)) > 0.1, "it leans as he leans");
  assert.equal(hangStandard(new THREE.Group(), new THREE.MeshBasicMaterial()), null, "no chest, no standard");
});
