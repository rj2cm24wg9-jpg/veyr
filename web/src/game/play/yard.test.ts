// Hearthfen's hens and yard cat: shared placement, frights, sun spots, night, and the shipped models.
//   node --experimental-strip-types --test src/game/play/yard.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CAT_SLOT, HENS, SUN_SPOTS, YARD, Yard, catSpot, henAt, sunlit, type Threat } from "./yard.ts";
import { frameOf, readYardModel } from "../engine/yardAnimals.ts";

const T0 = 1798000000, noon = { x: 0.2, y: 0.95, z: -0.24 }, open = (x: number, z: number) => ({ x, z });
const run = (y: Yard, from: number, secs: number, threats: Threat[] = [], night = false, each?: (t: number) => void) => {
  for (let t = 0; t < secs; t += 0.05) { y.update(0.05, from + t, night, noon, threats, open); each?.(t); }
  return from + secs;
};
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("undisturbed hens keep to the yard, never jump, never stand in each other, and both walk and forage", () => {
  const acts = new Map<string, number>();
  for (let t = 0; t < 1200; t += 0.25) for (let i = 0; i < HENS; i++) {
    const h = henAt(i, T0 + t), next = henAt(i, T0 + t + 0.05);
    assert.ok(apart(h, YARD) <= YARD.r + 0.01, `hen ${i} is ${apart(h, YARD)} m out`);
    assert.ok(apart(h, next) < 0.05, `hen ${i} jumped ${apart(h, next)} m`);
    acts.set(h.act, (acts.get(h.act) ?? 0) + 1);
    if (h.act !== "walk") for (let j = 0; j < i; j++) { const o = henAt(j, T0 + t); if (o.act !== "walk") assert.ok(apart(h, o) > 0.3, `hens ${i} and ${j} overlap`); }
  }
  for (const a of ["walk", "forage", "idle"]) assert.ok((acts.get(a) ?? 0) > 100, `${a}: ${acts.get(a)}`);
});

test("two players see the same hens, whenever each arrived", () => {
  const a = new Yard(), b = new Yard();
  const t = run(a, T0, 60);
  run(b, t - 5, 5);
  a.hens.forEach((h, i) => assert.ok(apart(h, b.hens[i]) < 0.05, `hen ${i} differs by ${apart(h, b.hens[i])}`));
});

test("a runner scatters them, they stand off, then regroup; a stroller at the fence does not", () => {
  const y = new Yard();
  let t = run(y, T0, 2);
  t = run(y, t, 1, [{ x: YARD.x + 3, z: YARD.z, speed: 1.5 }]);
  const near = y.hens.map((h) => apart(h, { x: YARD.x + 3, z: YARD.z }));
  y.hens.forEach((h, i) => { if (near[i] > 1.2) assert.equal(h.mood, "calm"); });
  const runner = { ...open(YARD.x, YARD.z), speed: 6 };
  const before = Math.max(...y.hens.map((h) => apart(h, runner)));
  t = run(y, t, 1.2, [runner]);
  assert.ok(y.hens.every((h) => h.mood !== "calm"), "every hen took fright");
  assert.ok(Math.min(...y.hens.map((h) => apart(h, runner))) > 2, "they got clear");
  assert.ok(Math.max(...y.hens.map((h) => apart(h, runner))) > before);
  t = run(y, t, 25, [], false, () => y.hens.forEach((h) => assert.ok(apart(h, YARD) < YARD.flee + 3)));
  y.hens.forEach((h, i) => { assert.equal(h.mood, "calm"); assert.ok(apart(h, henAt(i, t)) < 0.35, `hen ${i} is back`); });
});

test("a chased hen never moves faster than it can run or through a wall", () => {
  const y = new Yard(), wall = (x: number, z: number) => ({ x: Math.max(x, YARD.x - 3), z });
  let t = T0; y.update(0.05, t, false, noon, [], wall);
  for (let k = 0; k < 200; k++) {
    const was = y.hens.map((h) => ({ ...h }));
    y.update(0.05, (t += 0.05), false, noon, [{ x: YARD.x + 2 - k * 0.02, z: YARD.z, speed: 6 }], wall);
    y.hens.forEach((h, i) => { assert.ok(apart(h, was[i]) <= 3.8 * 0.05 + 0.02); if (h.mood === "flee") assert.ok(h.x >= YARD.x - 3 - 1e-6); });
  }
});

