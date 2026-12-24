import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Dragonfly } from "./dragonfly.ts";
import { Ford } from "./ford.ts";
import { drawnGround, FordShoal, Frog, FROG, FROGS, POOL, skimming, WARY } from "./fordshoal.ts";
import { type Course, River, stations } from "./river.ts";
import { haunts, RiverLife, type Scene } from "./riverlife.ts";

const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 61 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, ditch), ford = new Ford(line[30], 3.5);
const shoal = () => new FordShoal(ford, line, 30, ditch);
type Who = { x: number; z: number };
type Mark = { x: number; z: number; cue?: string; t: number };
const run = (s: FordShoal, from: number, secs: number, who: Who[], each: (t: number) => void = () => {}, fps = 60) => {
  const marks: Mark[] = [];
  for (let i = 1; i <= secs * fps; i++) { const t = i / fps; each(t); s.update(from + t, 1 / fps, who, (x, z, cue) => marks.push({ x, z, cue, t })); }
  return marks;
};
const nearest = (s: FordShoal, b: Who) => Math.min(...s.fish.map((f) => Math.hypot(f.x - b.x, f.z - b.z)));

test("left alone it keeps to the pool below the stones, alike for everybody whenever they came", () => {
  const a = shoal(), b = shoal(), ra = run(a, 500, 60, []), rb = run(b, 530, 30, [], undefined, 20);
  a.fish.forEach((f, i) => assert.ok(Math.hypot(f.x - b.fish[i].x, f.y - b.fish[i].y, f.z - b.fish[i].z) < 0.02 && Math.abs(f.yaw - b.fish[i].yaw) < 0.05));
  assert.ok(Math.abs(a.at.x - 30 - POOL.mid) < 1.2 && a.haste === 0);
  assert.ok(ra.length >= 6 && ra.length <= 12, `${ra.length} rises in a minute`);
  assert.ok(Math.abs(ra.filter((m) => m.t > 31).length - rb.filter((m) => m.t > 1).length) <= 0);
  assert.ok([...ra, ...rb].every((m) => !m.cue));
});

test("it bursts apart round a wader, to either side, with one swirl, and never leaves its water", () => {
  const s = shoal(), who = { x: 33, z: -5 };
  run(s, 0, 2, []);
  const was = s.fish.map((f) => ({ ...f }));
  let most = 0, left = 0, right = 0;
  const marks = run(s, 2, 5, [who], () => {
    who.z += 0.035;
    most = Math.max(most, s.haste);
    left = Math.max(left, s.fish.filter((f) => f.x < who.x - 0.5).length);
    right = Math.max(right, s.fish.filter((f) => f.x > who.x + 0.5).length);
    s.fish.forEach((f, i) => {
      assert.ok(Math.hypot(f.x - was[i].x, f.z - was[i].z) < 0.14, "swims, and does not jump");
      assert.ok(f.x > 30 + POOL.from - 0.01 && f.x < 30 + POOL.to + 0.01 && f.y - ditch(f.x, f.z) > 0.15 && f.y < -0.02, "in the water");
      Object.assign(was[i], f);
    });
  });
  assert.ok(most > 0.4, `${most}`);
  assert.ok(left >= 3 && right >= 3, `${left} one way and ${right} the other`);
  assert.equal(marks.filter((m) => m.cue === "dart").length, 1);
  run(s, 7, 14, []);
  assert.ok(Math.abs(s.at.x - 30 - POOL.mid) < 1.3 && s.haste < 0.05, "and it closes up when they have gone");
});

test("to somebody who stands still it comes back, gathers at their feet and rises there; a step sends it off", () => {
  const who = { x: 30, z: 0.2 }, s = shoal();
  run(s, 100, 2, [who]);
  assert.ok(nearest(s, who) > 1.5, "not at first");
  const calls = run(s, 102, 24, [who]);
  assert.equal(s.gathered, 1);
  assert.ok(nearest(s, who) > WARY.still * 0.8 && nearest(s, who) < 1.7, `${nearest(s, who)}`);
  assert.ok(Math.hypot(s.at.x - who.x, s.at.z - who.z) < 2.3);
  const late = calls.filter((m) => m.t > 12 && !m.cue);
  assert.ok(late.length >= 3 && late.every((m) => Math.hypot(m.x - who.x, m.z - who.z) < 3.4), `${late.length} rises by them`);
  const off = run(s, 126, 1.2, [who], () => { who.x += 0.02; });
  assert.ok(off.some((m) => m.cue === "dart"));
  assert.equal(s.gathered, 0);
});

