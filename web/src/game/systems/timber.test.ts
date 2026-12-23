import assert from "node:assert/strict";
import { test } from "node:test";
import { FALL_SECONDS, fallAngle } from "../woodcutting.ts";
import { Colliders } from "../world/collide.ts";
import { CROWN, CUSHION, FallingTree, LOG_HALF, LOG_R, LogPile, STUMP_R, STUMP_TOP, TRUNK, clearFall, newLog, trunkRadius, type Ground, type LogBody } from "./timber.ts";

const LANDS: Record<string, Ground> = {
  flat: () => 2,
  "uphill": (x) => 2 + x * 0.25,
  "downhill": (x) => 2 - x * 0.25,
  "a side slope": (_, z) => 2 + z * 0.3,
  "broken ground": (x, z) => 2 + Math.sin(x * 1.1) * 0.22 + Math.cos(z * 1.4) * 0.18,
};
const fell = (ground: Ground, size = 1, fps = 60, side = 1, fx = 1, fz = 0) => {
  const t = new FallingTree({ x: 0, y: ground(0, 0), z: 0, size, fx, fz, side }, ground, fallAngle, FALL_SECONDS);
  let s = 0, crown = 0;
  while (s < 6) { t.update(1 / fps); s += 1 / fps; if (!crown && t.crownHit) crown = s; }
  return { t, crown };
};
const along = (t: FallingTree, p: number) => { const u = p / CROWN; return { x: t.a.x + (t.b.x - t.a.x) * u, y: t.a.y + (t.b.y - t.a.y) * u, z: t.a.z + (t.b.z - t.a.z) * u }; };

for (const [name, ground] of Object.entries(LANDS)) for (const size of [1, 1.5, 1.9]) test(`timber: a tree of size ${size} comes to rest on ${name}`, () => {
  const { t, crown } = fell(ground, size);
  assert.ok(crown > 1 && crown < 2.3, `the crown lands at ${crown.toFixed(2)} s`);
  assert.ok(t.asleep, "it stops");
  assert.ok(t.buttHit > 0, "its butt drops off the stump");
  assert.ok(Math.abs(Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y, t.b.z - t.a.z) - CROWN * size) < 0.03 * size, "the trunk keeps its length");
  for (let p = 0; p <= TRUNK; p += 0.2) {
    const q = along(t, p), deep = ground(q.x, q.z) + trunkRadius(p) * size - q.y;
    assert.ok(deep < 0.1 * size, `the trunk is ${deep.toFixed(2)} m into the ground at ${p.toFixed(1)}`);
    if (Math.hypot(q.x, q.z) < STUMP_R * size) assert.ok(q.y > ground(0, 0) + STUMP_TOP * size, "it does not lie through its stump");
  }
  const give = t.b.y - ground(t.b.x, t.b.z);
  assert.ok(give > CUSHION * size * 0.3 && give < CUSHION * size * 1.25, `the crown rests at ${give.toFixed(2)}`);
  const was = JSON.stringify([t.a, t.b, t.roll]);
  for (let i = 0; i < 300; i++) t.update(1 / 60);
  assert.equal(JSON.stringify([t.a, t.b, t.roll]), was, "and does not stir again");
});

test("timber: the last of the settling is gentle, not a stop in mid-swing", () => {
  for (const ground of Object.values(LANDS)) {
    const t = new FallingTree({ x: 0, y: ground(0, 0), z: 0, size: 1, fx: 1, fz: 0, side: 1 }, ground, fallAngle, FALL_SECONDS);
    let last = 0;
    for (let i = 0; i < 900 && !t.asleep; i++) {
      const { x, y, z } = t.b, r = t.roll;
      t.update(1 / 60);
      if (!t.asleep) last = Math.max(Math.hypot(t.b.x - x, t.b.y - y, t.b.z - z), Math.abs(t.roll - r));
    }
    assert.ok(last < 0.006, `still moving ${last.toFixed(4)} a frame when it stopped`);
  }
});

