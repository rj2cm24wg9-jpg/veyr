import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { cookieBlade, cookiePick } from "./cookie-gifts.ts";
import { weaponModel } from "./weapons.ts";

const mesh = (g: THREE.Group) => g.children[0] as THREE.Mesh;
const tris = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) n += (g.index?.count ?? g.getAttribute("position").count) / 3; });
  return n;
};

test("on the Low tier Cookie's things cost no more than the plain shapes they replace: 296 and 46 triangles, one draw", () => {
  assert.ok(tris(cookieBlade(false)) <= 296, String(tris(cookieBlade(false))));
  assert.ok(tris(cookiePick(false)) <= tris(weaponModel("wpn_copper_pick")), String(tris(cookiePick(false))));
  assert.equal(cookieBlade(false).children.length, 1);
  assert.equal(cookiePick(false).children.length, 1);
});

test("they are held where the old ones were: a sword's reach and a pick's, flat in the x plane", () => {
  for (const [mine, like] of [[cookieBlade(false), "wpn_iron_sword"], [cookiePick(false), "wpn_iron_pick"]] as const) {
    const a = new THREE.Box3().setFromObject(mine), b = new THREE.Box3().setFromObject(weaponModel(like));
    assert.ok(Math.abs(a.min.y - b.min.y) < 0.05 && Math.abs(a.max.y - b.max.y) < 0.15, like);
    assert.ok(a.max.x - a.min.x > 3 * (a.max.z - a.min.z), like + " is flat");
  }
});

test("every closed piece of the small ones faces outward, so none of it is drawn inside out", () => {
  for (const g of [cookieBlade(false), cookiePick(false)]) {
    const p = mesh(g).geometry.getAttribute("position"), key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
    const home = new Map<string, string>();
    const root = (k: string): string => { let r = k; while (home.has(r) && home.get(r) !== r) r = home.get(r)!; return r; };
    for (let i = 0; i < p.count; i += 3) for (let j = 0; j < 3; j++) { const a = root(key(i)), b = root(key(i + j)); home.set(a, b); home.set(b, b); }
    const pieces = new Map<string, number[]>();
    for (let i = 0; i < p.count; i += 3) { const r = root(key(i)); pieces.set(r, [...(pieces.get(r) ?? []), i]); }
    for (const at of pieces.values()) {
      const v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
      const mid = at.reduce((m, i) => m.add(v(i)).add(v(i + 1)).add(v(i + 2)), new THREE.Vector3()).divideScalar(at.length * 3);
      const volume = at.reduce((n, i) => n + v(i).sub(mid).dot(v(i + 1).sub(mid).cross(v(i + 2).sub(mid))), 0);
      assert.ok(volume > -1e-9, `${mesh(g).name}: a piece round ${mid.toArray().map((x) => x.toFixed(2))} is inside out`);
    }
  }
});
