import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Group, type Mesh, type MeshBasicMaterial } from "three";
import type { GroundJson, PickupAnswer } from "../../net/exchange.ts";
import { TerrainPickups } from "./terrain-pickups.ts";

const drop: GroundJson = {
  id: "drop", def: "mat_flint", count: 1, mod: null, x: 3, z: 2, terrain: true, zone: "over",
  mine: false, free_in: 2, gone_in: 30,
};
const groundAt = () => 2;
const before = async () => {};

test("only current-zone terrain drops render, and only reachable eligible drops offer a prompt", async () => {
  const pickups = new TerrainPickups();
  const root = new Group();
  let ground = [drop, { ...drop, id: "manual", terrain: false }, { ...drop, id: "mine", zone: "mine" }];
  pickups.bind({ ground: async () => ({ on: false, ground }), pickup: async () => ({ ok: false, why: "gone" }) }, root);
  await pickups.poll("over", groundAt, 1000);
  assert.equal(root.children.length, 1);
  assert.deepEqual(root.children[0].position.toArray(), [3, 2.35, 2]);
  assert.deepEqual(pickups.nearby(3, 2, 2999), []);
  assert.deepEqual(pickups.nearby(3, 2, 3000).map(({ id }) => id), ["drop"]);
  assert.deepEqual(pickups.nearby(6, 2, 3000), []);
  // it lies at 2 m: nobody takes it through the roof of a passage or from the rim of a deep hole
  assert.deepEqual([2, 3, 0.2, -1, 5].map((y) => pickups.nearby(3, 2, 3000, y).length), [1, 1, 1, 0, 0]);
  ground = [];
  await pickups.poll("over", groundAt, 3000);
  assert.equal(root.children.length, 0, "a peer's claim clears the marker on the next poll");
  pickups.dispose();
});

test("a second press cannot claim, and an older ground poll cannot restore a claimed drop", async () => {
  const pickups = new TerrainPickups();
  const root = new Group();
  const owned = [{ ...drop, mine: true }];
  let resolvePoll!: (value: { on: boolean; ground: GroundJson[] }) => void;
  const stale = new Promise<{ on: boolean; ground: GroundJson[] }>((resolve) => { resolvePoll = resolve; });
  let polls = 0, claims = 0;
  const award: PickupAnswer = { ok: true, items: [], got: { def: drop.def, count: 1, mod: null } };
  pickups.bind({
    ground: async () => ++polls === 1 ? { on: false, ground: owned } : stale,
    pickup: async () => { claims++; return award; },
  }, root);
  await pickups.poll("over", groundAt, 1000);
  const oldPoll = pickups.poll("over", groundAt, 3000);
  const firstPress = pickups.claim(drop.id, before);
  assert.equal(await pickups.claim(drop.id, before), undefined);
  assert.deepEqual(await firstPress, award);
  resolvePoll({ on: false, ground: owned });
  await oldPoll;
  assert.equal(root.children.length, 0);
  assert.equal(await pickups.claim(drop.id, before), undefined);
  assert.equal(claims, 1);
  pickups.dispose();
});

test("drops are spoil heaps where the ground can be dug and stay bright markers in a shared realm", async () => {
  const pickups = new TerrainPickups(), root = new Group();
  const from = () => ({ ground: async () => ({ on: false, ground: [drop] }), pickup: async () => ({ ok: false, why: "gone" }) as PickupAnswer });
  const look = () => { const m = root.children[0] as Mesh; return [m.geometry.type, (m.material as MeshBasicMaterial).color.getHex()]; };
  pickups.bind(from(), root, true);
  await pickups.poll("over", groundAt, 1000);
  pickups.setHeap(new BoxGeometry());
  assert.deepEqual(look(), ["BoxGeometry", 0x8a6a48], "a heap already lying there changes when the model arrives");
  pickups.bind(from(), root);
  await pickups.poll("over", groundAt, 1000);
  assert.deepEqual(look(), ["OctahedronGeometry", 0xffbd68]);
  pickups.dispose();
});
