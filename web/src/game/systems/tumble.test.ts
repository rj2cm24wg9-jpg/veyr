// Crates and barrels: stacking, toppling, rolling, walls, and coming to rest.
//   node --experimental-strip-types --test src/game/systems/tumble.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { Tumble, axes, type Body, type Kind, type Pusher, type Q, type World } from "./tumble.ts";

export const CRATE: Kind = { shape: "crate", half: 0.325, mass: 22 };
export const BARREL: Kind = { shape: "barrel", half: 0.45, r: 0.36, rim: 0.31, mass: 30 };
const body = (kind: Kind, x: number, y: number, z: number, q: Q = [0, 0, 0, 1]): Body => ({ kind, p: [x, y, z], q, v: [0, 0, 0], w: [0, 0, 0] });
const yaw = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const flat: World = { ground: () => 0, solid: (x, z) => ({ x, z }) };
const run = (t: Tumble, secs: number, who: (at: number) => Pusher[] = () => [], each?: () => void) => {
  for (let at = 0; at < secs; at += 1 / 60) { t.update(1 / 60, who(at)); each?.(); }
};
const lean = (b: Body) => Math.max(...axes(b.q).map((a) => Math.abs(a[1])));
/** Walks from (x, z) along +x, stopped by whatever it leans on, as the game's walker is. */
const walker = (t: Tumble, x: number, z: number, speed: number, secs: number) => {
  const h = { x, y: 0, z, vx: speed, vz: 0 };
  return (at: number) => {
    if (at > secs) return [];
    const near = t.bodies.filter((b) => b.p[1] < 1.7 && Math.abs(b.p[2] - z) < 0.75 && b.p[0] > h.x).map((b) => b.p[0] - 0.325 - 0.42 + 0.07);
    const to = Math.min(h.x + speed / 60, ...near.map((n) => Math.max(h.x, n)));
    h.vx = (to - h.x) * 60; h.x = to;
    return [h];
  };
};

test("tumble: a stack of crates stands, square or askew, and goes to sleep", () => {
  for (const turn of [0, 0.4, 0.785]) {
    const t: Tumble = new Tumble([body(CRATE, 0, 0.33, 0), body(CRATE, 0.05, 0.985, 0.04, yaw(turn)), body(CRATE, 0, 1.64, 0, yaw(-turn))], flat);
    t.wake();
    run(t, 3);
    assert.equal(t.awake, false, `turn ${turn} still moving`);
    t.bodies.forEach((b, i) => assert.ok(Math.abs(b.p[1] - (0.325 + i * 0.65)) < 0.02 && lean(b) > 0.999, `turn ${turn} crate ${i} at ${b.p[1]}`));
  }
});

test("tumble: crates dropped any way up land flat on the ground or on each other, and none sinks", () => {
  let up = 0;
  for (let k = 0; k < 24; k++) {
    const r = (n: number) => Math.sin(k * 12.9 + n * 78.2) * 0.5;
    const q = [r(1), r(2), r(3), 0.6], l = Math.hypot(...q);
    const t: Tumble = new Tumble([0, 1, 2].map((i) => body(CRATE, r(i + 4) * 0.5, 0.6 + i * 1.1, r(i + 8) * 0.5, q.map((x) => x / l) as Q)), flat);
    t.wake();
    run(t, 7);
    assert.equal(t.awake, false, `drop ${k} never settles`);
    for (const b of t.bodies) { assert.ok(b.p[1] > 0.3 && b.p[1] < 2, `drop ${k} at ${b.p[1]}`); if (b.p[1] > 0.5) up++; }
    t.bodies.forEach((b, i) => t.bodies.slice(0, i).forEach((o) => assert.ok(Math.hypot(b.p[0] - o.p[0], b.p[1] - o.p[1], b.p[2] - o.p[2]) > 0.6, `drop ${k} overlap`)));
  }
  assert.ok(up > 3, `${up} came to rest on another`);
});

