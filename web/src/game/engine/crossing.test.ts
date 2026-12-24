import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BURNS, Crossing } from "./crossing.ts";
import { Ford } from "./ford.ts";
import { type Course, River, stations } from "./river.ts";
import { lifeGeometry, RiverLife, GLITTER, PROUD, type Scene, SPARKS } from "./riverlife.ts";

const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 61 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const ford = new Ford(stations(course, ditch)[30], 3.5);
const world = () => {
  const v = { value: new THREE.Vector3(0, 1, 0) }, root = new THREE.Group();
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford);
  return { river, root, shared };
};
/** Walks a body through points, at a walk. */
const walk = (c: Crossing, b: { x: number; z: number }, to: [number, number][], clock = { t: 1000 }) => {
  let lit = 0;
  for (const [x, z] of to) while (Math.hypot(x - b.x, z - b.z) > 0.01) {
    const d = Math.hypot(x - b.x, z - b.z), k = Math.min(1, 0.05 / d);
    b.x += (x - b.x) * k; b.z += (z - b.z) * k;
    c.update((clock.t += 1 / 60), 1 / 60, [b], 0, () => lit++);
  }
  return lit;
};

test("coming over lights the far lamp once, by the stones or wading beside them", () => {
  for (const x of [30, 32.2]) {
    const c = new Crossing(ford, world().river), b = { x, z: -6 };
    assert.equal(walk(c, b, [[x, 2.5]]), 0, "not in midstream");
    assert.equal(walk(c, b, [[x, 5]]), 1);
    assert.ok(c.lamps[1].left > 0 && c.lamps[0].left === 0, "the lamp of the bank come to");
    assert.ok(Math.sign(c.lamps[1].z) === 1);
    assert.equal(walk(c, b, [[x, 0], [x, 5]]), 0, "in and out again is no crossing");
    assert.equal(walk(c, b, [[x, -5]]), 1, "back over is");
  }
});

test("no lamp for walking the bank, being set down there, or going over somewhere else", () => {
  const { river } = world();
  let c = new Crossing(ford, river);
  assert.equal(walk(c, { x: 20, z: 5 }, [[40, 5]]), 0);
  c = new Crossing(ford, river);
  const b = { x: 30, z: -5 };
  walk(c, b, [[30, -4.5]]);
  b.z = 5;
  assert.equal(walk(c, b, [[30, 5.5]]), 0);
  c = new Crossing(ford, river);
  assert.equal(walk(c, { x: 30, z: -5 }, [[40, -5], [40, 5], [30, 5]]), 0);
});

test("a lamp burns its time and goes out; at night both keep a small flame", () => {
  const c = new Crossing(ford, world().river), clock = { t: 0 };
  walk(c, { x: 30, z: -5 }, [[30, 5]], clock);
  const run = (s: number, dark: number) => { for (let i = 0; i < s * 60; i++) c.update((clock.t += 1 / 60), 1 / 60, [], dark, () => {}); };
  run(2, 0);
  assert.ok(c.lamps[1].glow > 0.95 && c.lamps[0].glow === 0);
  run(BURNS + 4, 0);
  assert.equal(c.lamps[1].glow, 0);
  run(4, 1);
  assert.ok(c.lamps.every((l) => l.glow > 0.4 && l.glow < 0.6));
});

test("leaves go down the stream, over the wet stones, and round whoever is there; the same for everyone", () => {
  const { river } = world(), a = new Crossing(ford, river), b = new Crossing(ford, river);
  const was = a.leaves.map(() => NaN);
  let over = 0;
  for (let i = 0; i < 60 * 40; i++) {
    a.update(500 + i / 60, 1 / 60, [], 0, () => {});
    a.leaves.forEach((l, k) => {
      if (l.x > was[k]) assert.ok(l.x - was[k] < 0.1, "no leaf jumps");
      else if (l.x < was[k] - 0.02) assert.ok(was[k] - l.x > 10, "nor goes back up");
      if (Math.abs(l.x - 30) < 0.1 && l.size > 1) { over++; assert.ok(ford.stones.some((s) => s.top < 0 && Math.abs(s.z - l.z) < 0.3)); }
      was[k] = l.x;
    });
  }
  assert.ok(over > 5);
  b.update(500 + (60 * 40 - 1) / 60, 1 / 60, [], 0, () => {});
  a.leaves.forEach((l, k) => assert.ok(Math.hypot(l.x - b.leaves[k].x, l.z - b.leaves[k].z) < 1e-6));
  const wader = { x: 32, z: ford.stones[4].z };
  let near = 99;
  for (let i = 0; i < 60 * 60; i++) { b.update(600 + i / 60, 1 / 60, [wader], 0, () => {}); for (const l of b.leaves) near = Math.min(near, Math.hypot(l.x - wader.x, l.z - wader.z)); }
  assert.ok(near > 0.22, `${near} m from the wader's middle`);
});

