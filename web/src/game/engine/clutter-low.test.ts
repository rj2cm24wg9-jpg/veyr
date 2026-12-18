// PERF-07: the Low-tier mushroom and flower clumps keep their size and placement with fewer triangles.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { flowerGeo, mushroomGeo } from "./kit.ts";

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };

for (const [name, make, maxShare] of [["mushroom", mushroomGeo, 0.45], ["flower", flowerGeo, 0.5]] as const) {
  test(`${name}: Low has under ${maxShare * 100}% of the triangles`, () => {
    for (const seed of [3, 11, 17]) {
      const hi = make(seed, false), lo = make(seed, true);
      assert.ok(tris(lo) <= tris(hi) * maxShare, `${seed}: ${tris(lo)} vs ${tris(hi)}`);
    }
  });
  test(`${name}: Low keeps the clump's footprint and height`, () => {
    for (const seed of [3, 11, 17]) {
      const a = box(make(seed, false)), b = box(make(seed, true));
      for (const k of ["x", "y", "z"] as const) {
        assert.ok(Math.abs(a.max[k] - b.max[k]) < 0.03, `${seed} max.${k}: ${a.max[k]} vs ${b.max[k]}`);
        assert.ok(Math.abs(a.min[k] - b.min[k]) < 0.03, `${seed} min.${k}: ${a.min[k]} vs ${b.min[k]}`);
      }
    }
  });
  test(`${name}: Low keeps the vertex colours and the attributes the clutter batch merges`, () => {
    const hi = make(11, false), lo = make(11, true);
    assert.deepEqual(Object.keys(lo.attributes).sort(), Object.keys(hi.attributes).sort());
    const cols = (g: THREE.BufferGeometry) => { const c = g.getAttribute("color"); const s = new Set<string>(); for (let i = 0; i < c.count; i++) s.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join()); return s; };
    assert.deepEqual([...cols(lo)].sort(), [...cols(hi)].sort());
  });
}
