import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { River, riverGeometry, RING_LIFE, RINGS, stations, type Course } from "./river.ts";
import { flyAt, haunts, LEAP, lifeGeometry, RISE, RiverLife, SEEN, SHY, SHOWN, troutAt, WATCH, type Body, type Scene } from "./riverlife.ts";
import { CREEK, RIVER } from "../world/layout.ts";

/** A straight ditch along +x, 1 m deep in the middle and dry 4 m out, falling half a metre between x = 40 and 41. */
const ditch = (x: number, z: number) => Math.min(1, Math.abs(z) / 4) - 1 - 0.5 * Math.min(1, Math.max(0, x - 40));
const course = (over: Partial<Course> = {}): Course => ({ pts: Array.from({ length: 101 }, (_, i) => [i, 0] as [number, number]), depth: 0.9, half: 5, strips: 8, speed: 1, ...over });

test("the face lies level from bank to bank, faces up, and knows its depth", () => {
  const g = riverGeometry([course()], ditch);
  const pos = g.getAttribute("position"), bed = g.getAttribute("aBed"), flow = g.getAttribute("aFlow"), idx = g.getIndex()!;
  assert.equal(pos.count, 101 * 9);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)));
    assert.ok(Math.abs(bed.getX(i) - (pos.getY(i) - ditch(pos.getX(i), pos.getZ(i)))) < 1e-5);
    assert.ok(flow.getX(i) > 0.99, "runs the way the course is drawn");
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1)).sub(a);
    c.fromBufferAttribute(pos, idx.getX(i + 2)).sub(a);
    assert.ok(b.cross(c).y > 0, "every triangle faces the sky");
  }
});

test("the drawn edge is past the waterline and faded out", () => {
  const bed = riverGeometry([course()], ditch).getAttribute("aBed");
  for (let i = 0; i < bed.count; i += 9) {
    assert.ok(bed.getX(i) < 0 && bed.getX(i + 8) < 0);
    assert.equal(bed.getZ(i), 0);
    assert.equal(bed.getZ(i + 8), 0);
  }
});

test("water breaks white where the bed falls and nowhere else", () => {
  const g = riverGeometry([course()], ditch), bed = g.getAttribute("aBed"), pos = g.getAttribute("position");
  for (let i = 0; i < bed.count; i++) assert.equal(bed.getY(i) > 0, Math.abs(pos.getX(i) - 40.5) < 1, `at x ${pos.getX(i)}`);
});

test("the shipped creek and river stay cheap enough for a phone", () => {
  const g = riverGeometry([course({ pts: CREEK, strips: 8 }), course({ pts: RIVER, strips: 12 })], () => 0);
  assert.ok(g.getIndex()!.count / 3 < 2200, `${g.getIndex()!.count / 3} triangles`);
  assert.ok(lifeGeometry().getIndex()!.count / 3 < 1100, `${lifeGeometry().getIndex()!.count / 3} triangles`);
});

const time = { value: 0 };
const make = () => {
  const c = course();
  const root = new THREE.Group();
  const shared = { uWTime: time, uWSun: { value: new THREE.Vector3(0, 1, 0) }, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [c], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch);
  const spots = haunts(stations(c, ditch), 9, 3, 100, 0.8);
  const life = new RiverLife(root, spots, river, shared as never, (_x, z) => (Math.abs(z) < 3 ? 1 : 0));
  return { root, river, spots, life };
};
const scene = (over: Partial<Scene> = {}): Scene => ({ now: 1000, dt: 1 / 60, eye: { x: 50, z: 0 }, bodies: [], dark: 0, foul: 0, quality: "high", ...over });
const quiet = () => {};

test("rings are spent and reused, never more than the shader holds", () => {
  const { river } = make();
  for (let i = 0; i < RINGS * 3; i++) river.ring(i, 0, 1);
  assert.equal(river.live(), RINGS);
  river.update(RING_LIFE + 0.1, 0);
  assert.equal(river.live(), 0);
});

