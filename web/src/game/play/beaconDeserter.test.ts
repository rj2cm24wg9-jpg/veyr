import assert from "node:assert/strict";
import test from "node:test";
import { QUEST_BY_ID } from "../data/quests.ts";
import { MOB_SPAWNS } from "../data/world.ts";
import { BEACON_DESERTER_ATTACKS, beaconDeserterAttack, isBeaconDeserter } from "./beaconDeserter.ts";

test("only kd1 uses the elite rules and all three beacon spawns still count as deserters", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind]) => isBeaconDeserter(kind, key)), [["kd1", "deserter", 100, 92, "kingdom"]]);
  assert.equal(isBeaconDeserter("wolf", "kd1"), false);
  assert.equal(isBeaconDeserter("deserter", ""), false);
  assert.deepEqual(MOB_SPAWNS.filter(([, kind]) => kind === "deserter").map(([key]) => key), ["kd1", "kd2", "kd3"]);
  const objective = QUEST_BY_ID.q_patrol.steps.find((s) => s.k === "kill");
  assert.ok(objective?.k === "kill");
  assert.equal(objective.kind, "deserter");
  assert.equal(objective.n, 3);
});

test("the elite switches from spear thrust to sweep at half its current HP pool", () => {
  for (const max of [110, 220]) {
    assert.equal(beaconDeserterAttack(max / 2 + 1, max), "thrust");
    assert.equal(beaconDeserterAttack(max / 2, max), "sweep");
    assert.equal(beaconDeserterAttack(1, max), "sweep");
  }
});

test("the guardable amber line and unblockable red sweep differ in shape and timing", () => {
  const [thrust, sweep] = BEACON_DESERTER_ATTACKS;
  assert.equal(thrust.shape, 2);
  assert.equal("unblockable" in thrust, false);
  assert.equal(sweep.shape, 1);
  assert.equal(sweep.unblockable, true);
  assert.notEqual(thrust.color, sweep.color);
  assert.ok(sweep.tell > thrust.tell && sweep.recover > thrust.recover);
  assert.equal(thrust.lunge, 0);
  assert.equal(sweep.lunge, 0);
});
