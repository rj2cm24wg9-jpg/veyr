import { test } from "node:test";
import assert from "node:assert/strict";
import { gearCompare, shopView } from "./gearCompare.ts";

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

const bag = (...rows: [string, boolean][]) => rows.map(([id, equipped], i) => ({ uid: `u${i}`, id, equipped }));

test("a shop row sets tier and defence beside the piece worn, marked better or worse", () => {
  const up = shopView("arm_iron_chest", bag(["arm_leather_chest", true]))!;
  assert.equal(up.versus, "Leather Jerkin");
  assert.deepEqual(up.rows, [
    { label: "Tier", yours: 1, theirs: 4, tone: "up" },
    { label: "Defence", yours: 5, theirs: 9, tone: "up" },
  ]);
  assert.equal(up.state, "buy");
  const down = shopView("arm_leather_chest", bag(["arm_iron_chest", true]))!;
  assert.deepEqual(down.rows.map((r) => r.tone), ["down", "down"]);
});

test("once bought the row offers that stack to equip, then says it is on", () => {
  const bought = shopView("arm_iron_chest", bag(["arm_leather_chest", true], ["arm_iron_chest", false]))!;
  assert.equal(bought.state, "equip");
  assert.equal(bought.uid, "u1");
  assert.equal(shopView("arm_iron_chest", bag(["arm_iron_chest", true]))!.state, "wearing");
});

test("an empty slot has no number of yours, and a bought pick is not measured against itself", () => {
  assert.deepEqual(shopView("arm_iron_head", [])!.rows.map((r) => r.yours), [null, null]);
  const pick = shopView("wpn_iron_pick", bag(["wpn_copper_pick", true], ["wpn_iron_pick", false]))!;
  assert.equal(pick.versus, "Copper Pick");
  assert.match(pick.verdict!.text, /^Lets you mine/);
});

test("a swing that costs more stamina is marked worse, not better", () => {
  const rows = shopView("wpn_iron_mace", bag(["wpn_iron_sword", true]))!.rows;
  const stam = rows.find((r) => r.label === "Stamina a swing")!;
  assert.equal(stam.tone, stam.theirs > stam.yours! ? "down" : "up");
});

test("materials and food get no comparison", () => {
  assert.equal(shopView("mat_iron", []), null);
  assert.equal(shopView("cons_bandage", []), null);
});
