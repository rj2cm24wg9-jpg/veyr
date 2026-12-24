import { test } from "node:test";
import assert from "node:assert/strict";
import { homesteadHint, levelHint, levelProgress, materialHint, nextStep, ownedNote, stationHint } from "./materialHint.ts";
import { BASE_RECIPES, RECIPES } from "../game/data/items.ts";

test("every ingredient of every recipe says where to get it", () => {
  const missing = [...new Set([...RECIPES, ...BASE_RECIPES].flatMap((r) => r.inputs.map((i) => i.id)))].filter((id) => !materialHint(id));
  assert.deepEqual(missing, []);
});

test("the early ladder reads as the next step", () => {
  assert.equal(materialHint("mat_flint"), "Gather in Hearthfen");
  assert.equal(materialHint("mat_copper"), "Mine in Hearthfen with a Stone Pick");
  assert.equal(materialHint("mat_oak"), "Chop in Hearthfen with a Stone Hatchet");
  assert.equal(materialHint("wpn_stone_pick"), "Make it at the workbench · also sold at Corrin's Stall");
  // iron ore wants an Iron Pick, which is made of iron: the first of it is bought
  assert.equal(materialHint("mat_iron"), "Sold at Holt's Smithy");
});

test("earth and deep rock come out of the ground, with the pick the layer asks for", () => {
  assert.equal(materialHint("mat_sand"), "Dig under the grass in Hearthfen");
  assert.equal(materialHint("mat_granite"), "Mine in the Granite Deep with a Copper Pick");
  assert.match(materialHint("mat_slate", { zone: "over", items: [{ id: "wpn_iron_pick", equipped: true }] })!, /^Mine in the Slate Halls with your Iron Pick/);
  assert.equal(materialHint("mat_stone"), "Gather in Hearthfen");
});

test("hunting hints send you to the herd, not the bear or the night", () => {
  assert.match(materialHint("mat_leather")!, /^Dropped by Deer in Hearthfen/);
  assert.match(materialHint("mat_meat")!, /^Dropped by Deer in Hearthfen/);
  assert.match(materialHint("mat_bone")!, /^Dropped by Forest Wolf in Hearthfen/);
  assert.doesNotMatch(materialHint("mat_grave_dust")!, /at night/);
});

test("a hint fits a phone line: short land names, and no shop in another land", () => {
  assert.equal(materialHint("mat_wood"), "Gather in Hearthfen");
  assert.equal(materialHint("mat_leather"), "Dropped by Deer in Hearthfen · also sold at Corrin's Stall");
  assert.equal(materialHint("herb_marigold"), "Gather in the Medieval Kingdom · also sold at Harrenvale Market");
});

test("the caves' own materials: a pick you can have first, and creatures by name", () => {
  assert.equal(materialHint("mat_emberite"), "Mine a seam in Emberdeep with a Fangbreaker Pickaxe");
  assert.match(materialHint("mat_spider_silk")!, /^Dropped by Cave Spider in/);
  for (const r of RECIPES) for (const i of r.inputs) assert.doesNotMatch(materialHint(i.id)!, /_/, i.id);
});

test("every station a recipe asks for says where to walk, the one in this land first", () => {
  for (const r of RECIPES) if (r.station !== "hand") assert.ok(stationHint(r.station), r.id + " at " + r.station);
  assert.equal(stationHint("forge", "over"), "Mara's Forge in Hearthfen");
  assert.equal(stationHint("forge", "kingdom"), "Holt's Forge in the Medieval Kingdom");
  assert.equal(stationHint("bench"), "the Workbench in Hearthfen");
  assert.equal(stationHint("hand"), null);
});

test("a homestead recipe names the piece and where, or the upgrade when the piece is underfoot", () => {
  assert.equal(homesteadHint("Home Forge · Tier 1", []), "Craft this at your Home Forge in Hearthfen. None yet? Open Homestead");
  assert.equal(homesteadHint("Home Forge · Tier 2", []), "Craft this at your Tier 2 Home Forge in Hearthfen. None yet? Open Homestead");
  assert.equal(homesteadHint("Home Forge · Tier 2", ["Home Forge"]), "Upgrade this Home Forge to Tier 2: it is in the list");
  assert.equal(homesteadHint("Home Forge · Tier 1", ["Home Forge"]), "Craft this at your Home Forge in Hearthfen. None yet? Open Homestead");
});

const carrying = (zone: "over" | "kingdom" | "hunt", ...items: [string, boolean][]) => ({ zone, items: items.map(([id, equipped]) => ({ id, equipped })) });

