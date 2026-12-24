import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS } from "../data/mining.ts";
import { Colliders } from "./collide.ts";
import { lowPost } from "./seam-low.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { DEEP, railAt, TIPS } from "./seam-line.ts";
import { tubSound, type Voice } from "./seam-sound.ts";
import { berth, beside, FULL, roll, spoilTub } from "./seam-tub.ts";

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const OX = 17000, ME = 0.42, real = performance.now;
let clock = 1e6;
test.beforeEach(() => { store.clear(); performance.now = () => clock; });
test.afterEach(() => { performance.now = real; });

/** The tub, its solids, everything it says, and a player who is moved as Game.ts moves one. */
function stand(note?: { z: number; loads: string[]; heap: string[]; upper?: string[] }) {
  if (note) store.set("veyrmarch.tub.local", JSON.stringify(note));
  const land = new Colliders(), said: string[] = [];
  const me = { x: 0, y: 0, z: 0 };
  const voice: Voice = { audio: { tone: () => void said.push("tone"), hiss: () => void said.push("hiss"), step: (s) => void said.push(s) }, players: () => [me] };
  const tub = spoilTub(new THREE.Group(), (x, z) => mineFloor(x - OX, z), OX, land.scoped("mine"), voice);
  const walk = (vx: number, vz: number, dt: number) => {
    const nx = me.x + vx * dt, nz = me.z + vz * dt;
    if (mineInside(nx - OX, nz)) { me.x = nx; me.z = nz; }
    Object.assign(me, land.resolve(me.x, me.z, ME));
  };
  const step = (vx = 0, vz = 0) => { clock += 1000 / 30; tub.tick(); walk(vx, vz, 1 / 30); };
  return { land, tub, me, said, step };
}
const SPOTS = SEAMS.filter((s) => s.zone === "mine").map((s) => berth(s.z));

test("nobody walks through the tub, wherever it stands, and there is a way past it on both sides", () => {
  for (const z of SPOTS) for (const hand of [-1, 1]) {
    const { me, step } = stand({ z, loads: [], heap: [] }), { x, yaw } = railAt(z), rail = OX + x;
    Object.assign(me, { x: rail, z: z - 3 });
    for (let i = 0; i < 300; i++) {
      // straight at it for a second, then aside until it is clear of it, then on
      const clear = (me.x - rail) * hand > 1.5;
      step(i < 30 || clear ? 0 : 3 * hand, i < 30 || clear ? 4 : 0);
      // how far off the tub's own sides the middle of the player is kept
      const dx = me.x - rail, dz = me.z - z, across = dx * Math.cos(yaw) - dz * Math.sin(yaw), along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const off = Math.hypot(Math.max(0, Math.abs(across) - 0.59), Math.max(0, Math.abs(along) - 0.82));
      assert.ok(off > 0.2, `inside the tub at ${z}: ${off.toFixed(2)}`);
      assert.ok(mineInside(me.x - OX, me.z), `in the rock at ${z}`);
    }
    assert.ok(me.z > z + 1, `held up at ${z}, going ${hand}`);
  }
});

test("a rolling tub shoulders you off the rails; it neither carries you along nor puts you in the rock", () => {
  for (const [from, to] of [[4, 66], [83, 12]]) for (const off of [-0.4, 0, 0.4]) {
    const { tub, me, step } = stand({ z: from, loads: [], heap: [] }), way = Math.sign(to - from), at = from + way * 12;
    Object.assign(me, { x: OX + railAt(at).x + off, z: at });
    step();
    tub.come(to);
    for (let i = 0; i < 900; i++) { step(); assert.ok(mineInside(me.x - OX, me.z)); }
    assert.equal(tub.state().z, beside(from, to));
    assert.ok(Math.abs(me.z - at) < 7, `carried ${(me.z - at).toFixed(1)} m`);
  }
});

/** The middle of the heap. */
const { x: tipX, yaw } = railAt(TIPS[1].z), MID = { x: OX + tipX - 2.25 * Math.cos(yaw), z: TIPS[1].z + 2.25 * Math.sin(yaw) };
const near = railAt(TIPS[0].z), UPPER = { x: OX + near.x + 2.25 * Math.cos(near.yaw), z: TIPS[0].z - 2.25 * Math.sin(near.yaw) };
/** How near to a point a player gets who walks straight at it from each side. */
function nearest(land: Colliders, at: { x: number; z: number }) {
  let near = 9;
  for (let a = 0; a < 6.28; a += 0.2) for (let i = 0, x = at.x - 2.6 * Math.cos(a), z = at.z - 2.6 * Math.sin(a); i < 60; i++) {
    ({ x, z } = land.resolve(x + 0.13 * Math.cos(a), z + 0.13 * Math.sin(a), ME));
    near = Math.min(near, Math.hypot(x - at.x, z - at.z));
  }
  return near;
}