test("timber: the same tree lies in the same place at 20, 30, 60 and 144 frames a second", () => {
  const at = [20, 30, 60, 144].map((fps) => fell(LANDS["broken ground"], 1.5, fps).t);
  for (const t of at) assert.ok(Math.hypot(t.a.x - at[2].a.x, t.a.y - at[2].a.y, t.a.z - at[2].a.z) < 1e-6);
});

test("timber: whichever way it falls, a tree never jumps, and never climbs back on its stump", () => {
  const lands: Ground[] = [LANDS.flat, LANDS["broken ground"], ...[0.15, 0.2, 0.3, 0.4].map((k): Ground => (x) => 2 + x * k)];
  for (const [g, ground] of lands.entries()) for (const size of [1, 1.5, 1.9]) for (let way = 0; way < 24; way++) for (const side of [1, -1]) {
    const k = (way / 24) * Math.PI * 2, t = new FallingTree({ x: 0, y: ground(0, 0), z: 0, size, fx: Math.cos(k), fz: Math.sin(k), side }, ground, fallAngle, FALL_SECONDS);
    let rise = 0, slip = 0;
    for (let i = 0; i < 600 && !t.asleep; i++) {
      const { x, y, z } = t.a;
      t.update(1 / 120);
      rise = Math.max(rise, t.a.y - y); slip = Math.max(slip, Math.hypot(t.a.x - x, t.a.z - z));
    }
    const what = `land ${g}, size ${size}, way ${way}, side ${side}`;
    assert.ok(t.asleep, `${what}: it stops`);
    assert.ok(rise < 0.06 * size && slip < 0.06 * size, `${what}: the butt jumps ${rise.toFixed(2)} up, ${slip.toFixed(2)} along`);
  }
});

test("timber: on a side slope the tree rolls to the low side", () => {
  const { t } = fell(LANDS["a side slope"]);
  assert.ok((t.a.z + t.b.z) / 2 < -0.05, `it lies ${((t.a.z + t.b.z) / 2).toFixed(2)} m to the side`);
});

test("timber: the fall turns aside from a wall and otherwise goes straight away from the axe", () => {
  const wall = (x: number, z: number, r: number) => (x > 2 - r && Math.abs(z) < 2 ? { x: 2 - r, z } : { x, z });
  assert.deepEqual(clearFall(0, 0, 1, 1, 0), [1, 0]);
  assert.deepEqual(clearFall(0, 0, 1, 1, 0, (x, z) => ({ x, z })), [1, 0]);
  const [x, z] = clearFall(0, 0, 1, 1, 0, wall);
  assert.ok(Math.abs(z) > 0.6 && x > -0.2, `went ${x.toFixed(2)}, ${z.toFixed(2)}`);
});

test("timber: a trunk does not come down through a thin wall, wherever along it the wall stands", () => {
  for (const size of [1, 1.5, 1.9]) for (let at = 1.2; at < 5.5; at += 0.07) {
    const col = new Colliders();
    col.box(at * size, 0, 0.17, 2.5);
    const [x, z] = clearFall(0, 0, size, 1, 0, (px, pz, r) => col.resolve(px, pz, r));
    const across = (at * size) / Math.max(x, 1e-6) * z;
    assert.ok(Math.abs(across) > 1.2, `size ${size}, wall at ${(at * size).toFixed(2)} m: it goes through`);
  }
});

const settle = (logs: LogBody[], ground: Ground, fps = 60, seconds = 5, solid?: ConstructorParameters<typeof LogPile>[1]) => {
  const pile = new LogPile(ground, solid);
  for (let s = 0; s < seconds; s += 1 / fps) pile.update(1 / fps, logs, []);
  return pile;
};
const thrown = (i = 0, size = 1) => newLog(0.1 * i, 3.2 + i * 0.3, 0, 1.6 - i * 0.4, 2.4, i % 2 ? -1 : 1, i * 0.9, 1.6, size);