test("trout lie in the water, off the fall, heads upstream", () => {
  const { spots } = make();
  assert.ok(spots.length >= 9);
  for (const h of spots) {
    assert.ok(Math.abs(h.z) <= 0.8 && Math.abs(h.x - 40.5) > 1);
    assert.ok(h.ux < -0.99);
  }
});

test("two players see the same leap, and it goes up and comes back down", () => {
  const { spots } = make();
  const at = (now: number) => ({ ...troutAt(spots[0], now, { x: 0, y: 0, z: 0, pitch: 0, air: -1, rises: 0, leaps: false }) });
  assert.deepEqual(at(1234.5), at(1234.5));
  let top = -1, aloft = 0, leaps = 0, was = false;
  for (let t = 1000; t < 1300; t += 1 / 60) {
    const f = at(t);
    if (f.air >= 0) { aloft += 1 / 60; top = Math.max(top, f.y - spots[0].y); if (!was) leaps++; } else assert.ok(f.y < spots[0].y);
    was = f.air >= 0;
  }
  assert.ok(leaps >= 3 && leaps <= 28, `${leaps} leaps in five minutes`);
  assert.ok(top > LEAP.up * 0.7 && top < LEAP.up + 0.1);
  assert.ok(Math.abs(aloft / leaps - LEAP.time) < 0.05);
});

test("a dragonfly keeps to its bank and never goes under", () => {
  const { spots } = make();
  const f = { x: 0, y: 0, z: 0, yaw: 0, dips: -1 };
  for (let t = 0; t < 120; t += 0.05) {
    flyAt(spots[1], t, f);
    assert.ok(Math.hypot(f.x - spots[1].x, f.z - spots[1].z) < 6);
    assert.ok(f.y > spots[1].y);
  }
});

test("a trout bolts along the stream from a wader, then comes home", () => {
  const { life, spots } = make();
  const h = spots[4];
  const pose = () => (life.mesh.userData.poses as THREE.Vector4[]).slice(0, 10).filter((v) => v.w > 0);
  life.update(scene({ eye: h }), quiet);
  const near = pose().reduce((p, q) => (Math.hypot(p.x - h.x, p.z - h.z) < Math.hypot(q.x - h.x, q.z - h.z) ? p : q));
  const body: Body = { x: near.x + 1, z: near.z };
  let splashes = 0;
  for (let i = 1; i < 90; i++) life.update(scene({ eye: h, now: 1000 + i / 60, bodies: [body] }), () => splashes++);
  assert.ok(Math.hypot(near.x - body.x, near.z - body.z) > SHY.fish, "it left");
  assert.ok(Math.abs(near.z) < 2, "and stayed in the stream");
  assert.ok(splashes >= 1);
  for (let i = 0; i < 60 * 25; i++) life.update(scene({ eye: h, now: 1002 + i / 60 }), quiet);
  assert.ok(Math.hypot(near.x - h.x, near.z - h.z) < 2.6, "it came back");
});

test("fewer on phones, no dragonflies by night or in rain, nothing away from the water", () => {
  const { life } = make();
  life.update(scene(), quiet);
  assert.deepEqual([life.shown().fish, life.shown().flies], [Math.min(SHOWN.high[0], life.shown().fish), SHOWN.high[1]]);
  life.update(scene({ quality: "low" }), quiet);
  assert.deepEqual([life.shown().fish, life.shown().flies], [...SHOWN.low]);
  for (const s of [{ dark: 1 }, { foul: 1 }]) {
    life.update(scene(s), quiet);
    assert.equal(life.shown().flies, 0);
  }
  life.update(scene({ now: 1010, eye: { x: 50, z: SEEN + 5 } }), quiet);
  assert.equal(life.mesh.visible, false);
});

test("wading leaves rings; walking the bank does not", () => {
  const { life, river } = make();
  const walk = (z: number) => {
    const b = { x: 0, z };
    for (let i = 0; i < 60; i++) { b.x += 0.08; life.update(scene({ now: 2000, eye: { x: 50, z: 500 }, bodies: [b] }), quiet); }
  };
  walk(4.5);
  assert.equal(river.live(), 0);
  walk(1);
  assert.ok(river.live() >= 3);
});

