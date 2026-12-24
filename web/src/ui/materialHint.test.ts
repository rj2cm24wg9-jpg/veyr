import { test } from "node:test";
import assert from "node:assert/strict";
import { homesteadHint, materialHint, stationHint } from "./materialHint.ts";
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
