import assert from "node:assert/strict";
import test from "node:test";
import { MOB_SPAWNS } from "../data/world.ts";
import { REEDJAW_BITE_TELL, REEDJAW_SWEEP, isChapelReedjaw, reedjawAttackIndex } from "./chapelReedjaw.ts";

test("only the crocodile east of the chapel uses the Reedjaw rules", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind, , , zone]) => isChapelReedjaw(kind, key, zone)),
    [["mc1", "croc", 60, 10, "mire"]]);
  assert.equal(isChapelReedjaw("croc", "mc2", "mire"), false);
  assert.equal(isChapelReedjaw("croc", "mc1", "hunt"), false);
  assert.equal(isChapelReedjaw("drowned", "mc1", "mire"), false);
});

test("Reedjaw switches from bite to tail sweep at half HP, inclusive", () => {
  assert.equal(reedjawAttackIndex(81, 160), 0);
  assert.equal(reedjawAttackIndex(80, 160), 1);
  assert.equal(reedjawAttackIndex(79, 160), 1);
});

test("the bite tell faces forward and the delayed circular sweep bypasses guard", () => {
  assert.equal(REEDJAW_BITE_TELL.tellYawOffset, Math.PI);
  assert.equal(REEDJAW_SWEEP.shape, 0);
  assert.equal(REEDJAW_SWEEP.lunge, 0);
  assert.ok(REEDJAW_SWEEP.tell > 0.95);
  assert.notEqual(REEDJAW_SWEEP.color, 0xd9663a);
  assert.equal(REEDJAW_SWEEP.unblockable, true);
});