test("tumble: walking into a crate slides it, no faster than a person shoves, and it stops when they do", () => {
  const t: Tumble = new Tumble([body(CRATE, 0, 0.325, 0)], flat);
  t.wake();
  let top = 0;
  run(t, 2, walker(t, -1.2, 0, 3.4, 2), () => { top = Math.max(top, t.bodies[0].v[0]); t.wake(); });
  const x = t.bodies[0].p[0];
  assert.ok(x > 1 && x < 4, `slid ${x}`);
  assert.ok(top < 2.3 && lean(t.bodies[0]) > 0.99, `top speed ${top}`);
  run(t, 2);
  assert.ok(!t.awake && t.bodies[0].p[0] - x < 0.6);
});

test("tumble: a standing barrel tips over when shoved, rolls on, and comes to rest on its side", () => {
  const t: Tumble = new Tumble([body(BARREL, 0, 0.45, 0)], flat);
  t.wake();
  run(t, 2, walker(t, -1.2, 0, 3.4, 2));
  run(t, 6);
  const b = t.bodies[0];
  assert.ok(Math.abs(axes(b.q)[1][1]) < 0.15 && Math.abs(b.p[1] - 0.36) < 0.03, `axis ${axes(b.q)[1]} at ${b.p}`);
  assert.equal(t.awake, false);
});

test("tumble: a lying barrel rolls rather than slides", () => {
  const t: Tumble = new Tumble([body(BARREL, 0, 0.36, 0, [Math.SQRT1_2, 0, 0, Math.SQRT1_2])], flat);
  t.wake();
  t.bodies[0].v = [2, 0, 0];
  let turned = 0;
  run(t, 8, undefined, () => (turned -= t.bodies[0].w[2] / 60));
  const x = t.bodies[0].p[0];
  assert.ok(x > 1 && x < 4 && Math.abs(turned * 0.36 - x) < 0.25, `went ${x}, turned ${turned * 0.36}`);
  assert.equal(t.awake, false);
});

test("tumble: shoving the bottom of a pile brings it down and it settles again", () => {
  const t: Tumble = new Tumble([body(CRATE, 0, 0.325, 0), body(CRATE, 0, 0.325, 0.7), body(CRATE, 0, 0.975, 0.35)], flat);
  t.wake();
  run(t, 2.5, walker(t, -1.2, 0, 3.4, 2.5));
  run(t, 4);
  assert.equal(t.awake, false);
  assert.ok(t.bodies.every((b) => b.p[1] > 0.31 && lean(b) > 0.98), JSON.stringify(t.bodies.map((b) => b.p)));
});

test("tumble: a wall stops it, even with someone still shoving, and a slope does not set it off", () => {
  const wall: World = { ground: (x) => x * 0.05, solid: (x, z, r) => ({ x: Math.min(x, 1.5 - r), z }) };
  for (const kind of [CRATE, BARREL]) {
    const t: Tumble = new Tumble([body(kind, 0, kind.half, 0)], wall);
    t.wake();
    run(t, 4, walker(t, -1.2, 0, 3.4, 4));
    assert.ok(t.bodies[0].p[0] < 1.3, `${kind.shape} at ${t.bodies[0].p[0]}`);
    run(t, 5);
    assert.equal(t.awake, false, kind.shape);
  }
});

test("tumble: asleep it costs nothing and never drifts", () => {
  const t: Tumble = new Tumble([body(CRATE, 0, 0.325, 0)], flat), was = JSON.stringify(t.bodies);
  run(t, 5);
  assert.equal(JSON.stringify(t.bodies), was);
});

test("tumble: a barrel on its side moves off when shoved on the end, and does not dig its nose in", () => {
  const r = Math.SQRT1_2, t: Tumble = new Tumble([body(BARREL, 0, 0.36, 0, [0, 0, r, r])], flat), h = { x: -1.3, y: 0, z: 0, vx: 0, vz: 0 };
  t.wake();
  run(t, 2, () => {
    // stopped by it as the yard's own blocks do
    const a = axes(t.bodies[0].q)[1], to = Math.min(h.x + 3.4 / 60, Math.max(h.x, t.bodies[0].p[0] - Math.abs(a[0]) * 0.45 - Math.sqrt(Math.max(0, 1 - a[0] * a[0])) * 0.36 - 0.42 + 0.07));
    h.vx = (to - h.x) * 60; h.x = to;
    return [h];
  }, () => assert.ok(Math.abs(axes(t.bodies[0].q)[1][1]) < 0.15, "nose down"));
  assert.ok(t.bodies[0].p[0] > 1, `went ${t.bodies[0].p[0]}`);
});