test("a trout that takes a fly brings its back up out of the water, just as the rings start, without a jump", () => {
  const h = make().spots[0], at = (now: number) => troutAt(h, now, { x: 0, y: 0, z: 0, pitch: 0, air: -1, rises: 0, leaps: false });
  let was = at(0), n = was.rises, seen = 0, last = 0;
  for (let t = 1 / 60; t < 900; t += 1 / 60) {
    const f = at(t);
    if (f.rises !== n && !f.leaps) { seen++; assert.ok(t - last < 40, `${t - last} s without one`); last = t; assert.ok(f.up! > 0.95 && f.y > h.y - 0.05, `${f.up}`); }
    if (f.air >= 0) assert.equal(f.up, 0);
    else if (was.air < 0 && f.rises === n) assert.ok(Math.abs(f.y - was.y) < 0.02);
    if (f.up === 0 && f.air < 0) assert.ok(Math.abs(f.y - (h.y - 0.24)) < 1e-9);
    [was, n] = [f, f.rises];
  }
  assert.ok(seen > 30 && seen < 140, `${seen} rises`);
  assert.ok(RISE.up + RISE.down < 2);
});

test("stand still on the bank and a trout comes over to feed beside you; one step and it bolts", () => {
  const { life, river, spots } = make();
  const h = spots[3], who: Body = { x: h.x, z: h.z + 4 };
  const trout = () => (life.mesh.userData.poses as THREE.Vector4[]).slice(0, 10).filter((v) => v.w > 0).reduce((p, q) => (Math.hypot(p.x - who.x, p.z - who.z) < Math.hypot(q.x - who.x, q.z - who.z) ? p : q));
  let now = 1000, rises = 0, up = 0, was = { x: NaN, z: 0 };
  const watch = (seconds: number, smooth = true) => {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1 / 60;
      life.update(scene({ now, eye: h, bodies: [who] }), (x, _y, z, _hard, cue) => { if (cue === "rise" && Math.hypot(x - who.x, z - who.z) < WATCH.start) rises++; });
      const t = trout();
      if (smooth && was.x === was.x) assert.ok(Math.hypot(t.x - was.x, t.z - was.z) < 0.12, "it swims there");
      was = { x: t.x, z: t.z };
      if (t.y > h.y - 0.05) up++;
    }
  };
  const off = () => Math.hypot(trout().x - who.x, trout().z - who.z);
  watch(1);
  const first = off();
  watch(9);
  assert.ok(off() < 4 && off() < first, `${first} then ${off()} m`);
  assert.ok(Math.abs(trout().z) < 2.4, "in the water");
  rises = up = 0;
  watch(WATCH.every * 4);
  assert.ok(rises >= 4, `${rises} rises beside them`);
  assert.ok(up > 20, "with its back out of the water");
  who.x += 0.5;
  const live = river.live();
  watch(2, false);
  assert.ok(off() > WATCH.start, `${off()} m once they stir`);
  assert.ok(live > 0);
});

test("a trout holds its place for somebody passing by, and stays clear of the bank", () => {
  const { life, spots } = make();
  const h = spots[3], who: Body = { x: h.x, z: h.z + 5 };
  for (let i = 0; i < 1200; i++) {
    who.x = h.x + Math.sin(i / 60);
    life.update(scene({ now: 1000 + i / 60, eye: h, bodies: [who] }), quiet);
    const near = (life.mesh.userData.poses as THREE.Vector4[]).slice(0, 10).filter((v) => v.w > 0).reduce((p, q) => (Math.hypot(p.x - h.x, p.z - h.z) < Math.hypot(q.x - h.x, q.z - h.z) ? p : q));
    assert.ok(Math.hypot(near.x - h.x, near.z - h.z) < 1.8);
  }
});
