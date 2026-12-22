import assert from "node:assert/strict";
import { test } from "node:test";
import { Object3D, Vector3 } from "three";
import { createStationFires, LIT_SECONDS, stationGeometry, type FireStation } from "./stations.ts";

for (const kind of ["base_furnace", "base_forge"] as FireStation[]) test(`${kind} stands in its cell, feet on the ground`, () => {
  const geo = stationGeometry(kind);
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  assert.ok(Math.abs(min.y) < 0.05 && max.y > 1.6 && max.y < 2.4, `height ${min.y}..${max.y}`);
  assert.ok(min.x > -1.1 && max.x < 1.1 && min.z > -0.7 && max.z < 0.8, JSON.stringify([min, max]));
  assert.ok(geo.getAttribute("position").count / 3 <= 1500);
});

test("a lit station burns out, gives its fire back and never piles up", () => {
  const root = new Object3D(), campfire = new Vector3(), fires = [campfire];
  let puffs = 0;
  const told: [string, number][][] = [];
  const emitter = { emit: () => { puffs++; } };
  const f = createStationFires(root, fires, emitter, emitter, (_, made) => told.push(made));
  f.update(1);
  assert.equal(puffs, 0);
  f.light("a", "base_furnace", { x: 1, y: 0, z: 2 }, Math.PI / 2, "mat_bronze_bar", 2);
  f.light("a", "base_furnace", { x: 1, y: 0, z: 2 }, Math.PI / 2, "mat_bronze_bar", 2);
  f.light("b", "base_forge", { x: 5, y: 0, z: 2 }, 0, "wpn_home_forged_blade", 1);
  assert.equal(puffs, 0, "nothing shows until the panel is closed and the world runs");
  assert.deepEqual([root.children.length, fires.length], [2, 3]);
  assert.ok(fires[1].x > 1.4, "a quarter turn faces the mouth along +x");
  f.keep((key) => key === "a");
  assert.deepEqual(f.lit, ["a"]);
  for (let t = 0; t <= LIT_SECONDS; t++) f.update(1);
  assert.deepEqual(told, [[["mat_bronze_bar", 4]]], "two smelts in one visit are told once, together");
  assert.deepEqual([root.children.length, fires], [0, [campfire]]);
});
