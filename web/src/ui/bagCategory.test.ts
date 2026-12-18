import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAY_ITEMS as ITEMS } from "../game/data/items.ts";
import { BAG_CATS, RESOURCE_IDS, bagCategory, inBagCategory } from "./bagCategory.ts";

test("every resource id is a real material", () => {
  for (const id of RESOURCE_IDS) assert.equal(ITEMS[id]?.kind, "mat", id);
});

test("every category icon is a real item", () => {
  for (const [, , icon] of BAG_CATS) if (icon) assert.ok(ITEMS[icon], icon);
});

test("every carried item lands in exactly one category besides All", () => {
  const cats = BAG_CATS.map(([c]) => c).filter((c) => c !== "all");
  for (const d of Object.values(ITEMS)) {
    if (d.kind === "coin") continue;
    assert.equal(cats.filter((c) => inBagCategory(c, d.kind, d.id)).length, 1, d.id);
    assert.ok(inBagCategory("all", d.kind, d.id));
  }
});

test("kinds sort as the brief lists them", () => {
  assert.equal(bagCategory("weapon", "wpn_graveiron_sword"), "weapons");
  assert.equal(bagCategory("armour", "arm_gi_chest"), "armour");
  assert.equal(bagCategory("consumable", "cons_bandage"), "consumables");
  assert.equal(bagCategory("mat", "mat_wood"), "resources");
  assert.equal(bagCategory("mat", "mat_steel"), "materials");
  assert.equal(bagCategory("key", "key_crown_shard"), "quest");
  assert.equal(bagCategory("trinket", "trk_hound_bell"), "misc");
});