test("whoever finds themselves inside one of them, at a reload or a change of character, is out at once", () => {
  const { land, step } = stand({ z: 52.4, loads: [], heap: ["iron", "gold", "iron", "gold"], upper: ["iron", "gold", "iron", "gold"] });
  step();
  const mids = [{ x: OX + railAt(52.4).x, z: 52.4, r: 0.6 }, { ...MID, r: 1 }, { ...UPPER, r: 1 }, { x: OX + railAt(85.2).x, z: 85.45, r: 0.45 }];
  for (const m of mids) for (const mine of [ME, 0.7]) for (let a = 0; a < 6.28; a += 0.17) for (let d = 0.01; d < m.r; d += 0.07) {
    let at = { x: m.x + d * Math.cos(a), z: m.z + d * Math.sin(a) };
    for (let i = 0; i < 4; i++) at = land.resolve(at.x, at.z, mine);
    const { x, z } = land.resolve(at.x, at.z, mine);
    assert.ok(Math.hypot(x - at.x, z - at.z) < 0.02, "come to rest");
    assert.ok(Math.hypot(at.x - m.x, at.z - m.z) > 0.65, `still in at ${(at.x - m.x).toFixed(2)}, ${(at.z - m.z).toFixed(2)}`);
  }
});

test("the seam decides where a tub is emptied, whichever way it came, and it is noted where it comes to rest", () => {
  for (const s of SEAMS.filter((s) => s.zone === "mine")) for (const from of [Math.max(4, s.z - 10), Math.min(83, s.z + 10)]) {
    const { tub, step } = stand({ z: from, loads: Array(FULL - 1).fill("iron"), heap: [] });
    step();
    tub.come(s.z); tub.load("iron", OX + s.x, 1, s.z);
    for (let i = 0; i < 1500; i++) step();
    const { z, loads, heap, upper } = tub.state();
    assert.deepEqual([loads, upper, heap], [0, ...(s.z < DEEP ? [1, 0] : [0, 1])], `${s.id} from ${from}`);
    assert.equal(JSON.parse(store.get("veyrmarch.tub.local")!).z, z, s.id);
    const again = stand();
    again.step();
    assert.equal(again.tub.state().z, z);
  }
});

test("the heap is solid from the first tip and wider with the second, and eases aside whoever stands there", () => {
  const reach = [0, 1, 2, 3, 4].map((n) => { const { land, step } = stand({ z: 40, loads: [], heap: Array(n).fill("iron") }); step(); return nearest(land, MID); });
  assert.ok(reach[0] < 0.1, "nothing there before the first tip");
  assert.ok(reach[1] > 0.7 && reach[2] > reach[1] + 0.2 && reach[4] > 1.2 && reach[4] >= reach[2], reach.map((v) => v.toFixed(2)).join());
  const { tub, me, step } = stand({ z: 69.6, loads: Array(FULL - 1).fill("gold"), heap: [] });
  Object.assign(me, { x: MID.x + 0.1, z: MID.z });
  step();
  tub.come(TIPS[1].z); tub.load("gold", MID.x, 1, TIPS[1].z);
  for (let i = 0; i < 600; i++) {
    const { x, z } = me;
    step();
    assert.ok(Math.hypot(me.x - x, me.z - z) < 0.45, "never thrown further than a step");
  }
  assert.equal(tub.state().heap, 1);
  assert.ok(Math.hypot(me.x - MID.x, me.z - MID.z) > 0.7);
});

test("the buffer stop holds, and all of it goes when the mine is unloaded", () => {
  const { land, me, step } = stand({ z: 40, loads: [], heap: ["iron"] }), stop = { x: railAt(85.2).x + OX, z: 85.2 }, there = { x: OX + railAt(38.4).x, z: 38.4 };
  Object.assign(me, { x: stop.x, z: 83.5 });
  for (let i = 0; i < 60; i++) { step(0, 4); assert.ok(me.z < 84.8 || Math.abs(me.x - stop.x) > 0.8, `${me.x - stop.x} ${me.z}`); }
  land.drop("mine");
  for (const at of [stop, MID, there]) assert.ok(nearest(land, at) < 0.1);
});

