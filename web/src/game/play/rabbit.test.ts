import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { buildRabbit } from "./rabbit.ts";

/** highest point of the skinned rabbit as it is posed now */
const top = (r: ReturnType<typeof buildRabbit>) => {
  r.group.updateMatrixWorld(true);
  const p = new THREE.Vector3(), n = r.mesh.geometry.getAttribute("position").count;
  let y = -Infinity;
  for (let i = 0; i < n; i++) y = Math.max(y, r.mesh.getVertexPosition(i, p).applyMatrix4(r.mesh.matrixWorld).y);
  return y;
};

test("a rabbit is one draw, and every rabbit wears the same material", () => {
  const a = buildRabbit(0.9), b = buildRabbit(1.1);
  let meshes = 0;
  a.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
  assert.equal(meshes, 1);
  assert.equal(a.mesh.material, b.mesh.material);
  const red = (r: typeof a) => r.mesh.geometry.getAttribute("color").getX(0);
  assert.ok(red(b) > red(a), "each keeps its own fur tone");
});

test("the ears lie flat and the head dips on their own bones, and the feet stay put", () => {
  const r = buildRabbit(1), up = top(r);
  assert.ok(up > 0.45 && up < 0.6);
  for (const n of ["earL", "earR"]) r.group.getObjectByName(n)!.rotation.x = -1.35;
  const flat = top(r);
  assert.ok(flat < up - 0.08, `flat ears bring the top down: ${up} to ${flat}`);
  r.group.getObjectByName("head")!.rotation.x = 0.55;
  r.group.updateMatrixWorld(true);
  const p = new THREE.Vector3(), rest = r.mesh.geometry.getAttribute("position"), bone = r.mesh.geometry.getAttribute("skinIndex");
  let moved = 0;
  for (let i = 0; i < rest.count; i++) {
    const d = r.mesh.getVertexPosition(i, p).distanceTo(new THREE.Vector3().fromBufferAttribute(rest, i));
    if (bone.getX(i) === 0) assert.ok(d < 1e-6, "the trunk does not follow the head");
    else moved = Math.max(moved, d);
    assert.ok(r.mesh.boundingSphere!.containsPoint(p));
  }
  assert.ok(moved > 0.05);
});
