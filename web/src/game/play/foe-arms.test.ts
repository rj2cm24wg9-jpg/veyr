// What the foes swing: as long as the smith's blades and held at the same place, but old iron with a fuller and a ground edge,
// so that a lamp beside it lights a line and not the whole plank.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { foeArm } from "./foe-arms.ts";
import { weaponModel } from "./weapons.ts";

const BLADES = ["wpn_steel_greatsword", "wpn_blackiron_sword", "wpn_iron_sword"];
const mesh = (g: THREE.Object3D) => g.children[0] as THREE.Mesh;
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);
const luma = (g: THREE.BufferGeometry, i: number) => { const c = g.attributes.color; return 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i); };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

for (const id of BLADES) {
  test(`${id}: it reaches as far as the smith's and is held where that was, in one light draw with the same paint`, () => {
    const mine = foeArm(id), his = weaponModel(id), a = box(mine), b = box(his), g = mesh(mine).geometry;
    assert.ok(Math.abs(a.max.y - b.max.y) < 0.03, `tip ${a.max.y} against ${b.max.y}`);
    assert.ok(Math.abs(a.min.y - b.min.y) < 0.04, `pommel ${a.min.y} against ${b.min.y}`);
    assert.equal(mine.children.length, 1);
    assert.equal(mesh(mine).material, mesh(his).material);
    for (const n of ["position", "normal", "color", "pbr"]) assert.ok(n in g.attributes, n);
    assert.ok(g.attributes.position.count / 3 <= 380, `${g.attributes.position.count / 3} triangles`);
    assert.notEqual(mesh(foeArm(id)).geometry, g, "each foe owns the shape it gives back when it goes");
  });

  test(`${id}: from any side its blade looks several ways at once`, () => {
    const g = mesh(foeArm(id)).geometry, p = g.attributes.position, n = g.attributes.normal, faces: { n: THREE.Vector3; a: number }[] = [];
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)), out = new THREE.Vector3().fromBufferAttribute(n, i);
      if (Math.min(a.y, b.y, c.y) > 0.17 && out.z > 0.3) faces.push({ n: out, a: b.sub(a).cross(c.sub(a)).length() / 2 });
    }
    const all = faces.reduce((s, f) => s + f.a, 0), most = Math.max(...faces.map((f) => faces.filter((o) => o.n.angleTo(f.n) < 0.1).reduce((s, o) => s + o.a, 0)));
    assert.ok(most / all < 0.4, `${((100 * most) / all).toFixed(0)} % of it faces one way`);
  });

  test(`${id}: dark in the fuller, bright only where it was ground, and nowhere as bright as new steel`, () => {
    const g = mesh(foeArm(id)).geometry, p = g.attributes.position, fuller: number[] = [], edge: number[] = [], wide = box(foeArm(id));
    void wide;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i);
      if (y < 0.25 || y > 0.75) continue;
      (x < 0.004 ? fuller : x > 0.028 ? edge : []).push(luma(g, i));
    }
    assert.ok(fuller.length && edge.length);
    assert.ok(mean(fuller) < 0.45 * mean(edge), `${mean(fuller).toFixed(3)} against ${mean(edge).toFixed(3)}`);
    for (let i = 0; i < p.count; i++) assert.ok(luma(g, i) < 0.42, `${luma(g, i)}`);
  });

  test(`${id}: every piece is closed and the right way out`, () => {
    const p = mesh(foeArm(id)).geometry.attributes.position, at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i), key = (i: number) => at(i).toArray().map((v) => v.toFixed(5)).join();
    const edges = new Map<string, number>(), up = new Map<string, string>(), root = (k: string): string => { let r = k; while (up.get(r) !== r) r = up.get(r)!; return r; }, volume = new Map<string, number>();
    for (let i = 0; i < p.count; i += 3) {
      const k = [key(i), key(i + 1), key(i + 2)];
      for (const x of k) if (!up.has(x)) up.set(x, x);
      up.set(root(k[1]), root(k[0])); up.set(root(k[2]), root(k[0]));
      for (let e = 0; e < 3; e++) { const a = k[e], b = k[(e + 1) % 3], s = a < b ? 1 : -1, n = a < b ? `${a}|${b}` : `${b}|${a}`; edges.set(n, (edges.get(n) ?? 0) + s); }
    }
    for (let i = 0; i < p.count; i += 3) { const r = root(key(i)); volume.set(r, (volume.get(r) ?? 0) + at(i).dot(at(i + 1).cross(at(i + 2)))); }
    for (const [e, n] of edges) assert.equal(n, 0, `an open edge at ${e}`);
    assert.ok(volume.size >= 4, `${volume.size} pieces`);
    for (const v of volume.values()) assert.ok(v > 0, "a piece is inside out");
  });
}

test("what is not a sword keeps its shape: only its iron loses the shop's shine", () => {
  const mine = mesh(foeArm("wpn_iron_spear")).geometry, his = mesh(weaponModel("wpn_iron_spear")).geometry;
  assert.deepEqual(mine.attributes.position.array, his.attributes.position.array);
  const metal: [number, number][] = [], wood: [number, number][] = [];
  for (let i = 0; i < his.attributes.position.count; i++) (his.attributes.pbr.getY(i) > 0.5 ? metal : wood).push([luma(mine, i), luma(his, i)]);
  assert.ok(metal.length && wood.length);
  assert.ok(mean(metal.map((m) => m[0])) < 0.6 * mean(metal.map((m) => m[1])));
  for (const [a, b] of wood) assert.ok(Math.abs(a - b) < 1e-6);
});
