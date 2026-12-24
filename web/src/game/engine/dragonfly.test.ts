import assert from "node:assert/strict";
import { test } from "node:test";
import { DART, Dragonfly, type Perch, reedTip } from "./dragonfly.ts";
import { flyAt, type Haunt } from "./riverlife.ts";

const home: Haunt = { x: 40, y: 0, z: 0, ux: -1, uz: 0, bank: 3.3, seed: 104 };
const reed = { x: 41, y: -0.3, z: 3.2, tall: 1.5, yaw: 0, seed: 0.4, head: true };
const perches: Perch[] = [{ x: 41, y: -0.3, z: 3.2, reed }, { x: 38, y: 0.14, z: 2.6 }];
const air = { x: 0, y: 0, z: 0, yaw: 0, dips: -1 };
const run = (d: Dragonfly, from: number, to: number, fps: number, bodies: { x: number; z: number }[], each: (t: number) => void = () => {}) => {
  for (let i = 0; i <= Math.round((to - from) * fps); i++) {
    const t = from + i / fps;
    d.update(t, 1 / fps, flyAt(home, t, air), bodies, t, 0, () => true);
    each(t);
  }
};

test("it hovers over its water, and settles still on a bulrush or a stone, never under the face", () => {
  const d = new Dragonfly(home, perches), sat = new Set<number>();
  let still = 0, up = 0, n = 0;
  const tip = { x: 0, y: 0, z: 0 };
  run(d, 100, 400, 60, [], (t) => {
    n++;
    assert.ok(d.now.y > 0);
    if (d.now.still < 0.95) { up++; return; }
    still++;
    reedTip(reed, t, 0, tip);
    const on = [Math.hypot(d.now.x - tip.x, d.now.y - tip.y, d.now.z - tip.z), Math.hypot(d.now.x - 38, d.now.z - 2.6)];
    assert.ok(Math.min(...on) < 0.16, `sits on something, and sways with it (${Math.min(...on).toFixed(2)})`);
    sat.add(on[0] < on[1] ? 0 : 1);
  });
  assert.ok(still / n > 0.2 && still / n < 0.5 && up / n > 0.4, `${((still / n) * 100).toFixed(0)}% settled`);
  assert.equal(sat.size, 2);
});

test("two players see the same one, whenever each came", () => {
  const a = new Dragonfly(home, perches), b = new Dragonfly(home, perches), at: number[][] = [];
  run(a, 0, 90, 60, [], (t) => { if (t >= 60 && Math.abs(t * 2 - Math.round(t * 2)) < 1e-6) at.push([a.now.x, a.now.y, a.now.z]); });
  let i = 0, far = 0;
  run(b, 50, 90, 20, [], (t) => { if (t >= 60 && Math.abs(t * 2 - Math.round(t * 2)) < 1e-6) { const p = at[i++]; far += Math.hypot(b.now.x - p[0], b.now.y - p[1], b.now.z - p[2]) < 0.35 ? 0 : 1; } });
  assert.equal(i, at.length);
  assert.ok(far / i < 0.1, `${far} of ${i} apart (caught in the middle of a dart)`);
});

test("a wader sends it off along the stream; it keeps away while they stay, then comes back and settles", () => {
  const d = new Dragonfly(home, perches);
  run(d, 0, 60, 60, []);
  let t0 = 60;
  while (d.now.still < 0.95) { run(d, t0, t0 + 0.5, 60, []); t0 += 0.5; }
  const who = [{ x: d.now.x + 1, z: d.now.z }], was = { ...d.now };
  let offs = 0, p = { ...d.now };
  run(d, t0, t0 + 6, 60, who, (t) => {
    if (d.now.off) offs++;
    assert.ok(Math.hypot(d.now.x - p.x, d.now.y - p.y, d.now.z - p.z) <= DART.speed / 60 + 1e-6, "darts, does not jump");
    p = { ...d.now };
    if (t > t0 + 1) assert.ok(Math.hypot(d.now.x - who[0].x, d.now.z - who[0].z) > 2.4 && d.now.still < 0.05);
  });
  assert.equal(offs, 1);
  assert.ok(Math.abs(d.now.x - was.x) > 2 && Math.abs(d.now.z - home.z) < 2, "up the stream, over the water");
  let settled = 0;
  run(d, t0 + 6, t0 + 13, 60, [], (t) => { if (!settled && d.now.still > 0.95) settled = t - t0 - 6; });
  assert.ok(settled > 1 && settled < 5, `settled again after ${settled.toFixed(1)} s`);
});
