import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTS } from "../data/quests.ts";
import { MOB_SPAWNS } from "../data/world.ts";
import { TWICE_OATHED_ATTACKS, isTwiceOathed, twiceOathedAttack } from "./twiceOathed.ts";

test("only the courtyard Black Guard bg5 is Twice-Oathed", () => {
  assert.deepEqual(
    MOB_SPAWNS.filter(([key, kind, , , zone]) => isTwiceOathed(kind, key, zone)).map(([key]) => key),
    ["bg5"]
  );
  assert.equal(isTwiceOathed("black_guard", "bg5", "citadel"), false);
  assert.equal(isTwiceOathed("keep_knight", "bg5", "keep"), false);
});

test("half health switches a guardable thrust to a delayed, unguardable overhead", () => {
  const [thrust, overhead] = TWICE_OATHED_ATTACKS;
  assert.equal(twiceOathedAttack(86, 170), thrust);
  assert.equal(twiceOathedAttack(85, 170), overhead);
  assert.equal(twiceOathedAttack(84, 170), overhead);
  assert.equal(thrust.shape, 2);
  assert.equal(thrust.unblockable, false);
  assert.equal(overhead.shape, 2);
  assert.ok(overhead.width > thrust.width);
  assert.equal(overhead.hitPose, "heavy");
  assert.equal(overhead.unblockable, true);
  assert.ok(overhead.tell > thrust.tell);
  assert.notEqual(thrust.color, overhead.color);
});

test("The Black Keep still counts three ordinary Black Guard kills", () => {
  assert.ok(QUESTS.find((q) => q.id === "q_keep")?.steps.some(
    (s) => s.k === "kill" && s.kind === "black_guard" && s.n === 3
  ));
});