test("cairns stand on the banks, clear of the way; no mesh is added and little is drawn", () => {
  for (const c of ford.cairns) assert.ok(ditch(c.x, c.z) > ford.face && Math.abs(c.x - 30) > 0.9);
  const tris = ford.geometries(ditch).reduce((n, g) => n + g.getIndex()!.count / 3, 0);
  assert.ok(tris < 1100, `${tris}`);
  const { river, root, shared } = world(), had = root.children.length, cues: string[] = [];
  const life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  assert.equal(root.children.length, had + 1);
  const b = { x: 30, z: -5 }, s: Scene = { now: 0, dt: 1 / 60, eye: b, bodies: [b], dark: 0, foul: 0, quality: "low" };
  while (b.z < 5) { b.z += 0.05; s.now += 1 / 60; life.update(s, (_x, _y, _z, _h, cue) => cues.push(cue)); }
  assert.equal(cues.filter((c) => c === "kindle").length, 1);
  assert.ok(life.shown().tris < 400, `${life.shown().tris}`);
  assert.ok(life.mesh.visible);
  assert.ok(lifeGeometry().getIndex()!.count > 0);
});

test("sparks stand over the lamp that calls, and over no other", () => {
  const { river } = world(), c = new Crossing(ford, river);
  const run = (s: number) => { for (let t = 0; t < s; t += 0.1) c.update(t, 0.1, [], 1, () => {}); };
  run(5);
  assert.deepEqual(c.lamps.map((l) => l.calls), [0, 0], "not for the night's small flames");
  c.call = 1;
  run(4);
  assert.ok(c.lamps[1].calls > 0.95 && c.lamps[0].calls === 0);
  c.call = 0;
  run(4);
  assert.deepEqual(c.lamps.map((l) => l.calls), [0, 0]);
});

test("the sparks are drawn only while it calls, on the screen of whoever it calls", () => {
  const { river, root, shared } = world(), life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  const b = { x: 30, z: -14 }, s: Scene = { now: 0, dt: 0.1, eye: b, bodies: [b], dark: 1, foul: 0, quality: "low" };
  const run = (lead?: Scene["lead"]) => { for (let i = 0; i < 80; i++) { s.now += s.dt; life.update({ ...s, lead }, () => {}); } return life.shown().tris; };
  const without = run(), called = run(() => ({ at: { x: 30, z: 14 }, said: "there" }));
  assert.equal(called - without, SPARKS * 2, "over the one lamp");
  assert.equal(run(), without);
});

test("light glitters by what they came for, dies down there when it is taken, and comes up by the next for one who is not by it", () => {
  const { river, root, shared } = world(), life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  const b = { x: 12, z: -20 }, s: Scene = { now: 0, dt: 0.1, eye: b, bodies: [b], dark: 0, foul: 0, quality: "low" };
  const run = (secs: number, seek: { x: number; z: number } | null) => { for (let i = 0; i < secs * 10; i++) { s.now += s.dt; life.update({ ...s, lead: () => ({ at: null, said: "", seek }) }, () => {}); } return life.shown().glint; };
  const none = (run(1, null), life.shown().tris), one = run(3, { x: 14, z: -3.2 });
  assert.ok(one.shown === 1 && Math.abs(one.x - 14) < 0.5 && one.z > -3.2 && one.z < 0, JSON.stringify(one));
  assert.equal(life.shown().tris - none, GLITTER * 6);
  const mid = run(0.7, { x: 20, z: 3.2 });
  assert.ok(mid.shown < 0.7 && Math.abs(mid.x - 14) < 0.5, "it does not slide from one to the other");
  assert.ok(Math.abs(run(3, { x: 20, z: 3.2 }).x - 20) < 0.5);
  assert.equal(run(2, null).shown, 0);
  assert.equal(life.shown().tris, none);
});

