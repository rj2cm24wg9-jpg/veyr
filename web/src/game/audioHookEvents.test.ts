import assert from "node:assert/strict";
import { test } from "node:test";
import { isPortalArch, LOW_HEALTH, lowHealthCue, meleeImpact } from "./audioHookEvents.ts";

test("low-health audio enters at the HUD threshold and rearms after recovery", () => {
  assert.equal(lowHealthCue(false, LOW_HEALTH), false);
  assert.equal(lowHealthCue(false, LOW_HEALTH - 0.01), true);
  assert.equal(lowHealthCue(true, 0.37), true);
  assert.equal(lowHealthCue(true, 0.40), false);
  assert.equal(lowHealthCue(false, 0.37), false);
  assert.equal(lowHealthCue(true, 0), false);
});

test("only known plate and mail contacts replace the generic melee impact", () => {
  const at = { pos: { x: 1, y: 2, z: 3 } };
  for (const target of ["finlay", "warlord", "arm_steel_chest", "arm_bk_chest"]) {
    assert.deepEqual(meleeImpact(target, at), { type: "armour-impact", material: "plate", at });
  }
  assert.deepEqual(meleeImpact("arm_iron_chest", at), { type: "armour-impact", material: "mail", at });
  for (const target of [undefined, "wolf", "soldier", "arm_leather_chest"]) assert.equal(meleeImpact(target, at), undefined);
});

test("portal beds belong to the Burger Land arches, not ordinary doors or roads", () => {
  for (const id of ["over_burger", "burger_over"]) assert.equal(isPortalArch(id), true);
  for (const id of ["over_castle", "over_kingdom", "keep_waste"]) assert.equal(isPortalArch(id), false);
});
