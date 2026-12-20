import assert from "node:assert/strict";
import test from "node:test";
import { MOB_SPAWNS } from "../data/world.ts";
import { CUTPURSE_CROSSCUT, CUTPURSE_RETREAT, CUTPURSE_SLASH_TELL, cutpurseMove, isWestRiseCutpurse } from "./westRiseCutpurse.ts";

test("only the West Rise bandit uses the Cutpurse rules", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind, , , zone]) => isWestRiseCutpurse(kind, key, zone)),
    [["kb6", "bandit", -92, 22, "kingdom"]]);
  assert.equal(isWestRiseCutpurse("deserter", "kb6", "kingdom"), false);
  assert.equal(isWestRiseCutpurse("bandit", "kb6", "over"), false);
});

test("each crosscut requires the short retreat once the Cutpurse reaches half HP", () => {
  assert.equal(cutpurseMove(28, 55, null), "slash");
  assert.equal(cutpurseMove(27.5, 55, null), "retreat");
  assert.equal(cutpurseMove(27, 55, CUTPURSE_RETREAT.seconds), "retreat");
  assert.equal(cutpurseMove(27, 55, 0), "crosscut");
  assert.equal(cutpurseMove(27, 55, null), "retreat");
  assert.ok(CUTPURSE_RETREAT.seconds > 0 && CUTPURSE_RETREAT.seconds < 0.5);
});

test("slash and guard-bypassing crosscut have distinct forward-facing tells", () => {
  assert.equal(CUTPURSE_SLASH_TELL.tellYawOffset, Math.PI);
  assert.equal(CUTPURSE_CROSSCUT.tellYawOffset, Math.PI);
  assert.ok(CUTPURSE_CROSSCUT.tell > CUTPURSE_SLASH_TELL.tell);
  assert.equal(CUTPURSE_CROSSCUT.shape, 1);
  assert.notEqual(CUTPURSE_CROSSCUT.color, 0xd9663a);
  assert.equal(CUTPURSE_CROSSCUT.unblockable, true);
});
