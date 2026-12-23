import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { crownbreakerAxe, soulbreakerPick } from "./king-arms.ts";
import { weaponModel } from "./weapons.ts";
// @ts-expect-error plain script
import { MODELS, SEAM } from "../../../scripts/king-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as BOSS } from "../../../scripts/boss-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as TRINKETS, wire } from "../../../scripts/worn-trinkets/seam.mjs";

const tris = (g: THREE.Object3D) => { let n = 0; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

for (const [name, id, make, most] of [["the Soulbreaker Pickaxe", "wpn_iron_pick", soulbreakerPick, 44], ["the Crownbreaker Axe", "wpn_iron_axe", crownbreakerAxe, 76]] as const) {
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
    assert.ok(pieces >= 2);
  });
}

test("both bite the way a held axe does, toward +z, and reach about as far", () => {
  const axe = box(weaponModel("wpn_iron_axe"));
  for (const make of [soulbreakerPick, crownbreakerAxe]) {
    const b = box(make(false));
    assert.ok(b.max.z > 0.2 && b.max.z > -b.min.z, `${b.min.z} to ${b.max.z}`);
    assert.ok(Math.abs(b.max.y - axe.max.y) < 0.1, String(b.max.y));
  }
});

test("the seam fits the files in this tree, once, alone or with the other weapons' seams in either order", () => {
  const web = new URL("../../../", import.meta.url);
  for (const f of new Set<string>(SEAM.map((s: { file: string }) => s.file))) {
    const src = readFileSync(new URL(f, web), "utf8");
    for (const order of [[SEAM], [SEAM, BOSS, TRINKETS], [TRINKETS, BOSS, SEAM]]) {
      const wired = order.reduce((s, seam) => wire(f, s, seam), src);
      for (const s of order.flat()) if (s.file === f) assert.equal(wired.split(s.add).length, 2, s.add);
    }
    assert.throws(() => wire(f, "nothing here", SEAM), /stands 0 times/);
  }
  for (const m of MODELS) {
    assert.ok(existsSync(new URL(m.from, new URL("scripts/king-arms/", web))), m.file);
    assert.equal(m.row.replace(/"[^"]*"/g, "").split(",").length, 12, "a register row has twelve columns");
  }
});
