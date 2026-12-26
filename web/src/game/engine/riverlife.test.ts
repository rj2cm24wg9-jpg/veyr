import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Ford } from "./ford.ts";
import { type Course, River, stations } from "./river.ts";
import { CATCH, landed, RiverLife, type Scene } from "./riverlife.ts";

const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 61 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, ditch), ford = new Ford(line[30], 3.5);
const v = { value: new THREE.Vector3(0, 1, 0) };
const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };

/** Somebody stands at the head of the ford's pool for `stand` seconds, then steps at the fish nearest to them, or where there is none. */
function play(stand: number, o: { miss?: boolean; fps?: number; wet?: number; other?: boolean } = {}) {
  const root = new THREE.Group(), river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford);
  const life = new RiverLife(root, [], river, shared as never, () => o.wet ?? 1, ford);
  const me = { x: 32, z: 0.2 }, far = { x: 32, z: -30 }, said: string[] = [], cues: string[] = [], dt = 1 / (o.fps ?? 60);
  const scene: Scene = { now: 500, dt, eye: o.other ? far : me, bodies: [me, far], dark: 0, foul: 0, quality: "low", tell: (l) => said.push(l) };
  const step = () => { scene.now += dt; life.update(scene, (_x, _y, _z, _h, cue) => cues.push(cue)); };
  for (let t = 0; t < stand; t += dt) step();
  const pool = life.shown().shoals.find((q) => q.ford)!, near = pool.fish.slice(0, 9).sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
  // the way that passes furthest from any of them
  const clear = (a: number) => Math.min(...pool.fish.slice(0, 9).map((f) => { const ex = f.x - me.x, ez = f.z - me.z, on = ex * Math.sin(a) + ez * Math.cos(a); return on < 0.2 || Math.hypot(ex, ez) > CATCH.reach ? 9 : Math.abs(ex * Math.cos(a) - ez * Math.sin(a)); }));
  const a = o.miss ? Array.from({ length: 72 }, (_, i) => (i * Math.PI) / 36).reduce((p, q) => (clear(q) > clear(p) ? q : p)) : Math.atan2(near.x - me.x, near.z - me.z);
  let top = -Infinity, fled = 0, aloft = 0;
  for (let t = 0; t < 3; t += dt) {
    if (t < 0.4) { me.x += Math.sin(a) * 3 * dt; me.z += Math.cos(a) * 3 * dt; }
    step();
    const now = life.shown();
    if (now.caught) { aloft += dt; top = Math.max(top, now.caught.y - ford.face); }
    fled = Math.max(fled, now.shoals.find((q) => q.ford)!.haste);
  }
  return { said: said.filter((l) => /cm!/.test(l)), hints: said.filter((l) => /forgotten/.test(l)).length, cues, top, aloft, fled };
}

test("whoever has stood still among the fish and steps at one has it, and is told; the rest scatter", () => {
  for (const fps of [60, 8]) {
    const got = play(26, { fps });
    assert.equal(got.said.length, 1, `at ${fps} frames a second`);
    assert.match(got.said[0], /^A dace, 1\d cm! It slips back\.$/);
    assert.ok(got.top > CATCH.up * 0.85 && got.aloft < CATCH.time + 0.3, `${got.top} m up for ${got.aloft} s`);
    assert.ok(got.fled > 0.3, "and off go the others");
    assert.ok(got.cues.includes("leap") && got.cues.includes("fall"));
    assert.equal(got.hints, 1, "they are told once that they may");
  }
});

test("nobody has one who only walks through, steps the other way, or is not in the water", () => {
  assert.deepEqual(play(1).said, []);
  assert.deepEqual(play(26, { miss: true }).said, []);
  assert.deepEqual(play(26, { wet: 0 }).said, []);
});

test("another player's catch is seen, and told to them alone", () => {
  const got = play(26, { other: true });
  assert.ok(got.top > CATCH.up * 0.85);
  assert.deepEqual(got.said, []);
});

test("the longest is remembered", () => {
  assert.equal(landed({ what: "trout", cm: 41 }, 0), "A trout, 41 cm! It slips back.");
  assert.equal(landed({ what: "trout", cm: 41 }, 14), "A trout, 41 cm! It slips back. Your best yet.");
  assert.equal(landed({ what: "dace", cm: 12 }, 41), "A dace, 12 cm! It slips back.");
});

test("whoever wades throws up water at every stride, at its face; on the grass, or standing, nothing", () => {
  const walk = (wet: number, pace: number) => {
    const root = new THREE.Group(), river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch), life = new RiverLife(root, [], river, shared as never, () => wet);
    const me = { x: 10, z: 0 }, feet: { x: number; y: number }[] = [], dt = 1 / 60;
    for (let i = 0, now = 0; i < 240; i++, now += dt) { me.x += pace * dt; life.update({ now, dt, eye: me, bodies: [me], dark: 0, foul: 0, quality: "low" }, (x, y, _z, _h, cue) => { if (cue === "foot") feet.push({ x, y }); }); }
    return feet;
  };
  const feet = walk(1, 3);
  assert.ok(feet.length >= 9 && feet.length <= 11, `${feet.length} in 12 m`);
  assert.ok(feet.every((f, i) => f.y === line[0].y && (!i || f.x - feet[i - 1].x < 1.3)));
  assert.equal(walk(1, 0).length + walk(0, 3).length, 0);
});