test("they are waist-high: neither the camera nor a glance at the ore nor a bolt is stopped by any of them", () => {
  const { land, tub, step } = stand({ z: 74, loads: [], heap: ["iron", "gold", "iron", "gold"] });
  for (let i = 0; i < 200; i++) {
    if (i === 5) tub.come(66);
    step();
    for (let x = -6; x < 8; x += 0.31) for (let z = 62; z < 87; z += 0.37) for (const pad of [0, 0.25]) assert.equal(land.hit(OX + x, z, pad), false);
  }
});

test("a tub called from either way never shoves the miner off the seam", () => {
  for (const s of SEAMS.filter((s) => s.zone === "mine")) for (const from of [Math.max(4, s.z - 14), Math.min(83, s.z + 14)]) {
    const side = Math.sign(railAt(s.z).x + 1 - s.x) || 1;
    // squarely before it, and a step to either hand
    for (const a of [-0.35, 0, 0.35]) for (const far of [1.6, 2.4]) {
      const { tub, me, step } = stand({ z: from, loads: [], heap: ["iron", "gold", "iron", "gold"] });
      Object.assign(me, { x: OX + s.x + side * Math.cos(a) * far, z: s.z + Math.sin(a) * far });
      if (!mineInside(me.x - OX, me.z)) continue;
      step();
      tub.come(s.z);
      for (let i = 0; i < 300; i++) step();
      assert.ok(Math.hypot(me.x - OX - s.x, me.z - s.z) < 3, `${s.id} from ${from}, standing ${far} m off at ${a}`);
    }
  }
});

test("it is heard rolling, loading and tipping, more as it goes faster; far off or standing still it is silent", () => {
  const { tub, me, said, step } = stand({ z: 60, loads: Array(FULL - 1).fill("iron"), heap: [] });
  Object.assign(me, { x: OX + 3, z: 66 });
  for (let i = 0; i < 30; i++) step();
  assert.deepEqual(said, []);
  const count = (w: string) => said.filter((s) => s === w).length;
  tub.come(72);
  for (let i = 0; i < 300; i++) step();
  assert.ok(count("hiss") > 20 && count("tone") > 0);
  assert.equal(count("stone"), 0);
  said.length = 0;
  tub.load("iron", OX, 1, 72);
  for (let i = 0; i < 40; i++) step();
  assert.deepEqual([count("wood"), count("stone")], [1, 1]);
  for (let i = 0; i < 400; i++) step();
  assert.ok(tub.state().heap === 1 && tub.state().z > DEEP);
  assert.deepEqual([count("wood"), count("stone")], [3, 13]);
  said.length = 0;
  me.z = 4;
  me.x = OX + 300;
  tub.come(82);
  for (let i = 0; i < 300; i++) step();
  assert.deepEqual(said, []);
});

test("nothing it says is ever asked for at no volume, which the sound engine refuses", () => {
  const loud = (_: number, __: number, a: unknown, b?: unknown) => assert.ok((typeof a === "number" ? a : (b as number)) > 0);
  const at = { x: 0, y: 0, z: 0 }, says = tubSound({ audio: { tone: (f, d, _, vol) => loud(f, d, vol), hiss: (d, f, vol) => loud(d, f, vol), step: () => {} }, players: () => [{ x: 2, y: 0, z: 0 }] }, at);
  for (const full of [0, 0.2, 1]) for (const v of [0, 0.01, 5.5]) for (let z = 0; z < 4; z += 0.1) says.roll(z, z + 0.1, v, full);
  for (let n = 1; n <= FULL; n++) says.land(n);
  for (let t = 0; t < 3.2; t += 0.03) says.tip(t, t + 0.03);
});