test("a hint looks in this land first, and says what to do when the tool is missing or yours", () => {
  assert.equal(materialHint("mat_wood", carrying("kingdom")), "Gather in the Medieval Kingdom · also sold at Harrenvale Market");
  assert.equal(materialHint("mat_wood", carrying("over")), "Gather in Hearthfen");
  assert.match(materialHint("mat_copper", carrying("over")) ?? "", /^First make a Stone Pick, then mine in Hearthfen/);
  assert.match(materialHint("mat_copper", carrying("over", ["wpn_stone_pick", false])) ?? "", /^Mine in Hearthfen with your Stone Pick/);
});

const bag = (...items: [string, number, boolean?][]) => ({ zone: "over" as const, items: items.map(([id, count, equipped]) => ({ id, count, equipped: !!equipped })) });

test("a tool you carry leads on to the next one: what it still wants, then where to make it", () => {
  assert.equal(nextStep("wpn_stone_pick", bag()), null);
  assert.equal(nextStep("wpn_stone_pick", bag(["wpn_stone_pick", 1])), "Next, a Copper Pick at level 2: Copper 0/4. Mine in Hearthfen with your Stone Pick");
  assert.equal(nextStep("wpn_stone_pick", bag(["wpn_stone_pick", 1], ["mat_copper", 4], ["mat_wood", 2])), "Next: craft a Copper Pick at Mara's Forge in Hearthfen");
  assert.match(nextStep("wpn_stone_pick", bag(["wpn_stone_pick", 1], ["mat_copper", 4], ["mat_wood", 2]), () => "at level 2") ?? "", /, at level 2$/);
  assert.match(nextStep("wpn_copper_pick", bag(["wpn_copper_pick", 1])) ?? "", /^Next, an Iron Pick at level 5: /);
  assert.equal(nextStep("wpn_stone_pick", bag(["wpn_stone_pick", 1], ["wpn_copper_pick", 1])), null);
  assert.equal(nextStep("wpn_stone_knife", bag(["wpn_stone_knife", 1])), null);
});

test("seam ore with the pick still in the bag says to equip it", () => {
  assert.match(materialHint("mat_silver", bag(["wpn_iron_pick", 1])) ?? "", /^Equip your Iron Pick, then mine a seam in /);
  assert.match(materialHint("mat_silver", bag(["wpn_iron_pick", 1, true])) ?? "", /^Mine a seam in .* with your Iron Pick/);
});

test("a level lock says how much experience is left and where it comes from", () => {
  assert.equal(levelHint(2, { level: 1, xp: 40, xpHi: 100 }), "at level 2: 60 XP more from fights or tasks");
  assert.equal(levelHint(9, { level: 1, xp: 40, xpHi: 100 }), "at level 9: fights and tasks give XP");
});

test("where buying is the only way, the line says the price against the purse", () => {
  assert.equal(materialHint("mat_iron", { zone: "over", items: [], crowns: 5 }), "Sold at Holt's Smithy past the Green Gate, 14 crowns each. You have 5");
  assert.equal(materialHint("mat_iron"), "Sold at Holt's Smithy");
});

test("a level lock shows progress and ways to earn it that need no fight", () => {
  const me = { level: 1, xp: 0, xpLo: 0, xpHi: 100, zone: "over" as const };
  assert.deepEqual(levelProgress(2, me, "Speak to Tanic"), { bar: "Level 2: 0/100 XP from tasks or fights", part: 0, earn: "Earn it: Speak to Tanic (task, 80 XP), or give Old Penn 4 fibre (0/4) for 60 XP, once" });
  // the errand alone is enough for what is left after the first quest
  assert.equal(levelProgress(2, { ...me, xp: 80, items: [{ id: "mat_fibre", count: 6 }] }, "Speak to Sera").earn, "Earn it: give Old Penn 4 fibre (4/4) for 60 XP, once");
  assert.equal(levelProgress(9, me).part, null);
});

test("gear already carried says where it is, materials and the rest say nothing", () => {
  assert.equal(ownedNote("wpn_copper_pick", [{ id: "wpn_copper_pick", equipped: false }]), "Yours: in your bag");
  assert.equal(ownedNote("wpn_copper_pick", [{ id: "wpn_copper_pick", equipped: true }]), "Yours: in your hand");
  assert.equal(ownedNote("wpn_copper_pick", [{ id: "wpn_stone_pick", equipped: true }]), null);
  assert.equal(ownedNote("mat_fibre", [{ id: "mat_fibre", equipped: false }]), null);
});

