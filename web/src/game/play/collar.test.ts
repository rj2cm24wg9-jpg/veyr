// The kennel hound's collar: one light mesh round the neck its body was measured to have, its spikes pointing away from the throat.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { collarGeometry, hangCollar, NECK } from "./collar.ts";

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

test("it closes round the neck without biting into it, and is light enough for a phone", () => {
  const g = collarGeometry(), p = g.attributes.position as THREE.BufferAttribute, axis = new THREE.Vector3(...NECK.axis).normalize(), mid = new THREE.Vector3(...NECK.at), side = new THREE.Vector3(1, 0, 0), fore = new THREE.Vector3().crossVectors(side, axis), v = new THREE.Vector3();
  assert.ok(triangles(g) <= 260, `${triangles(g)} triangles`);
  for (const name of ["position", "normal", "color"]) assert.ok(name in g.attributes, name);
  let spikes = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(mid);
    const r = Math.hypot(v.dot(side) / NECK.wide, v.dot(fore) / NECK.deep);
    assert.ok(r > 1, `a point lies inside the neck (${r.toFixed(3)})`);
    if (r > 1.35) spikes++;
  }
  assert.ok(spikes >= 8, `${spikes} spike tips`);
});

test("it is hung from the neck bone where it was drawn, and turns with it; a body without one goes bare", () => {
  const root = new THREE.Group(), neck = new THREE.Bone();
  neck.name = "Neck1";
  neck.position.set(0, 0.67, 0.2);
  neck.rotation.set(0.4, 0.2, 0.1);
  root.scale.setScalar(1.3);
  root.add(neck);
  const mesh = hangCollar(root, new THREE.MeshBasicMaterial())!, at = () => { root.updateMatrixWorld(true); return mesh.localToWorld(new THREE.Vector3(...NECK.at)); }, drawn = new THREE.Vector3(...NECK.at).multiplyScalar(1.3);
  assert.ok(at().distanceTo(drawn) < 1e-5);
  neck.rotation.x += 0.6;
  assert.ok(at().distanceTo(drawn) > 0.03);
  assert.equal(hangCollar(new THREE.Group(), new THREE.MeshBasicMaterial()), null);
});