test("ore on the bed stands up out of the water; what lies on the bank is left as it is", () => {
  const { river, root, shared } = world(), life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  const b = { x: 12, z: -8 }, s: Scene = { now: 0, dt: 0.1, eye: b, bodies: [b], dark: 0, foul: 0, quality: "low" };
  const find = (z: number, y: number, size = 1) => {
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 1).translate(0, 0.2, 0)));
    mesh.position.set(14, y, z);
    mesh.scale.setScalar(size);
    return { x: 14, y, z, mesh };
  };
  const face = river.faceAt(14, 0)!, sunk = find(0, face - 0.6), half = find(0, face - 0.6, 0.5), dry = find(-9, face + 1), high = find(0, face + 0.1);
  const finds = [sunk, half, dry, high], top = (f: typeof sunk) => new THREE.Box3().setFromObject(f.mesh).max.y;
  for (let i = 0; i < 3; i++) life.update({ ...s, finds }, () => {});
  assert.ok(Math.abs(top(sunk) - face - PROUD) < 1e-6, `${top(sunk)} over ${face}`);
  half.mesh.scale.setScalar(1); // one met half spent is no taller when it is whole again
  assert.ok(Math.abs(top(half) - top(sunk)) < 1e-6);
  for (const f of [dry, high]) assert.equal(f.mesh.children[0].scale.y, 1);
  assert.deepEqual([sunk.x, sunk.z, sunk.mesh.position.y], [14, 0, face - 0.6]);
});

test("whoever stands by it is led on over the water to the next, at no cost in triangles", () => {
  const { river, root, shared } = world(), life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  const b = { x: 14, z: -4 }, s: Scene = { now: 0, dt: 0.1, eye: b, bodies: [b], dark: 0, foul: 0, quality: "low" };
  const run = (secs: number, seek: { x: number; z: number }) => { for (let i = 0; i < secs * 10; i++) { s.now += s.dt; life.update({ ...s, lead: () => ({ at: null, said: "", seek }) }, () => {}); } return life.shown().glint; };
  run(3, { x: 14, z: -3.2 });
  const next = { x: 34, z: 3.2 }, tris = GLITTER * 6, mid = run(1.6, next);
  assert.ok(mid.running && mid.shown === 1 && mid.x > 15 && mid.x < 24 && river.faceAt(mid.x, mid.z) !== null, JSON.stringify(mid));
  b.x = 28;
  const end = run(6, next);
  assert.ok(!end.running && Math.abs(end.x - 34) < 0.5 && end.z > 0, JSON.stringify(end));
  assert.ok(life.shown().tris >= tris);
});

test("a pick on ore in the water makes the water jump, once a blow; on the bank it does not", () => {
  const { river, root, shared } = world(), life = new RiverLife(root, [], river, shared as never, () => 0, ford);
  const b = { x: 14, z: -1.5 }, s: Scene = { now: 0, dt: 0.05, eye: b, bodies: [b], dark: 0, foul: 0, quality: "low" };
  const find = (z: number, y: number) => { const mesh = new THREE.Group(); mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 1))); mesh.position.set(14, y, z); return { x: 14, y, z, mesh }; };
  const face = river.faceAt(14, 0)!, wet = find(0, face - 0.6), dry = find(-9, face + 1), finds = [wet, dry], jumps: number[] = [];
  // as Game.ts draws them: a blow sets the size back a little, and it comes back, or shrinks once spent
  const run = (secs: number, target = 1) => { for (let i = 0; i < secs * 20; i++) { s.now += s.dt; for (const f of finds) f.mesh.scale.setScalar(f.mesh.scale.x + (target - f.mesh.scale.x) * 0.3); life.update({ ...s, finds }, (_x, y, _z, _h, cue) => { if (cue === "fall") jumps.push(y); }); } return jumps.length; };
  assert.equal(run(1), 0);
  dry.mesh.scale.setScalar(0.92);
  assert.equal(run(1), 0);
  for (const n of [1, 2]) { wet.mesh.scale.setScalar(0.92); assert.equal(run(1), n); }
  wet.mesh.scale.setScalar(0.92);
  assert.equal(run(2, 0.35), 3, "the last blow is one blow");
  assert.equal(run(3), 3, "and it grows back in peace");
  assert.ok(jumps.every((y) => y === face));
});
