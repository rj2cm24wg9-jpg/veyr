import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { LootPop } from "./lootpop.ts";

const me = { x: 5, y: 0, z: 0 };
const run = (l: LootPop, s: number) => { for (let t = 0; t < s; t += 1 / 60) l.update(1 / 60, me); };

test("each spoil is named once, when it reaches the player, and nothing is drawn after", () => {
  const l = new LootPop(new THREE.Group());
  const got: number[] = [];
  assert.equal(l.mesh.visible, false);
  l.burst(0, 0, 0, [0, 1, 2].map((n) => ({ color: 0xffffff, land: () => got.push(n) })), () => 0);
  run(l, 0.3);
  assert.equal(l.mesh.visible, true);
  assert.equal(l.mesh.count, 3);
  assert.deepEqual(got, []);
  run(l, 2);
  assert.deepEqual(got.sort(), [0, 1, 2]);
  assert.equal(l.mesh.visible, false);
  assert.equal(l.live, 0);
});

test("more than it can draw, or a flush, still names every one", () => {
  const l = new LootPop(new THREE.Group());
  let n = 0;
  l.burst(0, 0, 0, Array.from({ length: 20 }, () => ({ color: 1, land: () => n++ })), () => 0);
  assert.ok(l.mesh.instanceMatrix.count <= 12);
  l.flush();
  assert.equal(n, 20);
  assert.equal(l.mesh.visible, false);
});
