import { test } from "node:test";
import assert from "node:assert/strict";
import { gearCompare } from "./gearCompare.ts";

const worn = (...ids: string[]) => ids.map((id) => ({ id, equipped: true }));
const carried = (...ids: string[]) => ids.map((id) => ({ id, equipped: false }));

test("a higher tier of armour names the gain over the piece worn", () => {
  assert.deepEqual(gearCompare("arm_iron_chest", worn("arm_leather_chest")), { tone: "up", text: "+4 defence over your Leather Jerkin" });
  assert.deepEqual(gearCompare("arm_leather_chest", worn("arm_iron_chest")), { tone: "down", text: "-4 defence against your Iron Mail" });
  assert.deepEqual(gearCompare("arm_iron_chest", carried("arm_steel_chest")), { tone: "up", text: "+9 defence over an empty slot" });
});

test("the piece already worn, and things that are not gear, say nothing", () => {
  assert.equal(gearCompare("arm_iron_chest", worn("arm_iron_chest")), null);
  assert.equal(gearCompare("mat_iron", worn("arm_iron_chest")), null);
  assert.equal(gearCompare("cons_bandage", []), null);
  assert.equal(gearCompare("no_such_item", []), null);
});

test("weapons compare damage with the one in hand, or bare fists", () => {
  assert.equal(gearCompare("wpn_steel_sword", worn("wpn_iron_sword"))?.text, "+7 damage over your Iron Sword");
  assert.equal(gearCompare("wpn_iron_sword", [])?.tone, "up");
});

test("a shield is not counted in the Defence total, so its line says so", () => {
  assert.match(gearCompare("arm_iron_shield", [])!.text, /shield defence/);
});

test("a pick says which ores it opens beyond the best one carried", () => {
  const iron = gearCompare("wpn_iron_pick", carried("wpn_copper_pick"))!;
  assert.equal(iron.tone, "up");
  assert.match(iron.text, /^Lets you mine .*Iron/);
  assert.doesNotMatch(iron.text, /Copper/);
  assert.deepEqual(gearCompare("wpn_stone_pick", carried("wpn_iron_pick")), { tone: "down", text: "Opens less rock than your Iron Pick" });
});
