import assert from "node:assert/strict";
import test from "node:test";
import { QUEST_BY_ID } from "../data/quests.ts";
import { MOB_SPAWNS } from "../data/world.ts";
import { interruptsTowerRitual, isTowerNecromancer, towerNecromancerCanUse, TOWER_RITUAL } from "./towerNecromancer.ts";

test("only the eastern tower necromancer uses the ritual and the tower objective still counts two", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind]) => isTowerNecromancer(kind, key)), [["wn1", "necromancer", 96, -70, "waste"]]);
  assert.equal(isTowerNecromancer("ghost", "wn1"), false);
  const objective = QUEST_BY_ID.q_wasteland.steps.find((s) => s.k === "kill" && s.kind === "necromancer");
  assert.ok(objective?.k === "kill");
  assert.equal(objective.n, 2);
});

test("the ritual replaces the original attacks at half of the current HP pool", () => {
  for (const max of [260, 520]) {
    for (const attack of ["soulfire", "claw"]) {
      assert.equal(towerNecromancerCanUse(attack, max / 2 + 1, max), true);
      assert.equal(towerNecromancerCanUse(attack, max / 2, max), false);
    }
    assert.equal(towerNecromancerCanUse(TOWER_RITUAL.name, max / 2 + 1, max), false);
    assert.equal(towerNecromancerCanUse(TOWER_RITUAL.name, max / 2, max), true);
  }
});

test("the caster-centered ritual can be interrupted by a damaging heavy hit only during its tell", () => {
  assert.equal(TOWER_RITUAL.shape, 0);
  assert.equal("target" in TOWER_RITUAL, false);
  assert.equal(interruptsTowerRitual("tell", TOWER_RITUAL.name, true, 1), true);
  assert.equal(interruptsTowerRitual("tell", TOWER_RITUAL.name, false, 10), false);
  assert.equal(interruptsTowerRitual("tell", TOWER_RITUAL.name, true, 0), false);
  assert.equal(interruptsTowerRitual("active", TOWER_RITUAL.name, true, 10), false);
  assert.equal(interruptsTowerRitual("tell", "soulfire", true, 10), false);
});
