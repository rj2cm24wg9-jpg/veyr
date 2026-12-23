import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { finlayLongsword, stevieFlipper } from "./boss-arms.ts";
import { Shapes } from "./trinket-shapes.ts";
import { weaponModel } from "./weapons.ts";
// @ts-expect-error plain script
import { MODELS, SEAM } from "../../../scripts/boss-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as TRINKETS, wire } from "../../../scripts/worn-trinkets/seam.mjs";

const tris = (g: THREE.Object3D) => { let n = 0; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

for (const [name, id, make, most] of [["Stevie's Flipper", "wpn_iron_mace", stevieFlipper, 176], ["Finlay's Longsword", "wpn_steel_greatsword", finlayLongsword, 120]] as const) {
  test(`on the Low tier ${name} is one draw, no heavier than the plain shape it replaces, and held where that was`, () => {
    const g = make(false), plain = weaponModel(id);
    assert.equal(tris(plain), most, "the plain shape of its family");
    assert.equal(g.children.length, 1);
    assert.ok(tris(g) <= most, `${tris(g)} triangles`);
    assert.ok(box(g).min.y < -0.1 && box(g).min.y > -0.3, "the hand closes on the handle");
  });
  test(`${name}: every piece of the small version is the right way out`, () => {
    const p = (make(false).children[0] as THREE.Mesh).geometry.attributes.position;
    const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
    // a piece is a run of triangles that share corners; its signed volume says which way it faces
    let seen = new Set<string>(), volume = 0, pieces = 0;
    const close = () => { if (seen.size) { pieces++; assert.ok(volume > 0, `piece ${pieces} is inside out`); } };
    for (let i = 0; i < p.count; i += 3) {
      const k = [key(i), key(i + 1), key(i + 2)];
      if (!k.some((x) => seen.has(x))) { close(); seen = new Set(); volume = 0; }
      k.forEach((x) => seen.add(x));
      volume += at(i).dot(at(i + 1).cross(at(i + 2)));
    }
    close();
    assert.ok(pieces >= 4);
  });
}

test("a strap is the right way out whichever side it is laid on", () => {
  for (const side of [[1, 0, 0], [0, 0, -1]] as const) {
    const s = new Shapes();
    s.strap([0, 0, 0], [0, 100, 0], side, 20, 5, [1, 1, 1]);
    let v = 0;
    const at = (i: number) => new THREE.Vector3(s.rows[i], s.rows[i + 1], s.rows[i + 2]);
    for (let i = 0; i < s.rows.length; i += 18) v += at(i).dot(at(i + 6).cross(at(i + 12))) / 6;
    assert.ok(Math.abs(v - 100 * 20 * 5) < 1, String(v));
  }
});

test("the longsword reaches as far as the plain one did; the flipper is the size of a shovel", () => {
  assert.ok(Math.abs(box(finlayLongsword(false)).max.y - box(weaponModel("wpn_steel_greatsword")).max.y) < 0.03);
  const b = box(stevieFlipper(false));
  assert.ok(b.max.y > 0.8 && b.max.x - b.min.x > 0.25);
});

test("the seam fits the files in this tree, once, alone or with the trinkets' seam in either order", () => {
  const web = new URL("../../../", import.meta.url);
  for (const f of new Set<string>(SEAM.map((s: { file: string }) => s.file))) {
    const src = readFileSync(new URL(f, web), "utf8");
    for (const order of [[SEAM], [SEAM, TRINKETS], [TRINKETS, SEAM]]) {
      const wired = order.reduce((s, seam) => wire(f, s, seam), src);
      for (const s of order.flat()) if (s.file === f) assert.equal(wired.split(s.add).length, 2, s.add);
    }
    assert.throws(() => wire(f, "nothing here", SEAM), /stands 0 times/);
  }
  for (const m of MODELS) {
    assert.ok(existsSync(new URL(m.from, new URL("scripts/boss-arms/", web))), m.file);
    assert.equal(m.row.replace(/"[^"]*"/g, "").split(",").length, 12, "a register row has twelve columns");
  }
});
