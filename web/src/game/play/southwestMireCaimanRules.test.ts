import assert from "node:assert/strict";
import test from "node:test";
import { SOUTHWEST_MIRE_CAIMAN_PROPOSAL, selectSouthwestMireCaimanAttack } from "./southwestMireCaimanRules.ts";

const tail = { name: "tail", tell: 0.7, dmg: 18, shape: 0, size: 2.6, lunge: 0, recover: 1, knock: 2.6 };
const paleBlueTail = { ...tail, ...SOUTHWEST_MIRE_CAIMAN_PROPOSAL.tail };

test("only mc4 uses the pale-blue tail, strictly below half health", () => {
  assert.equal(selectSouthwestMireCaimanAttack(tail, paleBlueTail, "mc4", 81, 160), tail);
  assert.equal(selectSouthwestMireCaimanAttack(tail, paleBlueTail, "mc4", 80, 160), tail);
  assert.equal(selectSouthwestMireCaimanAttack(tail, paleBlueTail, "mc4", 79, 160), paleBlueTail);
  for (const key of ["mc1", "mc2", "mc3", ""]) {
    assert.equal(selectSouthwestMireCaimanAttack(tail, paleBlueTail, key, 79, 160), tail);
  }
});

test("the bite passes through and the tail variant only changes its tell and color", () => {
  const bite = { ...tail, name: "bite" };
  assert.equal(selectSouthwestMireCaimanAttack(bite, paleBlueTail, "mc4", 79, 160), bite);
  assert.equal(selectSouthwestMireCaimanAttack(null, paleBlueTail, "mc4", 79, 160), null);
  assert.deepEqual(paleBlueTail, { ...tail, tell: 1.1, color: 0xaad8ff });
});
