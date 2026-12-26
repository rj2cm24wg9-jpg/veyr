import assert from "node:assert/strict";
import { test } from "node:test";
import { Glimmer, RUN } from "./glimmer.ts";
import type { Station } from "./river.ts";

// a stream that bends, and climbs a little: the way across the bend is over dry land
const line: Station[] = [];
for (let i = 0, x = 0, z = 0; i < 60; i++) {
  const yaw = i * 0.04, tx = Math.cos(yaw), tz = Math.sin(yaw);
  line.push({ x, z, y: i * 0.05, tx, tz, along: i });
  x += tx;
  z += tz;
}
type At = { x: number; z: number };
const near = (p: At) => line.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
const water = (p: At) => { const s = near(p); return { x: p.x + (s.x - p.x) * 0.6, y: s.y, z: p.z + (s.z - p.z) * 0.6 }; };
const face = (x: number, z: number) => near({ x, z }).y;
const bank = (i: number, side: number): At => ({ x: line[i].x - line[i].tz * side, z: line[i].z + line[i].tx * side });
const first = bank(10, 3), next = bank(34, -3), gap = (g: At, p: At) => Math.hypot(g.x - p.x, g.z - p.z);
const lit = (me: At) => { const g = new Glimmer(); for (let i = 0; i < 40; i++) g.update(0.05, me, first, line, water, face); return g; };

test("when what they stood by is spent, it runs along the water to the next and never leaves them behind", () => {
  for (const dt of [1 / 60, 0.2]) {
    const me = { ...first }, g = lit(me);
    let far = 0, rings = 0, settled = 0;
    for (let t = 0; t < 25 && !settled; t += dt) {
      g.update(dt, me, next, line, water, face, () => rings++);
      if (g.running) {
        assert.ok(gap(g, near(g)) < 2.5, "on the water, round the bend");
        assert.ok(Math.abs(g.y - near(g).y) < 0.1, "and as high as the water stands");
        assert.equal(g.lit, 1);
      } else settled = t;
      far = Math.max(far, gap(g, me));
      const d = gap(g, me); // they walk after it
      if (d > 2) { me.x += ((g.x - me.x) / d) * 4.2 * dt; me.z += ((g.z - me.z) / d) * 4.2 * dt; }
    }
    assert.ok(settled > 0 && gap(g, water(next)) < 1e-6, `settled by the next after ${settled.toFixed(1)} s`);
    assert.ok(far < RUN.ahead + 0.5, `at most ${far.toFixed(1)} m ahead`);
    assert.ok(rings >= 6, `${rings} rings`);
  }
});

test("it waits for one who stands still, and goes down for one who walks off", () => {
  const me = { ...first }, g = lit(me);
  for (let i = 0; i < 200; i++) g.update(0.05, me, next, line, water, face);
  assert.ok(g.running && g.lit === 1 && gap(g, me) > 6 && gap(g, me) < RUN.ahead + 0.5, `waits ${gap(g, me).toFixed(1)} m ahead`);
  const away = { x: first.x, z: first.z - 40 };
  for (let i = 0; i < 60; i++) g.update(0.05, away, next, line, water, face);
  assert.ok(!g.running && gap(g, water(next)) < 1e-6 && g.lit > 0.9, "it is up by the next, where it belongs");
});

test("with nothing more to gather it goes out; a change of mind on the way turns it round", () => {
  const me = { ...first }, g = lit(me);
  for (let i = 0; i < 30; i++) g.update(0.05, me, next, line, water, face);
  const x = g.along;
  for (let i = 0; i < 200; i++) g.update(0.05, me, first, line, water, face);
  assert.ok(x > 12 && !g.running && gap(g, water(first)) < 1e-6, "back where they stand");
  for (let i = 0; i < 20; i++) g.update(0.05, me, null, line, water, face);
  assert.deepEqual([g.on, g.lit, g.running], [false, 0, false]);
});

test("it burns low by what is to come back, and is up at once with a ring when it does", () => {
  const me = { ...first }, g = lit(me);
  let rings = 0;
  const go = (waits: boolean) => g.update(0.05, me, first, line, water, face, () => rings++, waits);
  for (let i = 0; i < 200; i++) go(true);
  assert.deepEqual([g.full, g.lit], [RUN.low, 1]);
  assert.equal(rings, 4, "a slow ring now and then in 10 s");
  go(false);
  assert.ok(g.full >= 0.8);
  assert.equal(rings, 5);
  for (let i = 0; i < 200; i++) go(false);
  assert.deepEqual([g.full, rings], [1, 5]);
});
