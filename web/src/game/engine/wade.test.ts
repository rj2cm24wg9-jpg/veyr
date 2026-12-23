import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ContactShadows } from "./dusk.ts";
import { Shallows } from "./shallows.ts";
import { tag } from "./tag.ts";
import { Tracks, type Underfoot, type Walker } from "./tracks.ts";
import { DAMP, FOAM, RING, SLICK, Wading, type Mark } from "./wade.ts";

const flat = () => 0;
const me = () => ({ vx: 0, vz: 0, kx: 0, kz: 0, dodgeX: 0, dead: false });
const body = (more: Partial<Walker> = {}): Walker => ({ x: 0, y: 0, z: 0, r: 0.5, yaw: 0, who: {}, foot: "boot", ...more });

/** Goes along +z at each speed for a time, `deep` saying how deep it stands. */
function go(w: Walker, legs: [speed: number, seconds: number][], o: { wet?: number; under?: Underfoot; deep?: (z: number) => number; ground?: (x: number, z: number) => number } = {}) {
  const wading = new Wading();
  const marks: Mark[] = [];
  let bits = 0;
  let now = 5;
  const look = () => { w.wade = o.deep?.(w.z) ?? 0; w.slip = false; marks.push(...wading.step([w], now, o.wet ?? 0, () => o.under ?? "stone", o.ground ?? flat)); bits += wading.bits.length; };
  look();
  for (const [v, t] of legs) for (let i = 0; i < t * 60; i++) { now += 1 / 60; w.z += v / 60; look(); }
  const of = (mark: number) => marks.filter((m) => m.mark === mark);
  return { marks, bits, of };
}

test("wading leaves rings and foam, and spray only at a run", () => {
  const walk = go(body(), [[2, 2]], { deep: () => 0.4 });
  assert.ok(walk.of(RING).length > 5 && walk.of(FOAM).length > 5);
  assert.equal(walk.bits, 0);
  assert.ok(go(body(), [[4.4, 2]], { deep: () => 0.4 }).bits > 20);
  assert.equal(go(body(), [[4.4, 2]]).marks.length, 0, "dry ground, dry feet: nothing");
  const still = go(body(), [[0, 5]], { deep: () => 0.4 });
  assert.ok(still.of(RING).length >= 2 && still.of(RING).length <= 4, "water laps at one who stands");
});

test("wet feet print hard floors until they dry, fainter each time; earth and a wet floor show none", () => {
  const out = { deep: (z: number) => (z < 2 ? 0.4 : 0) };
  const p = go(body(), [[2, 20]], out).of(DAMP);
  assert.ok(p.length > 8);
  assert.ok(p.at(-1)!.z < 2 + 2 * 11, "dry in the end");
  for (let i = 1; i < p.length; i++) assert.ok(p[i].lasts < p[i - 1].lasts);
  assert.equal(go(body(), [[2, 6]], { ...out, under: "dirt" }).of(DAMP).length, 0);
  assert.equal(go(body(), [[2, 6]], { ...out, wet: 1 }).of(DAMP).length, 0);
});

test("stopping short at a sprint on a wet hard floor carries you on; at a walk, or in the dry, or on earth, it does not", () => {
  const stop = (v: number, o: Parameters<typeof go>[2]) => { const who = me(); const r = go(body({ who }), [[v, 1], [0, 1]], o); return { kz: who.kz, n: r.of(SLICK).length }; };
  const s = stop(6.4, { wet: 1 });
  assert.ok(s.kz > 4 && s.kz <= 5.4, `pushed on ${s.kz}`);
  assert.equal(s.n, 1);
  assert.ok(stop(6.4, { wet: 1, under: "wood" }).kz > 4);
  assert.deepEqual(stop(4.2, { wet: 1 }), { kz: 0, n: 0 });
  assert.deepEqual(stop(6.4, { wet: 0 }), { kz: 0, n: 0 });
  assert.deepEqual(stop(6.4, { wet: 1, under: "grass" }), { kz: 0, n: 0 });
  assert.ok(stop(6.4, { deep: (z) => (z < 3 ? 0.3 : 0) }).kz > 4, "wet feet will do it");
});

test("each step breaks the film of rain on stone and planks, not on earth", () => {
  assert.ok(go(body(), [[2, 3]], { wet: 1 }).of(RING).length > 5);
  assert.ok(go(body(), [[2, 3]], { wet: 1, under: "wood" }).of(RING).length > 5);
  assert.equal(go(body(), [[2, 3]], { wet: 1, under: "dirt" }).marks.length, 0);
});

test("nobody is carried over an edge", () => {
  const who = me();
  go(body({ who }), [[6.4, 1], [0, 1]], { wet: 1, ground: (_x, z) => (z > 6.9 ? -1 : 0) });
  assert.equal(who.kz, 0);
});

test("another player's slide is marked here too, and nothing of theirs is touched; foes keep their feet", () => {
  const who = { cid: "b" };
  assert.equal(go(body({ who }), [[6.4, 1], [0, 1]], { wet: 1 }).of(SLICK).length, 1);
  assert.deepEqual(who, { cid: "b" });
  assert.equal(go(body({ who: { kind: "wolf", kx: 0, kz: 0 } }), [[6.4, 1], [0, 1]], { wet: 1 }).of(SLICK).length, 0);
});