test("armour names the next step up in the same slot", () => {
  const worn = (id: string) => ({ zone: "over" as const, items: [{ id, equipped: true }] });
  assert.match(nextStep("arm_stump_shield", worn("arm_stump_shield")) ?? "", /^Next, an Oak Round Shield: /);
  assert.match(nextStep("arm_leather_head", worn("arm_leather_head")) ?? "", /^Next, a Delver's Lamp-Helm at level 3: Dusk Quartz 0\/3\. /);
  assert.equal(nextStep("arm_leather_head", { zone: "over", items: [{ id: "arm_leather_head", equipped: false }, { id: "arm_iron_head", equipped: true }] }), null);
});

test("with coin for it, leather points at the counter before the hunt", () => {
  assert.equal(materialHint("mat_leather", { zone: "over", items: [], crowns: 15 }), "Sold at Corrin's Stall, 4 crowns each. You have 15");
  assert.match(materialHint("mat_leather", { zone: "over", items: [], crowns: 0 }) ?? "", /^Dropped by Deer/);
});

test("iron from Hearthfen says it is past the gate, from Harrenvale it does not", () => {
  const at = (zone: "over" | "kingdom") => materialHint("mat_iron", { zone, items: [], crowns: 17 });
  assert.equal(at("over"), "Sold at Holt's Smithy past the Green Gate, 14 crowns each. You have 17");
  assert.equal(at("kingdom"), "Sold at Holt's Smithy, 14 crowns each. You have 17");
});

test("steel says both routes: what to forge it from and what Holt charges", () => {
  const at = (zone: "over" | "kingdom") => materialHint("mat_steel", { zone, items: [], crowns: 12 });
  assert.equal(at("kingdom"), "Forge (2 Iron + 1 Coal, level 6) or buy at Holt's Smithy, 40 crowns");
  assert.match(at("over") ?? "", /or buy at Holt's Smithy past the Green Gate, 40 crowns$/);
});

test("a tool made from a boss trophy names the fight and the rest of it", () => {
  // grave iron's makeable pick is the Emberite Pick; black iron cannot start there, because that pick is made of black iron
  const at = (...items: string[]) => materialHint("mat_grave_iron", { zone: "kingdom", items: items.map((id) => ({ id, equipped: false, count: 1 })) }) ?? "";
  assert.equal(at(), "First make an Emberite Pick, then mine in the Undead Wasteland beyond Finlay");
  assert.equal(at("mat_boe_fang"), "First make an Emberite Pick, then mine in the Undead Wasteland beyond Finlay");
  assert.equal(materialHint("mat_black_iron", { zone: "kingdom", items: [] }), "Beat Boe, make a Fangbreaker Pickaxe (+2 Steel, 2 Wood), mine past the causeway");
  assert.equal(materialHint("mat_black_iron", { zone: "kingdom", items: [{ id: "mat_boe_fang", equipped: false, count: 1 }] }), "Make a Fangbreaker Pickaxe (Boe's Fang, 2 Steel, 2 Wood), mine past the causeway");
});

test("a boss trophy says where its boss is", () => {
  assert.equal(materialHint("mat_boe_fang"), "Won from Boe in the Royal Kennels");
});

test("a land still shut says what opens the way, and one already entered does not", () => {
  const at = (id: string, zone: "kingdom" | "waste" | "mire") => materialHint(id, { zone, items: [{ id: "wpn_fangbreaker", equipped: true, count: 1 }] }) ?? "";
  assert.equal(at("mat_grave_iron", "kingdom"), "Mine in the Undead Wasteland beyond Finlay with your Fangbreaker Pickaxe");
  assert.equal(at("mat_grave_iron", "waste"), "Mine in the Undead Wasteland with your Fangbreaker Pickaxe");
  assert.equal(at("mat_black_iron", "kingdom"), "Mine in the Dark Mire past the causeway with your Fangbreaker Pickaxe");
  assert.equal(at("mat_black_iron", "mire"), "Mine in the Dark Mire with your Fangbreaker Pickaxe");
});

test("every level above the first is said, and a cuirass takes an article", () => {
  const bag = (id: string) => ({ zone: "kingdom" as const, items: [{ id, equipped: true, count: 1 }] });
  assert.match(nextStep("arm_cloth", bag("arm_cloth")) ?? "", /^Next, a Leather Jerkin at level 2: /);
  assert.match(nextStep("arm_iron_chest", bag("arm_iron_chest")) ?? "", /^Next, a Steel Cuirass at level 7: /);
});