test("whoever walks over by the stones sends it off, wherever in its pool it has drifted to", () => {
  for (const fps of [60, 5]) for (let n = 0; n < 60; n++) {
    const s = shoal(), who = { x: 30, z: -9 };
    run(s, 1000 + n * 7.3, 6, [who], undefined, fps);
    const marks = run(s, 1006 + n * 7.3, 5, [who], (t) => { who.z = -9 + t * 3.2; }, fps);
    assert.equal(marks.filter((m) => m.cue).length, 1, `start ${n} at ${fps} a second`);
  }
});

test("two who saw it burst see it whole again in the same place, though one screen is slow", () => {
  const after = (fps: number) => {
    const s = shoal(), who = { x: 30, z: -9 };
    run(s, 500, 6, [who], (t) => { who.z = -9 + t * 3; }, fps);
    run(s, 506, 8, [{ x: 0, z: 40 }], undefined, fps);
    return s.fish;
  };
  const a = after(60), b = after(5);
  a.forEach((f, i) => assert.ok(Math.hypot(f.x - b[i].x, f.z - b[i].z) < 0.1, `${i}`));
});

test("somebody on the bank or standing far off is nothing to it", () => {
  const s = shoal();
  run(s, 0, 20, [{ x: 45, z: 0 }, { x: 33, z: 7 }]);
  assert.equal(s.gathered, 0);
  assert.ok(Math.abs(s.at.x - 30 - POOL.mid) < 1.2);
});

test("it is as quick off the mark on a slow screen as on a fast one", () => {
  const flight = (fps: number) => {
    const s = shoal(), who = { x: 30, z: -5 };
    run(s, 0, 2, [], undefined, fps);
    let most = 0;
    const marks = run(s, 2, 3, [who], (t) => { who.z = -5 + t * 2; most = Math.max(most, s.haste); }, fps);
    return { most, dart: marks.find((m) => m.cue)?.t ?? 99 };
  };
  const fast = flight(60), slow = flight(3);
  assert.ok(fast.most > 0.4 && slow.most > 0.4, `${fast.most} and ${slow.most}`);
  assert.ok(Math.abs(fast.dart - slow.dart) < 0.5, `${fast.dart} s and ${slow.dart} s`);
});

test("a slow screen or a crowd does it no harm", () => {
  const s = shoal(), who = Array.from({ length: 6 }, (_, i) => ({ x: 31 + i, z: i % 2 ? 1 : -1 }));
  run(s, 0, 20, who, (t) => who.forEach((w, i) => { w.x = 31 + i + Math.sin(t + i); }), 4);
  for (const f of s.fish) assert.ok(Number.isFinite(f.x + f.y + f.z + f.yaw) && Math.abs(f.z) < 2.2);
});

const frogs = () => { const s = shoal(); return { s, all: Array.from({ length: FROGS }, (_, n) => new Frog(s, n, ditch)) }; };
/** Runs one frog, with stillness as the shoal reckons it. */
const live = (s: FordShoal, f: Frog, from: number, secs: number, who: Who[], each: (t: number) => void = () => {}, fps = 60) => {
  const marks: { into: boolean; t: number; x: number; z: number }[] = [];
  for (let i = 1; i <= secs * fps; i++) { const t = i / fps; each(t); s.update(from + t, 1 / fps, who, () => {}); f.update(from + t, 1 / fps, who, (b) => s.stillness(b), (x, z, into) => marks.push({ into, t, x, z })); }
  return marks;
};

test("frogs sit up on the drawn ground by the water, in the open above the stones, on both banks, facing it", () => {
  const { all } = frogs();
  assert.deepEqual([...new Set(all.map((f) => Math.sign(f.seat.z)))].sort(), [-1, 1]);
  for (const f of all) {
    assert.ok(Math.abs(f.seat.y - drawnGround(ditch, f.seat.x, f.seat.z)) < 1e-9);
    assert.ok(f.seat.y > ford.face + 0.1 && f.seat.y < ford.face + 0.25 && f.seat.x < 30 - 2, `${f.seat.y}`);
    assert.ok(Math.cos(f.now.yaw) * -Math.sign(f.seat.z) > 0.9);
  }
});

