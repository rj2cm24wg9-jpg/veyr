import assert from "node:assert/strict";
import { test } from "node:test";
import { FALL_SECONDS, fallAngle } from "../woodcutting.ts";
import { Colliders } from "../world/collide.ts";
import { CROWN, CUSHION, FallingTree, LOG_HALF, LOG_R, LogPile, STUMP_R, STUMP_TOP, TRUNK, clearFall, newLog, trunkRadius, type Ground, type LogBody, type Solid } from "./timber.ts";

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

/** The two ends of a log's core, `f` of its half length out. */
const tips = (l: LogBody, f: number) => [-1, 1].map((e) => {
  const h = LOG_HALF * l.size * f * e, c = Math.cos(l.pitch);
  return { x: l.x + Math.cos(l.yaw) * c * h, y: l.y + Math.sin(l.pitch) * h, z: l.z - Math.sin(l.yaw) * c * h };
});
type P = { x: number; y: number; z: number };
const apart = ([a, b]: P[], [c, d]: P[]) => {
  let least = Infinity;
  const vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z, vv = vx * vx + vy * vy + vz * vz;
  for (let i = 0; i <= 20; i++) {
    const x = a.x + (b.x - a.x) * i / 20 - c.x, y = a.y + (b.y - a.y) * i / 20 - c.y, z = a.z + (b.z - a.z) * i / 20 - c.z;
    const t = Math.min(1, Math.max(0, (x * vx + y * vy + z * vz) / vv));
    least = Math.min(least, Math.hypot(x - vx * t, y - vy * t, z - vz * t));
  }
  return least;
};
/** Six logs thrown one after another on one spot, the way cuts throw them, with or without a trunk coming down there. */
function heap(ground: Ground, seed: number, trunk: boolean) {
  let r = seed * 7919 + 1;
  const any = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pile = new LogPile(ground), logs: LogBody[] = [], size = [1, 1.5, 1.9][seed % 3];
  const trees = trunk ? [new FallingTree({ x: -1.2, y: ground(-1.2, 0), z: 0, size, fx: 1, fz: 0, side: 1 }, ground, fallAngle, FALL_SECONDS)] : [];
  for (let f = 0; f < 480; f++) {
    if (logs.length < 6 && f >= logs.length * 20) logs.push(newLog(any() * 0.1, ground(0, 0) + 0.85 + any() * 0.4, any() * 0.1, 0.7 + any() * 0.6, 2.4, 0.7 + any() * 0.6, any() * 6.3, 1.6, logs.length % 3 ? 1 : 1.25));
    for (const t of trees) t.update(1 / 60);
    pile.update(1 / 60, [...logs], trees);
  }
  return { pile, logs, trees };
}

for (const [name, ground] of [...Object.entries(LANDS), ["a steep bank", (x: number) => 2 + x * 0.4] as [string, Ground]]) test(`timber: logs heaped on ${name} lie across each other, still, and not in each other`, () => {
  let raised = 0;
  for (let seed = 0; seed < 12; seed++) for (const trunk of [false, true]) {
    const { pile, logs, trees } = heap(ground, seed, trunk), what = `heap ${seed}${trunk ? " with a trunk" : ""}`;
    assert.ok(logs.every((l) => l.asleep), `${what} comes to rest`);
    for (const [i, l] of logs.entries()) {
      const r = LOG_R * l.size;
      for (const e of tips(l, 1)) assert.ok(e.y - r - ground(e.x, e.z) > -0.02, `${what}: log ${i} is in the ground`);
      if (l.y - ground(l.x, l.z) > r * 1.8) raised++;
      for (const o of logs.slice(i + 1)) assert.ok(apart(tips(l, 0.8), tips(o, 0.8)) > r + LOG_R * o.size - 0.012, `${what}: two logs overlap`);
      for (const t of trees) assert.ok(apart(tips(l, 0.8), [along(t, 0), along(t, TRUNK)]) > r + trunkRadius(TRUNK) * t.at.size - 0.012, `${what}: a log is in the trunk`);
    }
    const was = JSON.stringify(logs);
    for (let i = 0; i < 120; i++) pile.update(1 / 60, [...logs], trees);
    assert.equal(JSON.stringify(logs), was, `${what} does not stir again`);
  }
  assert.ok(raised > 0, "some lie on others");
});

test("timber: take the bottom log away and what lay on it comes down", () => {
  let fell = 0;
  for (let seed = 0; seed < 12; seed++) {
    const { pile, logs } = heap(() => 2, seed, false), top = logs.findIndex((l) => l.y > 2 + LOG_R * l.size * 1.8);
    if (top < 0) continue;
    const l = logs[top], was = l.y;
    for (let i = 0; i < 240; i++) pile.update(1 / 60, [l], []);
    assert.ok(l.asleep && l.y < was - 0.03 && Math.abs(l.y - 2 - LOG_R * l.size) < 0.01, `left at ${(l.y - 2).toFixed(2)}`);
    fell++;
  }
  assert.ok(fell > 2);
});

