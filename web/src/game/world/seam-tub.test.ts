import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS } from "../data/mining.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { berth, FULL, railAt, RAIL_END, roll, spoilTub } from "./seam-tub.ts";

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const OX = 17000, real = performance.now;
let clock = 1e6;
/** A tub on a clock of its own, and `run` to let seconds pass. */
function stand() {
  const tub = spoilTub(new THREE.Group(), (x, z) => mineFloor(x - OX, z), OX);
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { clock += 1000 / 30; tub.tick(); } };
  const dig = (z: number) => { tub.come(z); tub.load("copper", OX, 1, z); };
  return { tub, run, dig };
}
test.beforeEach(() => { store.clear(); performance.now = () => clock; });
test.afterEach(() => { performance.now = real; });

test("the tub rolls to a stop where it is wanted, from either side, and never past it", () => {
  for (const [from, goal] of [[4, 50], [50, 4], [10, 10.5]]) {
    let z = from, v = 0, s = 0;
    for (; s < 40 && (z !== goal || v); s += 1 / 30) {
      [z, v] = roll(z, v, goal, 1 / 30);
      assert.ok(z >= Math.min(from, goal) && z <= Math.max(from, goal));
    }
    assert.equal(z, goal);
    assert.ok(s < Math.abs(goal - from) / 3 + 3, `${s.toFixed(1)} s`);
  }
});

test("every seam by the rails has a berth on open floor, clear of the rock itself", () => {
  for (const s of SEAMS.filter((s) => s.zone === "mine" && s.z <= RAIL_END)) {
    const z = berth(s.z), { x } = railAt(z);
    assert.ok(mineInside(x, z), s.id);
    assert.ok(Math.hypot(x - s.x, z - s.z) > 2, s.id);
  }
});

test("five broken seams fill it; then it goes out, is emptied, and comes back to the last of them", () => {
  const { tub, run, dig } = stand();
  for (let i = 1; i <= FULL; i++) {
    dig(12 + i * 2);
    run(i < FULL ? 6 : 1.5);
    if (i < FULL) assert.equal(tub.state().loads, i);
  }
  run(2);
  assert.deepEqual([tub.state().out, tub.state().loads], [true, FULL]);
  dig(30); // broken while it is away: it waits for the tub
  run(30);
  assert.deepEqual(tub.state(), { z: berth(30), goal: berth(30), loads: 1, due: 0, out: false });
});

test("a reload finds it where it was, with the same loads; a spoiled note finds it empty", () => {
  const a = stand();
  a.dig(20); a.run(8); a.dig(24); a.run(0.1); // the second load is still to be thrown
  const b = stand();
  b.run(0.1);
  assert.deepEqual([b.tub.state().loads, b.tub.state().z], [2, berth(24)]);
  store.set([...store.keys()][0], '{"z":"x","loads":[1,"nonsense"]}');
  const c = stand();
  c.run(0.1);
  assert.equal(c.tub.state().loads, 0);
});

test("standing idle it is left alone, and it is one small mesh", () => {
  const { tub, run } = stand();
  run(5);
  const before = tub.mesh.position.clone();
  run(5);
  assert.deepEqual(tub.mesh.position, before);
  const tris = tub.mesh.geometry.getAttribute("position").count / 3;
  assert.ok(tris <= 560, `${tris} triangles`);
});