test("a slide seen from another screen, slowing as it goes, is known for one and marked where it ended", () => {
  const at = body({ who: { cid: "b" } });
  // as Game moves them: their own speed dies at 14 a second, the push at 9
  const slide: [number, number][] = Array.from({ length: 40 }, (_, i) => [6.4 * Math.exp((-14 * i) / 60) + 5.4 * Math.exp((-9 * i) / 60) * Math.min(1, i / 3), 1 / 60]);
  const m = go(at, [[6.4, 1], ...slide, [0, 0.6]], { wet: 1 }).of(SLICK);
  assert.equal(m.length, 1);
  assert.ok(Math.abs(m[0].z + m[0].long - at.z) < 0.35, `ends ${m[0].z + m[0].long}, stands ${at.z}`);
});

test("another player held up by the line and then caught up has not slipped, and their real stop still counts", () => {
  const w = () => body({ who: { cid: "b" } });
  const lag: [number, number][] = [[6.4, 1], [0, 0.2], [20, 0.08], [6.4, 1]];
  assert.equal(go(w(), lag, { wet: 1 }).of(SLICK).length, 0);
  const at = w();
  const real = go(at, [...lag, [0, 1]], { wet: 1 }).of(SLICK);
  assert.equal(real.length, 1);
  assert.ok(Math.abs(real[0].z - at.z) < 1, "where they came to rest");
});

test("out of your own eyes the wake runs on ahead, where it can be seen; everyone else's is as it was", () => {
  const seen = (eye: boolean) => { const b = body({ who: me(), eye }); const r = go(b, [[4.4, 1]], { deep: () => 0.4 }); return r.marks.filter((m) => m.z > b.z + 1).length; };
  assert.equal(seen(false), 0);
  assert.ok(seen(true) >= 2);
  const other = go(body({ who: { cid: "b" } }), [[4.4, 1]], { deep: () => 0.4 }).marks;
  assert.ok(other.every((m) => !m.afloat));
});

test("your own slide lays its mark ahead of you, but not out over an edge, and carries you no further for it", () => {
  const slide = (eye: boolean, edge = 99) => { const who = me(); const r = go(body({ who, eye }), [[6.4, 1], [0, 1]], { wet: 1, ground: (_x, z) => (z > edge ? -1 : 0) }); return { n: r.of(SLICK).length, kz: who.kz }; };
  const [third, first] = [slide(false), slide(true)];
  assert.deepEqual([third.n, first.n], [1, 2]);
  assert.equal(first.kz, third.kz);
  const ledge = slide(true, 8.2);
  assert.equal(ledge.n, 1);
  assert.equal(ledge.kz, third.kz, "the slide itself is the same");
});

test("wet steps splash in view on planks, and never past their end", () => {
  const ahead = (edge: number) => { const b = body({ who: me(), eye: true }); return go(b, [[4, 1]], { wet: 1, under: "wood", ground: (_x, z) => (z > edge ? -1 : 0) }).of(RING); };
  assert.ok(ahead(99).some((m) => m.z > 4.5));
  assert.ok(ahead(4.2).every((m) => m.z <= 4.2));
});

test("water keeps no footprint", () => {
  const t = new Tracks();
  const w = body({ wade: 0.4 });
  let n = 0;
  for (let i = 0; i < 120; i++) { w.z += 0.08; n += t.step([w], 5 + i / 60, () => "dirt", flat).length + t.slides.length; }
  assert.equal(n, 0);
});

test("the water's height is read off what is drawn: a sloping creek, a marsh of two triangles, a moved mesh", () => {
  const root = new THREE.Group();
  const land = new THREE.Group();
  land.position.set(100, 0, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 0, 3, 1, 0, 0, 2, 10, 3, 2, 10], 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  land.add(tag(new THREE.Mesh(g), "water"));
  const marsh = tag(new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2)), "water");
  marsh.position.set(1000, -0.5, 0);
  root.add(land, marsh, new THREE.Mesh(g));
  const s = new Shallows();
  s.survey(root);
  s.survey(root);
  assert.ok(Math.abs(s.at(101.5, 5) - 1.5) < 1e-6);
  assert.ok(Math.abs(s.at(1100, 90) + 0.5) < 1e-6);
  assert.equal(s.at(1.5, 5), -Infinity, "what is not water is not");
});

test("the wake costs a draw call only while it shows", () => {
  const scene = new THREE.Group();
  const water = tag(new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2)), "water");
  water.position.y = 0.4;
  scene.add(water);
  const c = new ContactShadows(scene);
  const w = { ...body(), yaw: 0 };
  let now = 5;
  const look = () => c.update([w], flat, 0.7, { now, day: 1, rain: 0, under: () => "dirt" });
  look();
  assert.equal(scene.children.length, 2);
  for (let i = 0; i < 60; i++) { w.z += 0.07; now += 1 / 60; look(); }
  const wakes = scene.getObjectByName("wakes") as THREE.InstancedMesh;
  assert.ok(wakes.visible && wakes.count > 0 && wakes.count <= 200);
  assert.ok(wakes.renderOrder > 2, "over the water");
  w.z = 100;
  now += 20;
  look();
  assert.ok(!wakes.visible);
  // in first person there is no body to throw a shadow
  const shadow = () => [...(scene.children[1] as THREE.InstancedMesh).instanceMatrix.array.slice(0, 16)].some((v) => v !== 0);
  assert.ok(shadow());
  c.update([{ ...w, eye: true }], flat, 0.7, { now, day: 1, rain: 0, under: () => "dirt" });
  assert.ok(!shadow());
  c.dispose();
  assert.equal(scene.children.length, 1);
});
