import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { LAMPS, LEAVES } from "./crossing.ts";
import { CAIRN, Ford, STONES } from "./ford.ts";
import { River, stations, type Course } from "./river.ts";
import { DRY, GLITTER, haunts, lifeGeometry, RiverLife, type Scene, SPARKS } from "./riverlife.ts";

/** A straight ditch along +x, 1.25 m deep in the middle, its water's edge 3.2 m out. */
const ditch = (_x: number, z: number) => Math.min(0.6, (Math.abs(z) / 3.2) * 1.25 - 1.25);
const course: Course = { pts: Array.from({ length: 61 }, (_, i) => [i, 0] as [number, number]), depth: 1.25, half: 4.2, strips: 8, speed: 1 };
const line = stations(course, ditch);
const ford = new Ford(line[30], 3.5);
/** The way over, stone to stone, in steps of five centimetres. */
const way = ford.stones.slice(1).flatMap((b, i) => { const a = ford.stones[i]; return Array.from({ length: 20 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / 20, z: a.z + ((b.z - a.z) * k) / 20 })); });

test("the ford reaches dry ground on both banks", () => {
  for (const s of [ford.stones[0], ford.stones[STONES - 1]]) assert.ok(ditch(s.x, s.z) > ford.face, "the end stones lie past the waterline");
  assert.ok(ford.stones[0].z * ford.stones[STONES - 1].z < 0);
});

test("a player crosses without dropping into the creek or taking a high step", () => {
  let was = Math.max(ditch(way[0].x, way[0].z), ford.heightAt(way[0].x, way[0].z));
  for (const p of way) {
    const y = Math.max(ditch(p.x, p.z), ford.heightAt(p.x, p.z));
    assert.ok(y > ford.face - 0.12, `ankle deep at most (${(ford.face - y).toFixed(2)} m)`);
    assert.ok(Math.abs(y - was) < 0.12);
    was = y;
  }
});

test("some stones are dry and some awash, and a step to the side is in the creek", () => {
  assert.ok(ford.stones.some((s) => ford.awash(s.x, s.z)) && ford.stones.some((s) => !ford.awash(s.x, s.z)));
  assert.equal(ford.on(30, 0), true);
  assert.equal(ford.on(31.2, 0), false);
  assert.equal(ford.heightAt(31.2, 0), -Infinity);
});

test("slabs stand on the bed with their tops where feet go, facing out", () => {
  const geos = ford.geometries(ditch);
  let tris = 0;
  geos.slice(0, STONES).forEach((g, i) => {
    g.computeBoundingBox();
    const s = ford.stones[i];
    assert.ok(Math.abs(g.boundingBox!.max.y - (ford.face + s.top)) < 0.02);
    assert.ok(g.boundingBox!.min.y < ditch(s.x, s.z));
    assert.ok(g.getAttribute("normal").getY(0) > 0.9, "the crown faces the sky");
    tris += g.getIndex()!.count / 3;
  });
  assert.ok(tris < 650, `${tris} triangles`);
  // then the two cairns, standing on the ground
  const cairns = geos.slice(STONES).map((g) => (g.computeBoundingBox(), g));
  assert.equal(cairns.length, 8);
  assert.ok(cairns.reduce((n, g) => n + g.getIndex()!.count / 3, 0) < 520);
  ford.cairns.forEach((c, i) => {
    const pile = cairns.slice(i * 4, i * 4 + 4).map((g) => g.boundingBox!), y = ditch(c.x, c.z);
    assert.ok(pile[0].min.y < y && Math.abs(pile[3].max.y - y - CAIRN) < 0.02);
    for (let k = 1; k < 4; k++) assert.ok(pile[k].min.y < pile[k - 1].max.y, "no gap in the pile");
  });
});