test("the fuller it is the lower it rolls, and each load lands duller than the last", () => {
  const heard: { hz: number; wood: number; stone: number } = { hz: 0, wood: 0, stone: 0 };
  const says = tubSound({ audio: { tone: (hz) => void (heard.hz = Math.max(heard.hz, hz)), hiss: () => {}, step: (s, o) => void (heard[s as "wood" | "stone"] = o?.vol ?? 0) }, players: () => [{ x: 2, y: 0, z: 2 }] }, { x: 0, y: 0, z: 0 });
  const rolling = [0, 0.4, 1].map((full) => { heard.hz = 0; for (let z = 0; z < 4; z += 0.1) says.roll(z, z + 0.1, 3, full); return heard.hz; });
  assert.ok(rolling[0] > rolling[1] && rolling[1] > rolling[2], rolling.join());
  const landing = [1, 2, 3, 4, 5].map((nth) => { says.land(nth); return heard.stone / heard.wood; });
  for (let i = 1; i < 5; i++) assert.ok(landing[i] > landing[i - 1] * 1.2, landing.join());
});

test("the gallery is open past the near tip with its heap at full height, both ways", () => {
  const { me, step } = stand({ z: 40, loads: [], heap: [], upper: ["iron", "gold", "iron", "gold"] }), rail = OX + railAt(TIPS[0].z).x;
  for (const [from, way] of [[14, 1], [25, -1]]) for (const x of [rail - 1, rail, rail + 0.5]) {
    Object.assign(me, { x, z: from });
    for (let i = 0; i < 110; i++) step(0, 3.5 * way);
    assert.ok((me.z - TIPS[0].z) * way > 4, `held up at ${me.z.toFixed(1)}`);
  }
});

test("it squeals once as it brakes, at any frame rate, and not when it only creeps", () => {
  for (const fps of [120, 60, 30, 10]) for (const [goal, times] of [[30, 1], [0.2, 0]]) {
    let squeals = 0, z = 0, v = 0;
    const at = { x: 0, y: 0, z: 0 };
    const says = tubSound({ audio: { tone: (hz) => void (squeals += +(hz === 1180)), hiss: () => {}, step: () => {} }, players: () => [{ x: 2, y: 0, z: 0 }] }, at);
    for (let i = 0; i < 20 * fps; i++) { const was = z; [z, v] = roll(z, v, goal, 1 / fps); if (z !== was) says.roll(was, z, v, 0); }
    assert.equal(squeals, times, `${fps} fps to ${goal}`);
  }
});

test("another character in the same mine finds their own tub and heap, and leaves the first one's as they were", () => {
  const a = { z: 40, loads: ["gold"], heap: ["iron", "iron", "iron", "iron"] }, b = { z: 20, loads: ["tin", "tin"], heap: [] };
  store.set("veyrmarch.char", "a"); store.set("veyrmarch.tub.a", JSON.stringify(a)); store.set("veyrmarch.tub.b", JSON.stringify(b));
  const { land, tub, step } = stand();
  step();
  assert.deepEqual([tub.state().loads, tub.state().heap, nearest(land, MID) > 1], [1, 4, true]);
  store.set("veyrmarch.char", "b");
  step();
  assert.deepEqual([tub.state().z, tub.state().loads, tub.state().heap, nearest(land, MID) > 1], [20, 2, 0, false]);
  tub.load("tin", OX, 1, 20);
  assert.deepEqual(JSON.parse(store.get("veyrmarch.tub.b")!), { z: 20, loads: ["tin", "tin", "tin"], heap: [], upper: [] });
  assert.deepEqual(JSON.parse(store.get("veyrmarch.tub.a")!), a);
  store.set("veyrmarch.char", "new"); // one who has never been down here
  step();
  assert.deepEqual([tub.state().loads, tub.state().heap, tub.state().due], [0, 0, 0]);
});

test("a low post stops feet from every side and is nothing to the camera", () => {
  const col = new Colliders(), r = 0.29;
  lowPost(col, 100, 50, r);
  for (let a = 0; a < 6.28; a += 0.05) {
    let at = { x: 100 + 2 * Math.cos(a), z: 50 + 2 * Math.sin(a) }, near = 9;
    for (let i = 0; i < 90; i++) {
      at = col.resolve(at.x - 0.1 * Math.cos(a), at.z - 0.1 * Math.sin(a), ME);
      near = Math.min(near, Math.hypot(at.x - 100, at.z - 50));
      assert.ok(!col.hit(100 + (i / 45) * Math.cos(a), 50 + (i / 45) * Math.sin(a), 0.25));
    }
    assert.ok(near > ME - 0.01, `${near.toFixed(2)} from the middle, coming from ${a.toFixed(2)}`);
  }
});
