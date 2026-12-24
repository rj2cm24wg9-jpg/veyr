import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { River, stations, type Course } from "./river.ts";
import { haunts, lifeGeometry, RiverLife, type Scene } from "./riverlife.ts";
import { BOLT, DACE, DACE_LOW, pools, Shoal, SHOALS } from "./shoals.ts";

/** A ditch along +x, its water's edge 3.2 m out, with a pool every forty metres. */
const ditch = (x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25 - 0.4 * Math.max(0, Math.cos((x / 40) * Math.PI * 2)) * Math.max(0, 1 - Math.abs(z) / 3));
const flat = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 161 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, flat);
const FORD = 100;
const found = pools(line, [-0.5, 0.5], 17, 1, ditch, (x) => Math.abs(x - FORD) > 12);
const none = () => {};

test("shoals keep to deep water, apart from one another and away from the ford", () => {
  assert.ok(found.length >= 5, `${found.length} pools`);
  for (const p of found) {
    assert.ok(p.deep > 0.75);
    assert.ok(Math.abs(p.x - FORD) > 12);
    assert.ok(Math.abs(p.x - FORD) - BOLT.reach > 4, "nor can one be driven onto it");
  }
  found.slice(1).forEach((p, i) => assert.ok(p.along - found[i].along > 5));
  assert.ok(found.some((p) => Math.abs(p.x - 40) < 6), "the pool is found");
});

test("two players see the same fish and the same rises, whenever each arrived and however fast their screens run", () => {
  const seen = (fps: number, from: number) => {
    const s = new Shoal(found[0]), rings: [number, number][] = [];
    for (let i = 0; i <= Math.round((160 - from) * fps); i++) s.update(5000 + from + i / fps, 1 / fps, [], (x, z) => { if (from + i / fps > 100) rings.push([x, z]); });
    return { fish: s.fish, rings };
  };
  const a = seen(60, 0), b = seen(20, 90);
  a.fish.forEach((f, i) => assert.ok(Math.hypot(f.x - b.fish[i].x, f.y - b.fish[i].y, f.z - b.fish[i].z) < 0.02));
  assert.ok(a.rings.length >= 4 && a.rings.length <= 10, `now and then: ${a.rings.length} in a minute`);
  assert.equal(a.rings.length, b.rings.length);
  a.rings.forEach(([x, z], i) => assert.ok(Math.hypot(x - b.rings[i][0], z - b.rings[i][1]) < 0.05));
});

test("every fish stays in the water, under its face and off its bed", () => {
  for (const p of found) {
    const s = new Shoal(p);
    const who = { x: p.x - 9, z: 0.4 };
    for (let i = 0; i < 1500; i++) {
      if (i > 300 && i < 900) who.x += 0.03;
      s.update(i / 30, 1 / 30, [who], none);
      for (const f of s.fish) assert.ok(f.y < -0.02 && f.y > flat(f.x, f.z) + 0.1, `${f.y.toFixed(2)} over ${flat(f.x, f.z).toFixed(2)}`);
    }
  }
});

test("a wader scatters a shoal along the stream; it makes no ring in flight, and comes home when they have gone", () => {
  const s = new Shoal(found[1]);
  s.update(0, 1 / 30, [], none);
  const x0 = s.at.x, who = [{ x: s.at.x - 3, z: s.at.z }];
  let most = 0, rings = 0, was = s.fish.map((f) => ({ ...f }));
  for (let i = 1; i < 75; i++) {
    s.update(i / 30, 1 / 30, who, () => rings++);
    most = Math.max(most, s.haste);
    s.fish.forEach((f, k) => assert.ok(Math.hypot(f.x - was[k].x, f.z - was[k].z) < 0.4, "no jumps"));
    was = s.fish.map((f) => ({ ...f }));
  }
  assert.ok(most > 0.9 && rings === 0);
  assert.ok(s.at.x - x0 > 1.8, `away from them (${(s.at.x - x0).toFixed(1)} m)`);
  for (let i = 75; i < 1500; i++) s.update(i / 30, 1 / 30, [], none);
  assert.ok(Math.abs(s.at.x - found[1].x) < 1.6, "home");
});

test("drawn in the one call there was, with fewer on a phone", () => {
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, flat);
  const life = new RiverLife(root, haunts(line, 9, 3, 100, 0.8), river, shared as never, () => 0, undefined, [], found);
  const look = (quality: Scene["quality"]) => { life.update({ now: quality.length * 10, dt: 0.02, eye: { x: 100, z: 4 }, bodies: [], dark: 1, foul: 1, quality }, none); return life.shown(); };
  const low = look("low"), high = look("high");
  assert.equal(root.children.length, 2);
  assert.equal(low.shoals.length, 2);
  assert.equal(high.shoals.length, 3);
  const spans = lifeGeometry(undefined, [], SHOALS).userData.spans as number[][];
  const shoal = spans[spans.length - 1];
  assert.ok(low.tris < 1100, `${low.tris} triangles in all on a phone, off the reeds`);
  assert.equal(shoal[2] / shoal[1], DACE_LOW / DACE);
  assert.ok((shoal[2] / 3) * 2 <= 400, `${(shoal[2] / 3) * 2} triangles on a phone`);
  assert.ok(SHOALS * DACE + 60 < 200, "well inside the 256 uniform vectors every WebGL 2 phone has");
});