test("crossing slaps up splashes and rings on the wet stones only; no trout lies in the way", () => {
  const root = new THREE.Group(), time = { value: 0 };
  const shared = { uWTime: time, uWSun: { value: new THREE.Vector3(0, 1, 0) }, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford);
  const life = new RiverLife(root, haunts(line, 4, 3, 100, 0.8), river, shared as never, () => 1, ford);
  const body = { ...way[0] };
  const scene: Scene = { now: 1000, dt: 1 / 60, eye: { x: 30, z: 300 }, bodies: [body], dark: 0, foul: 0, quality: "low" };
  const wet: boolean[] = [];
  for (const p of way) { Object.assign(body, p); life.update(scene, (x, _y, z, hard) => { if (hard > 0) wet.push(ford.awash(x, z)); }); }
  assert.ok(wet.length >= 3 && wet.every(Boolean), `${wet.length} splashes`);
  assert.ok(river.live() >= wet.length, "and a ring from every stone");
  life.update({ ...scene, now: 1010, eye: { x: 30, z: 0 }, bodies: [] }, () => {});
  for (const f of life.shown().at) if (!f.fly) assert.ok(Math.hypot(f.x - 30, f.z) > 1.5);
});

const world = () => {
  const root = new THREE.Group(), v = { value: new THREE.Vector3(0, 1, 0) };
  const shared = { uWTime: { value: 0 }, uWSun: v, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford);
  const body = { ...way[0] };
  const life = new RiverLife(root, haunts(line, 4, 3, 100, 0.8), river, shared as never, (_x, z) => (Math.abs(z) < 3 ? 1 : 0), ford);
  const scene: Scene = { now: 1000, dt: 1 / 60, eye: { x: 30, z: 0 }, bodies: [body], dark: 0, foul: 0, quality: "low" };
  return { river, life, body, scene };
};

test("wet feet leave dry stones wet, less with each, and the stones dry again", () => {
  const { life, body, scene } = world();
  life.update(scene, () => {});
  for (const p of way) { Object.assign(body, p); life.update(scene, () => {}); }
  Object.assign(body, ford.stones[STONES - 1]);
  life.update(scene, () => {});
  const wet = life.shown().wet!;
  assert.equal(wet[0], 0, "dry-shod onto the first");
  assert.equal(wet[1], 0, "and the second, before any water");
  assert.ok(wet[3] > 0.8 && wet[5] > 0.8, "wet after an awash one");
  assert.ok(wet[8] > 0.5 && wet[8] < wet[7], "less on the second dry one running");
  for (let t = 0; t < DRY * 60 + 60; t++) life.update({ ...scene, bodies: [] }, () => {});
  assert.ok(life.shown().wet!.every((w) => w === 0));
});

test("standing on a stone is quiet; standing in the stream is not", () => {
  const { river, life, body, scene } = world();
  Object.assign(body, ford.stones[4]);
  const stand = () => { for (let i = 1; i <= 300; i++) { river.update(1 / 60, 0); life.update({ ...scene, eye: { x: 30, z: 500 }, now: (scene.now += 1 / 60) }, () => {}); } };
  stand();
  assert.equal(river.live(), 0);
  Object.assign(body, { x: 33, z: 1 });
  stand();
  assert.ok(river.live() >= 1);
});

test("rain wets every stone; the sheen costs few triangles", () => {
  const { life, scene } = world();
  life.update({ ...scene, foul: 1, rain: 1 }, () => {});
  assert.ok(life.shown().wet!.every((w) => w > 0.9));
  const drift = LEAVES * 4 + LAMPS * (38 + SPARKS * 2) + GLITTER * 6;
  assert.ok((lifeGeometry(ford).getIndex()!.count - lifeGeometry().getIndex()!.count) / 3 - drift <= 6 * 27, "six dry stones, 27 each");
});

test("a walk on the bank dries the feet before the stones", () => {
  const { life, body, scene } = world();
  Object.assign(body, { x: 33, z: 1 });
  life.update(scene, () => {});
  life.update(scene, () => {});
  for (const [z, frames] of [[4, 1], [6, 60 * 7]] as const) { body.z = z; for (let i = 0; i < frames; i++) life.update(scene, () => {}); }
  Object.assign(body, ford.stones[STONES - 1]);
  life.update(scene, () => {});
  assert.equal(life.shown().wet![STONES - 1], 0);
});
