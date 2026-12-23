import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { heartwoodHatchet } from "./heartwood-hatchet.ts";
import { thornMaul } from "./thorn-maul.ts";
import { weaponModel } from "./weapons.ts";
// @ts-expect-error a plain script, no types
import { MODELS, SEAM, wire } from "../../../scripts/thorn-maul/seam.mjs";

const tris = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) n += (g.index?.count ?? g.getAttribute("position").count) / 3; });
  return n;
};
const meshes = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if ((m as THREE.Mesh).isMesh) n++; }); return n; };

test("on the Low tier the maul costs no more than the plain mace it replaces", () => {
  const maul = thornMaul(false), mace = weaponModel("wpn_blackiron_mace");
  assert.ok(tris(mace) > 0);
  assert.ok(tris(maul) <= tris(mace), `${tris(maul)} triangles against ${tris(mace)}`);
  assert.equal(meshes(maul), meshes(mace), "one draw, as before");
});

test("it stands along +y with the hand on the haft, at a maul's size", () => {
  const b = new THREE.Box3().setFromObject(thornMaul(false));
  assert.ok(b.min.y > -0.25 && b.min.y < -0.1, `foot at ${b.min.y}`);
  assert.ok(b.max.y > 0.65 && b.max.y < 0.85, `head at ${b.max.y}`);
  assert.ok(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) < 0.17);
});

test("so does the hatchet: no heavier than the plain axe, its edge forward, at an axe's size", () => {
  const hatchet = heartwoodHatchet(false), axe = weaponModel("wpn_iron_axe");
  assert.ok(tris(hatchet) <= tris(axe), `${tris(hatchet)} triangles against ${tris(axe)}`);
  assert.equal(meshes(hatchet), meshes(axe));
  const b = new THREE.Box3().setFromObject(hatchet), a = new THREE.Box3().setFromObject(axe);
  assert.ok(b.max.z > -b.min.z, "the edge is on +z");
  assert.ok(Math.abs(b.max.y - a.max.y) < 0.12 && Math.abs(b.min.y - a.min.y) < 0.12, "it reaches as far as it did");
});

test("two mauls never share the small geometry, so putting one away cannot spoil the other", () => {
  const g = (o: THREE.Group) => (o.children[0] as THREE.Mesh).geometry;
  assert.notEqual(g(thornMaul(false)), g(thornMaul(false)));
});

test("the seam fits the files in this tree, once, and a moved anchor is refused", () => {
  const web = new URL("../../../", import.meta.url);
  for (const f of new Set<string>(SEAM.map((s: { file: string }) => s.file))) {
    const wired = wire(f, readFileSync(new URL(f, web), "utf8"));
    assert.equal(wire(f, wired), wired);
    for (const s of SEAM) if (s.file === f) assert.equal(wired.split(s.add).length, 2, s.add);
    assert.throws(() => wire(f, "nothing here"), /stands 0 times/);
  }
  for (const m of MODELS) {
    assert.ok(existsSync(new URL(m.from, new URL("scripts/thorn-maul/", web))), m.file);
    assert.equal(m.row.replace(/"[^"]*"/g, "").split(",").length, 12, "a register row has twelve columns");
  }
});
