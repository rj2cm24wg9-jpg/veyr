import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Crows, PER_FLOCK, type CrowEnv } from "./crows.ts";
import { ROOST_BIRDS, ROOST_REACH, UNDER, perchesOn, phaseOf, type Phase } from "./roost.ts";

const seeded = () => { let a = 11; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
const PERCHES = Array.from({ length: ROOST_BIRDS }, (_, i) => ({ x: (i % 3) * 1.5 - 1.5, y: 9 + i * 0.4, z: Math.floor(i / 3) * 1.5 - 1.5 }));
function world(phase: Phase, over: Partial<CrowEnv> = {}, perches = PERCHES) {
  const heard = { caws: 0, flushes: 0 };
  const roost = { phase, x: 0, z: 0, perches: () => perches };
  const e: CrowEnv = { carrion: [], players: [{ x: 25, z: 0 }], wolves: [], me: { x: 25, z: 0 }, dark: 0, ground: () => 0, caw: () => heard.caws++, flush: () => heard.flushes++, roost, ...over };
  const crows = new Crows(seeded());
  const run = (s: number) => { for (let t = 0; t < s; t += 1 / 30) crows.update(1 / 30, e); };
  return { crows, e, roost, run, heard };
}
const perched = (w: ReturnType<typeof world>) => w.crows.roost.birds.every((b, i) => b.down > 0.9 && Math.hypot(b.x - PERCHES[i].x, b.y - PERCHES[i].y, b.z - PERCHES[i].z) < 0.1);

test("the phases follow the hour: dusk only in the evening, dawn only in the morning", () => {
  assert.equal(phaseOf(12, 0), "day");
  assert.equal(phaseOf(19.4, 0.5), "dusk");
  assert.equal(phaseOf(22, 1), "night");
  assert.equal(phaseOf(3, 1), "night");
  assert.equal(phaseOf(6, 0.5), "dawn");
  assert.equal(phaseOf(8, 0), "day");
});

test("one evening, night and morning: they come in, settle, tuck in with nothing drawn, and scatter at dawn", () => {
  const w = world("day");
  w.run(10);
  assert.equal(w.crows.mesh.visible, false, "none by day");
  w.roost.phase = "dusk";
  w.run(5);
  assert.equal(w.crows.roost.mood, "coming");
  assert.equal(w.crows.mesh.count, ROOST_BIRDS);
  w.run(35);
  assert.equal(w.crows.roost.mood, "settled");
  assert.ok(perched(w), "each on its own branch, wings folded");
  assert.equal(w.crows.mesh.visible, true, "and in plain sight while the light lasts");
  w.roost.phase = "night";
  w.run(15);
  assert.equal(w.crows.roost.mood, "asleep");
  assert.equal(w.crows.mesh.visible, false, "asleep: no draw call");
  const before = w.heard.caws;
  w.run(180);
  assert.ok(w.heard.caws - before >= 2 && w.heard.caws - before <= 8, `a call now and then (${w.heard.caws - before} in three minutes)`);
  w.roost.phase = "dawn";
  w.run(3);
  assert.equal(w.crows.roost.mood, "leaving");
  assert.equal(w.crows.mesh.visible, true);
  assert.equal(w.heard.flushes, 1);
  w.run(9);
  assert.ok(w.crows.roost.birds.every((b) => Math.hypot(b.x, b.z) > 30), "scattered in every direction");
  w.run(8);
  assert.equal(w.crows.roost.mood, "away");
  assert.equal(w.crows.mesh.visible, false);
  w.run(20);
  assert.equal(w.crows.roost.mood, "away", "and stay gone all morning");
});

test("a player walking under them puts them up; they settle again once the player moves off", () => {
  const w = world("dusk");
  w.run(40);
  w.e.players = [{ x: UNDER - 1, z: 0 }];
  w.run(3);
  assert.equal(w.crows.roost.mood, "coming");
  assert.equal(w.heard.flushes, 1);
  assert.ok(w.crows.roost.birds.every((b) => b.down < 0.1));
  w.e.players = [{ x: UNDER + 2, z: 0 }];
  w.run(30);
  assert.equal(w.crows.roost.mood, "settled");
  assert.ok(perched(w));
});

test("arriving at night finds them asleep and undrawn; dawn still wakes them", () => {
  const w = world("night");
  w.run(5);
  assert.equal(w.crows.roost.mood, "asleep");
  assert.equal(w.crows.mesh.visible, false);
  w.roost.phase = "dawn";
  w.run(3);
  assert.equal(w.crows.mesh.count, ROOST_BIRDS);
});

test("skipping the night in a bed, walking far off, or a missing tree all leave nothing behind", () => {
  const slept = world("night");
  slept.run(5);
  slept.roost.phase = "day";
  slept.run(1);
  assert.equal(slept.crows.roost.mood, "away");
  const far = world("dusk");
  far.run(40);
  far.e.me = { x: ROOST_REACH + 5, z: 0 };
  far.run(1);
  assert.equal(far.crows.mesh.visible, false);
  const felled = world("dusk", {}, []);
  felled.run(20);
  assert.equal(felled.crows.mesh.visible, false, "no tree, no crows on air");
});

test("a roost and a carrion flock share the one draw", () => {
  const w = world("dusk", { carrion: [{ key: "d", x: 30, y: 0, z: 0 }] });
  w.run(12);
  assert.equal(w.crows.mesh.count, ROOST_BIRDS + PER_FLOCK);
});

test("perches are real branch tips, high, apart, and only on dead trees near the spot", () => {
  const g = new THREE.BufferGeometry();
  const pts = [0, 12, 0, 0.2, 11.9, 0, 3, 10, 0, 0, 2, 0, 40, 15, 0];
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const root = new THREE.Group();
  const dead = new THREE.Mesh(g);
  dead.name = "dead";
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 30, 4));
  root.add(dead, wall);
  assert.deepEqual(perchesOn(root, 0, 0, 0).map((p) => p.y), [12, 10]);
});
