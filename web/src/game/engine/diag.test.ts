import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { diagFlag, diagPin, sceneGeometryBytes } from "./diag.ts";

test("the overlay flag is on, off, or left alone", () => {
  assert.equal(diagFlag("?diag=1"), true);
  assert.equal(diagFlag("?w02=1&diag=0"), false);
  assert.equal(diagFlag(""), null);
  assert.equal(diagFlag("?diag=yes"), null);
  assert.equal(diagFlag("?diag=pin"), true);
  assert.equal(diagPin("?diag=pin"), true);
  assert.equal(diagPin("?diag=1"), false);
});

test("a shared geometry is counted once, and instances add their own matrices", () => {
  const g = new THREE.BoxGeometry();
  const own = Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0) + g.index!.array.byteLength;
  const scene = new THREE.Scene().add(new THREE.Mesh(g), new THREE.Mesh(g));
  assert.equal(sceneGeometryBytes(scene), own);
  scene.add(new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 10));
  assert.equal(sceneGeometryBytes(scene), own + 10 * 16 * 4);
});
