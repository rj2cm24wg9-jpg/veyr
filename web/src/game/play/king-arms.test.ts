import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { crownbreakerAxe } from "./king-arms.ts";
import { weaponModel } from "./weapons.ts";

const tris = (g: THREE.Object3D) => { let n = 0; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

for (const [name, id, make, most] of [["the Crownbreaker Axe", "wpn_graveiron_axe", crownbreakerAxe, 76]] as const) {
  test(`on the Low tier ${name} is one draw, no heavier than the plain shape it replaces, and held where that was`, () => {
    const g = make(false), plain = weaponModel(id);
    // the plain axe is now only seen in grave iron, with a bone spike of ten triangles set on top
    assert.equal(tris(plain) - (id === "wpn_graveiron_axe" ? 10 : 0), most, "the plain shape of its family");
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

test("it bites the way a held axe does, toward +z, and reaches about as far", () => {
  const axe = box(weaponModel("wpn_iron_axe"));
  for (const make of [crownbreakerAxe]) {
    const b = box(make(false));
    assert.ok(b.max.z > 0.2 && b.max.z > -b.min.z, `${b.min.z} to ${b.max.z}`);
    assert.ok(Math.abs(b.max.y - axe.max.y) < 0.1, String(b.max.y));
  }
});
