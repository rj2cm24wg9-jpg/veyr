// Hearthfen's evening: who lights what, the way home round the houses, and lights that wait for whoever lights them.
//   node --experimental-strip-types --test src/game/play/village-dusk.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Crowd, CROWD_BUDGET } from "./crowd.ts";
import { HEARTHFEN_LIFE } from "./village-life.ts";
import { EVENINGS, HOMES, LAMPS, VillageLights, burns, underLamp, wayHome, type LampId } from "./village-dusk.ts";

test("every villager has a home, and Low's few people light every lantern once", () => {
  for (const j of HEARTHFEN_LIFE) assert.ok(HOMES[EVENINGS[j.id].home], j.id);
  const low = HEARTHFEN_LIFE.slice(0, CROWD_BUDGET.low.people).flatMap((j) => EVENINGS[j.id].lamps ?? []);
  assert.deepEqual([...low].sort(), Object.keys(LAMPS).sort());
});

test("lights are as they always were by day and late at night, and wait to be lit in between", () => {
  for (const lamp of [true, false]) {
    assert.ok(burns(lamp, false, 12) && burns(lamp, false, 23) && burns(lamp, false, 2));
    assert.ok(!burns(lamp, false, 19.5) && burns(lamp, true, 19.5));
  }
});

test("the way home goes round a wall, and says so when there is none", () => {
  const wall = (x: number, z: number) => !(Math.abs(x) < 1 && z < 10);
  const way = wayHome({ x: -8, z: 0 }, { x: 8, z: 0 }, wall)!;
  assert.deepEqual(way.at(-1), { x: 8, z: 0 });
  let at = { x: -8, z: 0 };
  for (const p of way) {
    for (let k = 0; k <= 50; k++) assert.ok(wall(at.x + ((p.x - at.x) * k) / 50, at.z + ((p.z - at.z) * k) / 50));
    at = p;
  }
  assert.equal(wayHome({ x: -8, z: 0 }, { x: 8, z: 0 }, (x) => Math.abs(x) > 1), null);
});

/** the village as the lights see it: a glow at every lantern and one window per home, and one pane mesh */
function village() {
  const scene = new THREE.Scene(), root = new THREE.Group();
  scene.add(root);
  const lamps = (Object.keys(LAMPS) as LampId[]).map((k) => new THREE.Vector3(LAMPS[k].x, 2.1, LAMPS[k].z + 0.6));
  const spots = [...lamps, ...Object.values(HOMES).map((h) => new THREE.Vector3(h.house.x + 2, 1.6, h.house.z)), new THREE.Vector3(80, 2, 80)];
  const g = new THREE.BufferGeometry().setFromPoints(spots);
  g.setAttribute("gcolor", new THREE.BufferAttribute(new Float32Array(spots.length * 3).fill(0.5), 3));
  scene.add(new THREE.Points(g));
  const pane = new THREE.BufferGeometry().setFromPoints(spots);
  pane.setAttribute("color", new THREE.BufferAttribute(new Float32Array(spots.length * 3).fill(1), 3));
  const m = new THREE.Mesh(pane, new THREE.MeshStandardMaterial());
  m.name = "window";
  root.add(m);
  return { root, lamps, glow: g.getAttribute("gcolor"), pane: pane.getAttribute("color"), n: spots.length };
}

test("a lantern goes dark at dusk, comes on when lit, and gives its real light back", () => {
  const v = village(), all = v.lamps.length;
  const L = new VillageLights(v.root, v.lamps);
  L.update(1, 12);
  assert.equal(v.lamps.length, all);
  for (let i = 0; i < 100; i++) L.update(0.1, 19);
  assert.equal(v.lamps.length, 0);
  assert.equal(v.glow.getX(0), 0);
  assert.equal(v.pane.getX(0), 0);
  assert.equal(v.glow.getX(v.n - 1), 0.5, "a light outside the village is left alone");
  L.light("gate");
  for (let i = 0; i < 20; i++) L.update(0.1, 19);
  assert.equal(v.lamps.length, 1);
  assert.equal(L.roll()["lamp:gate"], 1);
  assert.equal(L.roll()["lamp:well"], 0);
  for (let i = 0; i < 20; i++) L.update(0.1, 23);
  assert.equal(v.lamps.length, all, "all lit by night, whoever was late");
});

test("an evening on Low: every lantern lit by hand, everyone home, and out again in the morning", () => {
  const v = village();
  const crowd = new Crowd(v.root, "over", [], "low", "t", () => 0, HEARTHFEN_LIFE);
  const free = (x: number, z: number) => ({ x, z }), away = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  const run = (from: number, to: number) => { for (let h = from; h < to; h += 0.1 / 90) crowd.update(0.1, false, true, () => 0, free, away, cam, h, v.lamps); };
  run(18.5, 18.8);
  assert.ok(crowd.roll().every((p) => p.day === "out"));
  run(18.8, 20.35);
  const lit = crowd.lights!.roll();
  for (const k of Object.keys(LAMPS)) assert.equal(lit["lamp:" + k], 1, `${k} lit before the hour lights it`);
  run(20.35, 20.9);
  assert.ok(crowd.roll().every((p) => p.day === "in" && !p.show), JSON.stringify(crowd.roll()));
  run(6.3, 6.4);
  assert.ok(crowd.roll().every((p) => p.day === "out" && p.show));
  crowd.dispose();
});

test("a lantern is reached from the green side, within arm's length", () => {
  for (const k of Object.keys(LAMPS) as LampId[]) {
    const s = underLamp(k);
    assert.ok(Math.hypot(s.x, s.z) < Math.hypot(LAMPS[k].x, LAMPS[k].z));
  }
});
