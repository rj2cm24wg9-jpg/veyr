import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Heron, HERON, HERONS, heronShape, stances, STAB } from "./heron.ts";
import { River, stations, type Course } from "./river.ts";
import { haunts, lifeGeometry, RiverLife, type Scene } from "./riverlife.ts";
import { pools } from "./shoals.ts";

/** A ditch along +x, its water's edge 3.2 m out, deep in the middle. */
const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25 - 0.4 * Math.max(0, 1 - Math.abs(z) / 3));
const wet = (_x: number, z: number) => Math.min(1, Math.max(0, 1.4 - Math.abs(z) / 3.2));
const course: Course = { pts: Array.from({ length: 161 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, (_x, z) => Math.abs(z) * 0.39 - 1.25);
const water = pools(line, [-0.5, 0.5], 17, 1, ditch, () => true);
const kept = stances(water, wet, (x) => Math.abs(x - 100) > 11);

test("a heron stands in the shallows with its nose to the stream, and each keeps its own stretch", () => {
  assert.ok(kept.length >= 2);
  const all = kept.flat();
  assert.equal(new Set(all).size, all.length);
  for (const s of all) {
    const deep = s.y - ditch(s.x, s.z);
    assert.ok(deep > 0.02 && deep < 0.5, `${deep.toFixed(2)} m of water`);
    assert.ok(Math.abs(s.x - 100) > 11);
    assert.ok(Math.cos(s.yaw) * -Math.sign(s.z) > 0.7, "faces the middle");
  }
  for (const k of kept) assert.ok(k.length >= 2, "somewhere to go");
});

test("every player sees the same bird: where it stands, when it moves on, when it stabs", () => {
  const seen = (fps: number, from: number) => {
    const h = new Heron(kept[0]), stabs: number[] = [], at: number[][] = [];
    for (let i = 0; i <= (900 - from) * fps; i++) {
      const t = from + i / fps, b = h.update(7000 + t, 1 / fps, []);
      if (t < 420) continue;
      if (b.mark === "stab") stabs.push(t);
      if (i % (fps * 5) === 0) at.push([b.x, b.y, b.z]);
    }
    return { stabs, at };
  };
  const a = seen(60, 0), b = seen(20, 300);
  assert.equal(a.at.length, b.at.length);
  a.at.forEach((p, i) => assert.ok(Math.hypot(p[0] - b.at[i][0], p[1] - b.at[i][1], p[2] - b.at[i][2]) < 0.6));
  assert.ok(new Set(a.at.map((p) => Math.round(p[0]))).size > 1, "it does move on");
  assert.ok(a.stabs.length > 12);
  assert.ok(Math.abs(a.stabs.length - b.stabs.length) <= 1);
  assert.ok(STAB.at < STAB.time / 2);
});

test("come near and it is up and away over the water, and back with the clock in the end", () => {
  const h = new Heron(kept[0]), free = new Heron(kept[0]);
  h.update(0, 0.02, []);
  const home = { ...h.now }, who = [{ x: home.x - 6, z: home.z }];
  let high = 0, was = { ...h.now }, ups = 0;
  for (let t = 0.02; t < 9; t += 0.02) {
    const b = h.update(t, 0.02, who);
    if (b.mark === "up") ups++;
    high = Math.max(high, b.y - home.y);
    assert.ok(Math.hypot(b.x - was.x, b.y - was.y, b.z - was.z) < 0.4, "no jumps");
    was = { ...b };
  }
  assert.equal(ups, 1);
  assert.ok(high > 2.5, `${high.toFixed(1)} m up`);
  assert.equal(h.now.wing, 0);
  assert.ok(Math.hypot(h.now.x - who[0].x, h.now.z - who[0].z) > HERON.shy);
  let met = 0;
  free.update(0, 0.02, []);
  for (let t = 9; t < 400; t += 0.05) { h.update(t, 0.05, []); free.update(t, 0.05, []); if (t > 200) met += Math.hypot(h.now.x - free.now.x, h.now.z - free.now.z) < 0.5 ? 1 : 0; }
  assert.ok(met > 3900, `${met}: the same bird again for whoever scared it and whoever did not`);
});

test("drawn in the one call there was, for few triangles, and only when near", () => {
  const idx: number[] = [], pts: number[][] = [];
  heronShape((p) => pts.push(p) - 1, idx);
  assert.ok(idx.length / 3 < 190, `${idx.length / 3} triangles`);
  assert.ok(idx.every((i) => i >= 0 && i < pts.length));
  assert.equal(lifeGeometry(undefined, [], 0, HERONS).getIndex()!.count - lifeGeometry().getIndex()!.count, idx.length * HERONS);
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch);
  const life = new RiverLife(root, haunts(line, 9, 3, 100, 0.8), river, shared as never, wet, undefined, [], water);
  const cues: string[] = [];
  const look = (x: number, now: number, bodies: { x: number; z: number }[] = []) => {
    const s: Scene = { now, dt: 0.02, eye: { x, z: 6 }, bodies, dark: 0, foul: 0, quality: "low" };
    life.update(s, (_x, _y, _z, _h, cue) => cues.push(cue));
    return life.shown();
  };
  const seen = look(60, 1000).herons;
  assert.ok(seen.length >= 1);
  look(60, 1000.02, [{ x: seen[0].x + 3, z: seen[0].z }]);
  assert.ok(cues.includes("heron"));
  assert.equal(look(400, 2000).herons.length, 0);
  assert.equal(life.mesh.visible, false);
  assert.equal(root.children.length, 2);
});
