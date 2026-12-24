import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { type Course, River, stations } from "./river.ts";
import { haunts, HURLS, RiverLife, type Scene } from "./riverlife.ts";
import { open, SKIM, skim, stoneAt, told } from "./skim.ts";

// a creek 6 m wide along x, its face at 0
const face = (_x: number, z: number) => (Math.abs(z) < 3 ? 0 : null);
const ground = (_x: number, z: number) => (Math.abs(z) < 3 ? -1 : 0.3);
const from = (yaw: number, seed = 1) => ({ x: 0, y: 0.3, z: -4, yaw, seed });

test("a stone is offered only to somebody at the water and facing it", () => {
  assert.ok(open(0, -4, 0, face)! < 1.6);
  assert.equal(open(0, -4, Math.PI, face), null, "back turned");
  assert.equal(open(0, -8, 0, face), null, "too far up the bank");
  assert.equal(open(0, 0, 0, (_x, z) => (z < 1 ? 0 : null)), null, "nothing but a puddle's width left");
  assert.equal(skim(from(Math.PI), face, ground), null);
});

test("down the stream it skips on; straight over it comes out on the far bank", () => {
  let across = 0, along = 0, most = 0;
  for (let seed = 0; seed < 200; seed++) {
    const a = skim(from(0, seed), face, ground)!, b = skim(from(1.25, seed), face, ground)!;
    across += a.skips; along += b.skips; most = Math.max(most, b.skips);
    assert.ok(b.skips <= SKIM.most && a.legs.length <= SKIM.most + 1);
    for (const f of [a, b]) {
      // it touches water every time but the last, and only the last may be dry
      f.legs.forEach((l, i) => assert.equal(face(l.x, l.z) === null, f.ashore && i === f.legs.length - 1));
      assert.ok(f.over < 7);
    }
  }
  assert.ok(along > across * 1.5, `${along} against ${across}`);
  assert.ok(most >= 6 && most <= 12, String(most));
});

test("everyone told of a throw sees the one stone, and it never dives between touches", () => {
  const a = skim(from(1.2, 77), face, ground)!, b = skim(from(1.2, 77), face, ground)!;
  assert.deepEqual(a, b);
  const p = { x: 0, y: 0, z: 0 }, last = a.legs[a.legs.length - 1];
  let was = { ...stoneAt(a, 0, p) };
  for (let t = 0; t < last.t + last.dur; t += 0.01) {
    stoneAt(a, t, p);
    assert.ok(p.y > -0.001 && Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < 0.25, `at ${t}`);
    was = { ...p };
  }
  assert.ok(stoneAt(a, a.over, p).y < -0.2, "and then it sinks");
});

test("somebody waist deep throws from over the water, not under it", () => {
  const f = skim({ x: 0, y: -1.2, z: -1, yaw: 1.2, seed: 5 }, face, ground)!;
  assert.ok(f.legs[0].y0 >= 0.45);
});

test("the thrower is told how it went", () => {
  assert.equal(told({ skips: 0, ashore: false }, 0), "It goes straight under.");
  assert.equal(told({ skips: 4, ashore: false }, 0), "Four skips.");
  assert.equal(told({ skips: 5, ashore: false }, 4), "Five skips. Your best yet.");
  assert.equal(told({ skips: 1, ashore: true }, 4), "One skip, and out on the far bank.");
});

test("in the creek: rings, sounds and bolting fish, in the one mesh, and gone after", () => {
  const ditch = (_x: number, z: number) => -1.4 * Math.max(0, 1 - Math.abs(z) / 4);
  const course: Course = { pts: Array.from({ length: 101 }, (_, i) => [i, 0] as const), depth: 0.6, half: 4, strips: 6, speed: 0.6 };
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch);
  assert.ok(Math.abs(river.faceAt(50, 0)! + 0.8) < 1e-9);
  assert.equal(river.faceAt(50, 3.4), null);
  assert.equal(river.faceAt(50, 40), null);
  const spots = haunts(stations(course, ditch), 9, 3, 100, 0.8);
  const life = new RiverLife(root, spots, river, shared as never, (_x, z) => (Math.abs(z) < 2.3 ? 1 : 0));
  const cues: string[] = [];
  const h = spots[3], me = { x: h.x - 6, z: -1.9 };
  const s: Scene = { now: 1000, dt: 1 / 60, eye: me, bodies: [me], dark: 0, foul: 0, quality: "low" };
  const step = () => { s.now += s.dt; life.update(s, (_x, _y, _z, _h, cue) => cues.push(cue)); };
  for (let i = 0; i < 30; i++) step();
  const draws = root.children.length;
  let counted = -1;
  const f = life.skim({ ...me, y: 0, yaw: 1.25, seed: 77 }, (r) => (counted = r.skips))!;
  cues.length = 0;
  let up = 0, bolted = 0;
  for (let i = 0; i < 300; i++) {
    step();
    if (life.shown().at.some((q) => Math.abs(q.y - life.shown().hurls[0]?.y) < 1e-9)) up++;
    // a trout under its path makes off, though nobody has gone near
    if (life.shown().at.some((q) => Math.hypot(q.x - h.x, q.z - h.z) > 1.2 && Math.hypot(q.x - h.x, q.z - h.z) < 4 && q.y < -0.9)) bolted++;
  }
  assert.ok(up > 40, `drawn for ${up} frames`);
  assert.ok(bolted > 20, `bolted for ${bolted} frames`);
  assert.equal(counted, f.skips);
  assert.equal(cues.filter((c) => c === "skip" || c === "sink").length, f.legs.length - (f.ashore ? 1 : 0));
  assert.equal(life.shown().hurls.length, 0);
  assert.equal(root.children.length, draws, "no mesh of its own");
  for (let i = 0; i < HURLS + 4; i++) life.skim({ ...me, y: 0, yaw: 1.25, seed: i });
  step();
  assert.equal(life.shown().hurls.length, HURLS);
});
