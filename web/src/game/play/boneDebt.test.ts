import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BONE_DEBT, catchesBoneDebt, isBoneDebt } from "./boneDebt.ts";

test("Bone Debt only replaces the exact opt-in solo Wasteland skeleton", () => {
  assert.equal(isBoneDebt("1", true, "ws7", "skeleton", "waste"), true);
  assert.equal(isBoneDebt(null, true, "ws7", "skeleton", "waste"), false);
  assert.equal(isBoneDebt("0", true, "ws7", "skeleton", "waste"), false);
  assert.equal(isBoneDebt("1", false, "ws7", "skeleton", "waste"), false);
  assert.equal(isBoneDebt("1", true, "ws8", "skeleton", "waste"), false);
  assert.equal(isBoneDebt("1", true, "ws7", "ghost", "waste"), false);
  assert.equal(isBoneDebt("1", true, "ws7", "skeleton", "citadel"), false);
});

test("the mark can only catch a vulnerable player inside the drawn disk", () => {
  assert.equal(catchesBoneDebt(0, 0), true);
  assert.equal(catchesBoneDebt(BONE_DEBT.radius, 0), true);
  assert.equal(catchesBoneDebt(BONE_DEBT.radius + 0.01, 0), false);
  assert.equal(catchesBoneDebt(0, 0.1), false);
});