for (const [name, ground] of Object.entries(LANDS)) test(`timber: a log lies still on ${name}, touching it and not in it`, () => {
  const l = thrown();
  const pile = settle([l], ground);
  assert.ok(l.asleep, "it stops");
  for (const e of [-1, 0, 1]) {
    const x = l.x + Math.cos(l.yaw) * Math.cos(l.pitch) * LOG_HALF * e, z = l.z - Math.sin(l.yaw) * Math.cos(l.pitch) * LOG_HALF * e, y = l.y + Math.sin(l.pitch) * LOG_HALF * e;
    const gap = y - LOG_R - ground(x, z);
    assert.ok(gap > -0.05 && gap < 0.07, `end ${e} is ${gap.toFixed(3)} off the ground`);
  }
  const was = JSON.stringify(l);
  for (let i = 0; i < 300; i++) pile.update(1 / 60, [l], []);
  assert.equal(JSON.stringify(l), was);
});

test("timber: a log turns exactly as far as it travels, and runs further down a hill than on the flat", () => {
  const run = (ground: Ground) => { const l = newLog(0, ground(0, 0) + LOG_R, 0, 0, 0, 1.4, 0, 0, 1); settle([l], ground); return l; };
  const flat = run(() => 2), hill = run((_, z) => 2 - z * 0.25);
  assert.ok(flat.z > 0.3 && hill.z > flat.z * 1.5, `flat ${flat.z.toFixed(2)}, hill ${hill.z.toFixed(2)}`);
  const l = newLog(0, 2 + LOG_R, 0, 0, 0, 1.4, 0, 0, 1), pile = new LogPile(() => 2);
  for (let i = 0; i < 12; i++) pile.update(1 / 60, [l], []);
  const z = l.z, roll = l.roll;
  for (let i = 0; i < 12; i++) pile.update(1 / 60, [l], []);
  assert.ok(l.z - z > 0.1 && Math.abs((l.roll - roll) * LOG_R - (l.z - z)) < 0.02, "it rolls without skidding");
});

test("timber: six logs dropped on one spot end apart and at rest", () => {
  const logs = Array.from({ length: 6 }, (_, i) => thrown(i, i % 2 ? 1.25 : 1));
  settle(logs, () => 2, 30, 6);
  assert.ok(logs.every((l) => l.asleep));
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
    const p = logs[a], q = logs[b];
    let least = Infinity;
    for (let i = -1; i <= 1; i += 0.25) for (let j = -1; j <= 1; j += 0.25) {
      const s = i * LOG_HALF * p.size, t = j * LOG_HALF * q.size;
      least = Math.min(least, Math.hypot(p.x + Math.cos(p.yaw) * s - q.x - Math.cos(q.yaw) * t, p.y - q.y, p.z - Math.sin(p.yaw) * s - q.z + Math.sin(q.yaw) * t));
    }
    assert.ok(least > LOG_R * (p.size + q.size) * 0.6, `logs ${a} and ${b} are ${least.toFixed(2)} apart`);
  }
});

test("timber: walking into a resting log rolls it, and a wall stops it", () => {
  const l = newLog(0, 2 + LOG_R, 0, 0, 0, 0, 0, 0, 1);
  const pile = settle([l], () => 2, 60, 1);
  assert.ok(l.asleep);
  pile.update(1 / 60, [l], [], { x: 0, y: 2, z: -0.3 });
  assert.ok(!l.asleep);
  for (let i = 0; i < 300; i++) pile.update(1 / 60, [l], []);
  assert.ok(l.z > 0.3 && l.asleep, `rolled ${l.z.toFixed(2)}`);
  const m = newLog(0, 2 + LOG_R, 0, 0, 0, 3, 0, 0, 1);
  settle([m], () => 2, 60, 5, (x, z, r) => ({ x, z: Math.min(z, 0.8 - r) }));
  assert.ok(m.z < 0.8 && m.asleep);
});