test("the cat moves on to another sunny spot each time, washes there and rests", () => {
  for (const sun of [noon, { x: 0.8, y: 0.4, z: -0.45 }, { x: -0.8, y: 0.4, z: -0.45 }]) {
    const lit = SUN_SPOTS.filter((p) => sunlit(p, sun));
    assert.ok(lit.length >= 2, `${lit.length} sunny spots`);
    for (let k = 0; k < 12; k++) { assert.ok(lit.includes(catSpot(k, sun))); assert.notDeepEqual(catSpot(k, sun), catSpot(k + 1, sun)); }
  }
  assert.ok(SUN_SPOTS.some((p) => !sunlit(p, { x: -0.93, y: 0.3, z: -0.2 })), "a low sun leaves some spots in shade");
  const y = new Yard(), seen = new Set<string>();
  const start = Math.ceil(T0 / CAT_SLOT) * CAT_SLOT;
  let was = { x: 0, z: 0 };
  run(y, start, CAT_SLOT * 2, [], false, (t) => { if (t > 0) assert.ok(apart(y.cat, was) < 0.1, "no jump"); was = { x: y.cat.x, z: y.cat.z }; seen.add(y.cat.act); });
  for (const a of ["walk", "sit", "groom", "loaf"]) assert.ok(seen.has(a), a);
});

test("at night they walk indoors, and come out again in the morning", () => {
  const y = new Yard();
  let t = run(y, T0, 1);
  t = run(y, t, 1, [], true);
  assert.ok(y.hens.every((h) => !h.hidden), "they walk home, they do not vanish");
  t = run(y, t, 40, [], true);
  assert.ok([...y.hens, y.cat].every((h) => h.hidden));
  t = run(y, t, 40);
  assert.ok([...y.hens, y.cat].every((h) => !h.hidden));
  assert.ok(y.hens.every((h) => h.mood === "calm"));
  const late = new Yard();
  late.update(0.05, T0, true, noon, [], open);
  assert.ok(late.hens.every((h) => h.hidden), "arriving at night, the yard is already empty");
});

test("the shipped models are light, the right size, on the ground, and really move", () => {
  for (const [kind, tris, height, acts] of [["hen", 800, [0.25, 0.55], ["idle", "walk", "run", "forage"]], ["cat", 1400, [0.2, 0.45], ["idle", "walk", "run", "sit", "groom", "loaf"]]] as const) {
    const b = readFileSync(new URL(`../assets/yard_${kind}.bin`, import.meta.url));
    const d = readYardModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    assert.ok(d.triangles <= tris && d.vertices <= 4096, `${kind}: ${d.triangles} triangles`);
    const at = (row: number, v: number, c: number) => (d.position[(row * d.vertices + v) * 3 + c] / 32767) * d.scale;
    for (const a of acts) {
      const c = d.clips[a];
      assert.ok(c && c.seconds > 0.2 && c.row + c.frames <= d.rows, `${kind} ${a} is a real clip`);
      let lo = 9, hi = -9, moved = 0;
      for (let f = 0; f < c.frames; f++) for (let v = 0; v < d.vertices; v++) { const y = at(c.row + f, v, 1); lo = Math.min(lo, y); hi = Math.max(hi, y); moved = Math.max(moved, Math.abs(y - at(c.row, v, 1)), Math.abs(at(c.row + f, v, 2) - at(c.row, v, 2))); }
      assert.ok(Math.abs(lo) < 0.05, `${kind} ${a} stands at ${lo.toFixed(3)}`);
      if (a === "idle") assert.ok(hi > height[0] && hi < height[1], `${kind} is ${hi.toFixed(2)} m tall`);
      if (["walk", "run", "forage", "groom"].includes(a)) assert.ok(moved > 0.03, `${kind} ${a} moves ${moved.toFixed(3)} m`);
    }
  }
  const walk = { row: 10, frames: 16, seconds: 1, speed: 0.5 };
  assert.deepEqual(frameOf(walk, 0), [10, 11, 0]);
  assert.deepEqual(frameOf(walk, 0.5), [10, 11, 0], "one cycle per stride, so feet do not slide");
  assert.throws(() => readYardModel(new ArrayBuffer(16)));
});