test("a frog plops in once when somebody comes, hides, and climbs back when they stand still; a step sends it in again", () => {
  const { s, all: [f] } = frogs(), who = { x: f.seat.x - 1, z: f.seat.z - 5 };
  assert.equal(live(s, f, 0, 3, [who]).length, 0);
  const state = (): string => f.state;
  assert.equal(state(), "sits");
  let was = { ...f.now }, high = 0;
  const near = live(s, f, 3, 4, [who], () => {
    if (Math.hypot(who.x - f.seat.x, who.z - f.seat.z) > 2) who.z += 0.03;
    assert.ok(Math.hypot(f.now.x - was.x, f.now.y - was.y, f.now.z - was.z) < 0.12, "no jumps");
    was = { ...f.now };
    high = Math.max(high, f.now.y - f.seat.y);
  });
  assert.deepEqual(near.map((m) => m.into), [true]);
  assert.ok(ditch(near[0].x, near[0].z) < ford.face - 0.1, "into water");
  assert.ok(high > 0.2, "a leap");
  assert.ok(state() === "down" && f.now.size === 0, "out of sight");
  assert.ok(Math.hypot(who.x - f.seat.x, who.z - f.seat.z) < FROG.moving);
  const back = live(s, f, 7, 14, [who]);
  assert.deepEqual(back.map((m) => m.into), [false]);
  assert.ok(state() === "sits" && Math.hypot(f.now.x - f.seat.x, f.now.y - f.seat.y, f.now.z - f.seat.z) < 1e-9);
  const again = live(s, f, 21, 2, [who], () => { who.x += 0.01; });
  assert.deepEqual(again.map((m) => m.into), [true]);
});

test("frogs left alone are alike for everybody, and quick on a slow screen", () => {
  const a = frogs(), b = frogs();
  live(a.s, a.all[1], 0, 60, []);
  live(b.s, b.all[1], 40, 20, [], undefined, 15);
  assert.ok(Math.abs(a.all[1].now.yaw - b.all[1].now.yaw) < 0.05);
  const who = { x: b.all[0].seat.x, z: b.all[0].seat.z - 1.5 };
  assert.equal(live(b.s, b.all[0], 60, 2, [who], undefined, 3).length, 1);
});

test("dragonflies skim the pool, touch it at the turns, and keep clear of the stones and banks", () => {
  const h = { x: 33.4, y: 0, z: 0, ux: -1, uz: 0, bank: 0, seed: 61 }, f = { x: 0, y: 0, z: 0, yaw: 0, dips: -1 }, touched = new Set<number>();
  let low = 0, n = 0;
  for (let t = 0; t < 60; t += 1 / 30, n++) {
    skimming(h, t, f);
    assert.ok(f.y > 0 && f.y < 0.4 && f.x > 30 + POOL.from && Math.abs(f.z) < 1.3);
    if (f.y < 0.15) low++;
    if (f.dips >= 0) touched.add(f.dips);
  }
  assert.ok(touched.size > 12 && touched.size < 40, `${touched.size}`);
  assert.ok(low / n > 0.1 && low / n < 0.6);
  const d = new Dragonfly(h, []), who = { x: 33, z: -8 };
  let off = 0, away = 0;
  for (let t = 100; t < 106; t += 1 / 60) { if (t > 102 && who.z < -1) who.z += 0.06; if (d.update(t, 1 / 60, skimming(h, t, f), [who], t, 0, () => true).off) off++; away = Math.max(away, d.now.y); }
  assert.ok(off === 1 && away > 1, "up and off when somebody comes");
});

test("in the river's one mesh: no more dragonflies than before, two frogs on a phone, none away from the ford", () => {
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford), had = root.children.length;
  const cues: [string, number][] = [];
  const look = (o: Partial<Scene>, f?: Ford) => { const g = new THREE.Group(), l = new RiverLife(g, haunts(line, 5, 3, 100, 0.8), river, shared as never, () => 0, f); assert.ok((g.children[0] as THREE.Mesh).receiveShadow, "shaded with the bank"); l.update({ now: 50, dt: 1 / 60, eye: { x: 30, z: -6 }, bodies: [], dark: 0, foul: 0, quality: "low", ...o }, (_x, _y, _z, hard, cue) => cues.push([cue, hard])); assert.equal(g.children.length, 1); return l.shown(); };
  const at = look({}, ford), plain = look({});
  assert.equal(root.children.length, had);
  assert.equal(at.flies, plain.flies);
  assert.equal(at.skimmers.filter((q) => q.shown).length, 2);
  assert.equal(look({ quality: "high" }, ford).flies, look({ quality: "high" }).flies);
  assert.equal(at.frogs.length, FROGS);
  assert.equal(look({ dark: 1 }, ford).flies, 0);
  assert.ok(look({ eye: { x: 90, z: 0 } }, ford).tris < at.tris);
});
