import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ROCKING_HORSE_PROPOSAL, selectHorseAttack } from "./rockingHorseRules.ts";

const charge = { name: "charge", tell: 1 };
const buck = { name: "buck", tell: 0.6 };
const locked = ROCKING_HORSE_PROPOSAL.charge;

test("Rocking Horse replaces the charge only when choosing a move at or below half HP", () => {
  assert.equal(selectHorseAttack(charge, locked, 61, 120), charge);
  assert.equal(selectHorseAttack(charge, locked, 60, 120), locked);
  assert.equal(selectHorseAttack(charge, locked, 1, 120), locked);
  assert.equal(selectHorseAttack(buck, locked, 60, 120), buck);
  assert.equal(selectHorseAttack(null, locked, 60, 120), null);
});

test("the proposed lane warns for longer and commits to its direction earlier", () => {
  assert.ok(locked.tell > charge.tell);
  assert.ok(locked.tell * ROCKING_HORSE_PROPOSAL.trackUntil < charge.tell * 0.7);
  assert.ok(locked.tell * (1 - ROCKING_HORSE_PROPOSAL.trackUntil) > charge.tell * 0.3);
});

test("Rocking Horse appends its charge variant after both existing snapshot indices", () => {
  const source = readFileSync(new URL("./mobs.ts", import.meta.url), "utf8");
  const config = source.slice(source.indexOf("  horse: {"), source.indexOf("  deer: {"));
  assert.deepEqual(
    [...config.matchAll(/horseCharge|A\(\{ name: "(\w+)"|horsePhaseTwoCharge/g)].map((match) => match[1] ?? match[0]),
    ["horseCharge", "buck", "horsePhaseTwoCharge"],
  );
});
