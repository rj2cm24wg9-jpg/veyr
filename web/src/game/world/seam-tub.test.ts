import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { mineCenter, SEAMS } from "../data/mining.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { HEAP, railAt, TIPS } from "./seam-line.ts";
import { berth, FULL, roll, spoilTub } from "./seam-tub.ts";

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

test("every seam in the mine has a berth on open floor, clear of the rock itself", () => {
  for (const s of SEAMS.filter((s) => s.zone === "mine")) {
    const z = berth(s.z), { x } = railAt(z);
    assert.ok(mineInside(x, z), s.id);
    assert.ok(Math.hypot(x - s.x, z - s.z) > 2, s.id);
  }
});

test("five broken seams fill it; then it goes to the near tip, is turned over, and comes back to the last of them", () => {
  const { tub, run, dig } = stand();
  for (let i = 1; i <= FULL; i++) {
    dig(12 + i * 2);
    run(i < FULL ? 6 : 1.5);
    if (i < FULL) assert.equal(tub.state().loads, i);
  }
  run(2);
  assert.deepEqual([tub.state().out, tub.state().loads], [true, FULL]);
  dig(30); // broken while it is away: it waits for the tub
  let least = 99, most = 0;
  for (let i = 0; i < 40 && tub.state().out; i++) { least = Math.min(least, tub.state().z); most = Math.max(most, tub.state().z); run(0.25); }
  assert.ok(least === TIPS[0].z && most < 25, "it is tipped a few steps away, not out of the mine");
  run(30);
  assert.deepEqual(tub.state(), { z: berth(30), goal: berth(30), loads: 1, due: 0, out: false, heap: 0, upper: 1 });
});

test("the line leaves the old rails where they lie, and clears the gallery's lamp and the tub's own width of rock all the way down", () => {
  for (let z = 4; z <= 57; z++) assert.equal(railAt(z).x, mineCenter(z) - 1);
  for (let z = 57; z <= 85; z += 0.25) {
    const { x, yaw } = railAt(z);
    assert.ok(Math.abs(yaw) < 0.5, `${z}: ${yaw}`);
    for (const side of [-0.9, 0.9]) assert.ok(mineInside(x + side, z), `${z}`);
    assert.ok(Math.hypot(x + 2.59, z - 64) > 0.95, `${z} from the lamp`);
  }
});

test("five deep seams fill it; it is turned over at the tip, and the heap is one higher each time until it is full", () => {
  const { tub, run, dig } = stand();
  for (let trip = 1; trip <= HEAP + 1; trip++) {
    for (let i = 0; i < FULL; i++) { dig(66 + i * 4); run(i ? 6 : 25); }
    let far = 0;
    for (let i = 0; i < 40 && tub.state().out; i++) { far = Math.max(far, TIPS[1].z - tub.state().z); run(0.25); }
    run(8);
    assert.ok(far < 12, "it never leaves for daylight");
    assert.deepEqual(tub.state(), { z: berth(82), goal: berth(82), loads: 0, due: 0, out: false, heap: Math.min(trip, HEAP), upper: 0 });
  }
  const again = stand();
  again.run(0.1);
  assert.equal(again.tub.state().heap, HEAP, "and is there after a reload");
});

test("a full heap is trodden down while the next tub comes, and that tub raises it again; the other heap is left alone", () => {
  for (const [z, mine, other] of [[24, "upper", "heap"], [21, "upper", "heap"], [18, "upper", "heap"], [71, "heap", "upper"], [74, "heap", "upper"]] as const) for (const from of [z - 3, z + 3]) {
    store.set("veyrmarch.tub.local", JSON.stringify({ z: from, loads: Array(FULL - 1).fill("iron"), heap: Array(HEAP).fill("iron"), upper: Array(HEAP).fill("tin") }));
    const { tub, run, dig } = stand();
    run(0.1);
    dig(z);
    let low = HEAP, before = HEAP;
    for (let i = 0; i < 600; i++) {
      run(1 / 30);
      const now = tub.state()[mine];
      assert.ok(Math.abs(now - before) < 0.1, "never at a jump");
      assert.equal(tub.state()[other], HEAP);
      low = Math.min(low, before = now);
    }
    assert.ok(low < HEAP - 0.99, `${z} from ${from}: ${low}`);
    assert.equal(before, HEAP);
  }
});

test("a reload while it is being tipped loses neither the heap nor the empty tub; an older note has no heap", () => {
  const a = stand();
  for (let i = 0; i < FULL; i++) { a.dig(74); a.run(i ? 2 : 25); }
  a.run(1.5);
  assert.equal(a.tub.state().out, true);
  const b = stand();
  b.run(0.1);
  assert.deepEqual([b.tub.state().loads, b.tub.state().heap], [0, 1]);
  store.set([...store.keys()][0], '{"z":20,"loads":["tin"]}');
  const c = stand();
  c.run(0.1);
  assert.deepEqual([c.tub.state().loads, c.tub.state().heap], [1, 0]);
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
  const line = tub.line.geometry.getAttribute("position").count / 3;
  assert.ok(line <= 1100, `${line} triangles of line`);
});