test("timber: a second trunk comes to rest across the first, and down when the first has gone", () => {
  let crossed = 0;
  for (const ground of [LANDS.flat, LANDS["a side slope"], LANDS["broken ground"]]) for (const z of [-3, -4.5, -6]) for (const size of [1, 1.5]) {
    const live: FallingTree[] = [], add = (x: number, tz: number, s: number, fx: number, fz: number) => {
      const t = new FallingTree({ x, y: ground(x, tz), z: tz, size: s, fx, fz, side: 1 }, ground, fallAngle, FALL_SECONDS, () => live);
      live.push(t); return t;
    };
    const first = add(0, 0, 1, 1, 0);
    for (let i = 0; i < 240; i++) first.update(1 / 60);
    const lay = JSON.stringify([first.a, first.b]), second = add(2.6, z, size, 0, 1);
    let jump = 0;
    for (let i = 0; i < 300; i++) { const a = second.a.y, b = second.b.y; second.update(1 / 60); jump = Math.max(jump, second.a.y - a, second.b.y - b); }
    assert.ok(second.asleep && jump < 0.2, `it stops, and is not thrown up (${jump.toFixed(2)})`);
    assert.equal(JSON.stringify([first.a, first.b]), lay, "the first is not disturbed");
    const gap = apart([along(second, 0), along(second, TRUNK)], [along(first, 0), along(first, TRUNK)]);
    assert.ok(gap > trunkRadius(TRUNK) * (1 + size) - 0.02, `${gap.toFixed(3)} between them`);
    if (gap > 0.4 * (1 + size)) continue; // it missed
    crossed++;
    const high = second.b.y + second.a.y;
    live.shift();
    for (let i = 0; i < 300; i++) second.update(1 / 60);
    assert.ok(second.asleep && second.b.y + second.a.y <= high + 0.01);
  }
  assert.ok(crossed > 5, `${crossed} crossed`);
});

for (const [name, ground] of Object.entries(LANDS)) test(`timber: the three logs of one tree, thrown alike on ${name}, end in one heap`, () => {
  let met = 0, up = 0;
  for (let turn = 0; turn < 12; turn++) {
    const c = Math.cos(turn * 0.52), s = Math.sin(turn * 0.52), pile = new LogPile(ground), logs: LogBody[] = [];
    for (let f = 0; f < 300; f++) {
      if (logs.length < 3 && f >= logs.length * 54) logs.push(newLog(c * 0.29, ground(0, 0) + 0.85, s * 0.29, c * 1.98, 2.4, s * 1.98, Math.atan2(c, s) + 0.25, 1.6, 1));
      pile.update(1 / 60, [...logs], []);
    }
    assert.ok(logs.every((l) => l.asleep), "at rest");
    const near = logs.filter((l) => logs.some((o) => o !== l && apart(tips(l, 0.8), tips(o, 0.8)) < 2 * LOG_R + 0.03)).length;
    if (near === 3) met++;
    if (logs.some((l) => l.y - ground(l.x, l.z) > LOG_R * 1.4)) up++;
  }
  assert.ok(met >= 9, `all three met in ${met} of 12`);
  if (name === "flat") assert.equal(up, 12, "and one lies up on the others");
});

test("timber: as a log dwindles away what lay on it settles with it, and nothing hangs", () => {
  let tried = 0;
  for (let seed = 0; seed < 12; seed++) {
    const { pile, logs } = heap(() => 2, seed, false), top = logs.findIndex((l) => l.y > 2 + LOG_R * l.size * 1.8);
    if (top < 0) continue;
    tried++;
    const l = logs[top];
    let drop = 0;
    for (let i = 1; i <= 60; i++) {
      for (const o of logs) if (o !== l) o.fade = 1 - i / 60;
      const was = l.y;
      pile.update(1 / 60, [...logs], []);
      drop = Math.max(drop, was - l.y);
    }
    assert.ok(l.y - 2 - LOG_R * l.size < 0.05, `left ${(l.y - 2).toFixed(2)} up`);
    assert.ok(drop < 0.05, `it sinks and does not drop: ${drop.toFixed(3)} in a frame`);
  }
  assert.ok(tried > 2);
});

test("timber: a log that comes down on its end topples", () => {
  for (const ground of Object.values(LANDS)) for (let turn = 0; turn < 8; turn++) {
    const l = newLog(0, ground(0, 0) + 0.9, 0, 0.2, 0, 0, turn, 0, 1.25), pile = new LogPile(ground), mid = l.y, k = LOG_HALF * 1.25 / Math.sqrt(3);
    for (const [e, s] of [[l.a, 1], [l.b, -1]] as const) { e.x = s * k * 0.12; e.z = 0; e.y = mid + s * k * 0.99; }
    for (let i = 0; i < 360; i++) pile.update(1 / 60, [l], []);
    assert.ok(l.asleep && Math.abs(l.pitch) < 0.6, `left standing at ${l.pitch.toFixed(2)}`);
  }
});

test("timber: a log leaves the tree it was cut from at the speed it was thrown, and is still stopped by a wall", () => {
  const solid: Solid = (x, z, r) => { const d = Math.hypot(x, z), out = 0.4 + r; return d < out && d > 1e-4 ? { x: x / d * out, z: z / d * out } : { x: Math.min(x, 1.5 - r), z }; };
  const l = newLog(0.29, 2.85, 0, 2, 2.4, 0, Math.PI / 2, 1.6, 1), pile = new LogPile(() => 2, solid);
  for (let i = 0; i < 240; i++) {
    const was = l.x;
    pile.update(1 / 60, [l], []);
    if (i && i < 18) assert.ok(Math.abs((l.x - was) * 60 - 2) < 0.1, `${((l.x - was) * 60).toFixed(2)} m/s`);
    assert.ok(l.x < 1.5);
  }
});
