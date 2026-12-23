import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { weaponModel } from "./weapons.ts";

const axe = weaponModel("wpn_iron_axe");
const mesh = axe.children[0] as THREE.Mesh;

test("the iron axe is one light mesh: no extra draw for a bandit or another player who holds it", () => {
  assert.equal(axe.children.length, 1);
  assert.ok(mesh.geometry.index!.count / 3 <= 220, `${mesh.geometry.index!.count / 3} triangles`);
});

test("it is a hand axe with its edge forward, as long as it was", () => {
  const b = new THREE.Box3().setFromObject(axe);
  assert.ok(b.min.y > -0.14 && b.min.y < -0.1 && b.max.y > 0.68 && b.max.y < 0.74, `${b.min.y} to ${b.max.y}`);
  assert.ok(b.max.z > 0.14 && b.max.z < 0.2 && b.min.z > -0.07, `edge at ${b.max.z}, poll at ${b.min.z}`);
});

test("the head thins to an edge, swells round the haft, and every face looks outward", () => {
  const p = mesh.geometry.getAttribute("position");
  const thick = (z0: number, z1: number) => {
    let x = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.55 && p.getY(i) < 0.66 && p.getZ(i) >= z0 && p.getZ(i) <= z1) x = Math.max(x, Math.abs(p.getX(i)));
    return x;
  };
  assert.ok(thick(0.16, 0.2) < 0.002 && thick(-0.03, 0.03) > 0.02);
  // a closed solid wound outward has a positive volume; the open leather sleeve adds next to nothing
  const ix = mesh.geometry.index!, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  for (let i = ix.count - 3; i >= ix.count - 3 * 110; i -= 3) {
    a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2));
    v += a.dot(b.cross(c)) / 6;
  }
  assert.ok(v > 1e-4 && v < 1e-3, `the head's volume is ${v}`);
});
