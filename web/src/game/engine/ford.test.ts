import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Ford, STONES } from "./ford.ts";
import { River, stations, type Course } from "./river.ts";
import { haunts, RiverLife, type Scene } from "./riverlife.ts";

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
  geos.forEach((g, i) => {
    g.computeBoundingBox();
    const s = ford.stones[i];
    assert.ok(Math.abs(g.boundingBox!.max.y - (ford.face + s.top)) < 0.02);
    assert.ok(g.boundingBox!.min.y < ditch(s.x, s.z));
    assert.ok(g.getAttribute("normal").getY(0) > 0.9, "the crown faces the sky");
    tris += g.getIndex()!.count / 3;
  });
  assert.ok(tris < 650, `${tris} triangles`);
});

test("crossing slaps up splashes and rings on the wet stones only; no trout lies in the way", () => {
  const root = new THREE.Group(), time = { value: 0 };
  const shared = { uWTime: time, uWSun: { value: new THREE.Vector3(0, 1, 0) }, uWSunCol: { value: new THREE.Color() }, uWZenith: { value: new THREE.Color() } };
  const river = new River(root, [course], { x: 0, z: 0, gap: 6, count: 4 }, new THREE.Texture(), shared as never, ditch, ford);
  const life = new RiverLife(root, haunts(line, 4, 3, 100, 0.8), river, time, () => 1, ford);
  const body = { ...way[0] };
  const scene: Scene = { now: 1000, dt: 1 / 60, eye: { x: 30, z: 300 }, bodies: [body], dark: 0, foul: 0, quality: "low" };
  const wet: boolean[] = [];
  for (const p of way) { Object.assign(body, p); life.update(scene, (x, _y, z) => wet.push(ford.awash(x, z))); }
  assert.ok(wet.length >= 3 && wet.every(Boolean), `${wet.length} splashes`);
  assert.equal(river.live(), wet.length);
  life.update({ ...scene, now: 1010, eye: { x: 30, z: 0 }, bodies: [] }, () => {});
  for (const f of life.shown().at) if (!f.fly) assert.ok(Math.hypot(f.x - 30, f.z) > 1.5);
});
