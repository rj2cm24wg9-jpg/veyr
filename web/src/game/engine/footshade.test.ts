// The soft dark patch under everyone's feet on Low, where nothing casts a shadow: one draw, laid along the slope, gone when its owner leaves the ground or the view.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FootShade, MOST, REACH } from "./footshade.ts";

const flat = () => 2;
const patch = (s: FootShade, i: number) => { const m = new THREE.Matrix4(); s.mesh.getMatrixAt(i, m); return m; };
const dark = (s: FootShade, i: number) => (s.mesh.geometry.getAttribute("dark") as THREE.InstancedBufferAttribute).getX(i);

test("one draw and a handful of triangles, and none at all when nobody is near", () => {
  const s = new FootShade();
  s.begin(0, 0); s.end();
  assert.equal(s.mesh.count, 0); assert.equal(s.mesh.visible, false);
  assert.ok((s.mesh.geometry.index!.count / 3) * MOST <= 700);
  s.begin(0, 0); s.put(1, 2, 1, 0.5, flat); s.end();
  assert.equal(s.mesh.count, 1); assert.equal(s.mesh.visible, true);
});

test("it lies under the feet, just over the ground, as wide as the body and along it", () => {
  const s = new FootShade(); s.begin(0, 0); s.put(4, 2, -3, 0.5, flat, 1.4, Math.PI / 2); s.end();
  const m = patch(s, 0), at = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(m);
  assert.ok(at(0, 0).distanceTo(new THREE.Vector3(4, 2, -3)) < 0.06 && at(0, 0).y > 2);
  assert.ok(Math.abs(Math.abs(at(0, 1).x - 4) - 1.4) < 1e-6, "the long way follows the way it faces");
  assert.ok(Math.abs(Math.abs(at(1, 0).z + 3) - 0.5) < 1e-6);
});

test("on a slope its rim follows the ground instead of cutting into it", () => {
  const hill = (x: number, z: number) => 0.4 * x - 0.2 * z, s = new FootShade(); s.begin(0, 0); s.put(2, hill(2, 5), 5, 0.8, hill, 0.8, 0.6); s.end();
  const m = patch(s, 0);
  for (let a = 0; a < 6.28; a += 0.5) { const p = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyMatrix4(m), over = p.y - hill(p.x, p.z); assert.ok(over > 0.005 && over < 0.08, `${over} over the ground`); }
});

test("it pales as its owner jumps and as the view gets far, and those too far off or too many are left out", () => {
  const s = new FootShade(), at = (x: number, up: number) => { s.begin(0, 0); s.put(x, 2 + up, 0, 0.5, flat); s.end(); return s.mesh.count ? dark(s, 0) : 0; };
  assert.ok(at(3, 0) > 0.3); assert.ok(at(3, 0.8) < 0.6 * at(3, 0)); assert.equal(at(3, 3), 0);
  assert.ok(at(REACH * 0.9, 0) < 0.5 * at(3, 0)); assert.equal(at(REACH + 1, 0), 0);
  s.begin(0, 0); for (let i = 0; i < MOST + 9; i++) s.put(1 + i * 0.1, 2, 0, 0.5, flat); s.end();
  assert.equal(s.mesh.count, MOST);
});
