import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { beds, HEN, Moorhen, PRESSES, Presses, REEDS, SPRING } from "./reeds.ts";
import { River, stations, type Course } from "./river.ts";
import { haunts, lifeGeometry, RiverLife, type Scene } from "./riverlife.ts";

/** A straight ditch along +x, its water's edge 3.2 m out. */
const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 121 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, ditch);
const free = (x: number, _z: number) => Math.abs(x - 60) > 8;
const grown = beds(line, 4.2, 10, 1, ditch, free);

test("reeds stand at the water's edge on both banks, and nowhere they are not wanted", () => {
  assert.ok(grown.length >= 7, `${grown.length} beds`);
  assert.ok(grown.some((b) => b.z > 0) && grown.some((b) => b.z < 0));
  for (const b of grown) {
    assert.ok(free(b.x, b.z));
    assert.ok(b.reeds.length > REEDS * 0.5 && b.reeds.length <= REEDS);
    for (const r of b.reeds) {
      assert.ok(Math.abs(r.y + 0.05 - ditch(r.x, r.z)) < 1e-6, "rooted in the ground, not floating");
      const deep = b.y - ditch(r.x, r.z);
      assert.ok(deep < 0.55 && deep > -0.25, `at the margin (${deep.toFixed(2)} m of water)`);
      assert.ok(b.y + 0.4 < r.y + r.tall, "and stands clear of the water");
    }
  }
  assert.deepEqual(JSON.stringify(beds(line, 4.2, 10, 1, ditch, free)), JSON.stringify(grown), "the same for everybody, every time");
});

test("reeds are held aside where somebody is, and close behind them", () => {
  const p = new Presses(Array.from({ length: PRESSES }, () => new THREE.Vector4(0, 0, 99, 0)));
  const who = { x: 0, z: 0 };
  const held = () => p.at.filter((v) => v.w > 0).length;
  p.update(0.02, [who], () => true);
  assert.equal(held(), 1);
  for (let i = 0; i < 40; i++) { who.x += 0.08; p.update(0.02, [who], () => true); }
  assert.ok(held() > 3, "a wake of them");
  for (let t = 0; t < SPRING + 0.1; t += 0.02) p.update(0.02, [], () => true);
  assert.equal(held(), 0);
  p.update(0.02, Array.from({ length: 12 }, (_, i) => ({ x: i, z: 0 })), () => true);
  assert.ok(held() <= 4, "a crowd costs no more");
});

test("a moorhen keeps to its patch until somebody comes, flies, comes down on open water, and goes home", () => {
  const hen = new Moorhen(grown[0]);
  const home = grown[0].open(0);
  for (let t = 0; t < 60; t += 0.05) { const h = hen.update(t, 0.05, []); assert.ok(Math.hypot(h.x - home.x, h.z - home.z) < 1.3 && h.wing === 0); }
  const who = [{ x: hen.now.x - 1.5, z: hen.now.z }];
  let patters = 0, landed = 0, top = 0, t = 60, was = { ...hen.now };
  for (; t < 60 + HEN.time + 0.3; t += 1 / 30) {
    const h = hen.update(t, 1 / 30, who);
    assert.ok(Math.hypot(h.x - was.x, h.z - was.z) < 0.6, "no jumps");
    was = { ...h };
    if (h.mark === "patter") patters++;
    if (h.mark === "land") landed++;
    top = Math.max(top, h.y - grown[0].y);
  }
  assert.ok(patters >= 3 && landed === 1 && top > 0.7);
  assert.ok(hen.now.x - who[0].x > HEN.off * 0.7, "away from whoever put it up");
  assert.ok(ditch(hen.now.x, hen.now.z) < grown[0].y - 0.2, "on the water");
  for (; t < 110; t += 0.05) hen.update(t, 0.05, []);
  assert.ok(Math.hypot(hen.now.x - home.x, hen.now.z - home.z) < 1.3, "home again");
});

test("only what is near is drawn, and a phone draws less", () => {
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch);
  const life = new RiverLife(root, haunts(line, 9, 3, 100, 0.8), river, shared as never, () => 0, undefined, grown);
  const look = (x: number, quality: Scene["quality"]) => {
    const s: Scene = { now: 0, dt: 0.02, eye: { x, z: 5 }, bodies: [], dark: 0, foul: 0, quality };
    for (let i = 0; i < 3; i++) life.update({ ...s, now: 1000 + x + i }, () => {});
    return life.shown();
  };
  const whole = lifeGeometry(undefined, grown).getIndex()!.count / 3;
  const low = look(30, "low"), high = look(30, "high");
  assert.ok(low.beds.length >= 3 && low.beds.length <= high.beds.length);
  assert.ok(low.tris < whole / 2 && low.tris < high.tris * 0.8 && high.tris < whole, `${low.tris} of ${whole}`);
  assert.equal(low.hens.length, 2);
  look(400, "low");
  assert.equal(life.mesh.visible, false);
  assert.equal(root.children.length, 2, "the river and one mesh for all that lives on it");
});