test("on a phone too slow to keep up, startled hens still find their way back", () => {
  const y = new Yard(), sun = { x: 0.3, y: 0.8, z: -0.5 }, stay = (x: number, z: number) => ({ x, z });
  let t = 5000;
  y.follow(t, false, sun, [], stay);
  // three frames a second, with somebody running through for one second
  for (let i = 0; i < 3; i++) y.follow((t += 0.33), false, sun, [{ x: YARD.x, z: YARD.z, speed: 6 }], stay);
  assert.ok(y.hens.some((h) => h.mood === "flee" || h.mood === "wary"), "they are startled");
  for (let i = 0; i < 75; i++) y.follow((t += 0.33), false, sun, [], stay);
  y.hens.forEach((h, i) => { const p = henAt(i, t); assert.ok(Math.hypot(h.x - p.x, h.z - p.z) < 0.05, `hen ${i} is back in the pattern`); });
});

test("a hen that bolts behind the barrels walks round them to get home", () => {
  const sun = { x: 0.3, y: 0.8, z: -0.5 };
  // three barrels in a shallow cup: walking straight at the middle of it goes nowhere
  const barrels = [-0.75, 0, 0.75].map((o) => ({ x: YARD.x + 4.6 + Math.abs(o) * 0.5, z: YARD.z + o, r: 0.55 }));
  const solid = (x: number, z: number) => {
    for (let n = 0; n < 4; n++) for (const b of barrels) {
      const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1e-6;
      if (d < b.r) { x = b.x + (dx / d) * b.r; z = b.z + (dz / d) * b.r; }
    }
    return { x, z };
  };
  const y = new Yard();
  let t = 9000;
  y.follow(t, false, sun, [], solid);
  y.hens.forEach((h, i) => Object.assign(h, { x: YARD.x + 5.5 + i * 0.05, z: YARD.z + (i - 2.5) * 0.12, mood: "back" }));
  for (let i = 0; i < 400; i++) y.follow((t += 0.1), false, sun, [], solid);
  y.hens.forEach((h, i) => assert.equal(h.mood, "calm", `hen ${i} is still at ${(h.x - YARD.x).toFixed(1)}, ${(h.z - YARD.z).toFixed(1)}`));
});

test("shade reaching another spot does not make the cat get up", () => {
  const low = { x: 0.95, y: 0.12, z: -0.3 }, high = { x: 0.2, y: 0.95, z: -0.2 };
  const shaded = SUN_SPOTS.filter((p) => !sunlit(p, low)).length;
  assert.ok(shaded > 0 && shaded < SUN_SPOTS.length, `a low sun shades some of them (${shaded})`);
  for (let k = 0; k < SUN_SPOTS.length; k++) {
    const p = catSpot(k, high);
    if (sunlit(p, low)) assert.equal(catSpot(k, low), p);
  }
});

test("a hen shut in a pocket only a person's width would close still gets out", () => {
  const sun = { x: 0.3, y: 0.8, z: -0.5 }, cx = YARD.x + 2.5, cz = YARD.z - 5.1;
  const pen = (x: number, z: number) => {
    const d = Math.hypot(x - cx, z - cz) || 1e-6, r = d < 0.6 ? Math.min(d, 0.4) : Math.max(d, 0.8);
    return { x: cx + ((x - cx) / d) * r, z: cz + ((z - cz) / d) * r };
  };
  const y = new Yard();
  let t = 9000;
  y.follow(t, false, sun, [], pen);
  Object.assign(y.hens[3], { x: cx, z: cz, mood: "back" });
  for (let i = 0; i < 350; i++) y.follow((t += 0.1), false, sun, [], pen);
  assert.equal(y.hens[3].mood, "calm");
});
