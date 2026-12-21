import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../game/data/items.ts";
import { CRAFT_CATS, craftCategory, craftableTimes } from "./craftCategory.ts";

test("every category icon is a real item", () => {
  for (const [, , icon] of CRAFT_CATS) if (icon) assert.ok(PLAY_ITEMS[icon], icon);
});

test("every recipe, field and homestead, lands in a named category", () => {
  const named = new Set(CRAFT_CATS.map(([c]) => c));
  for (const r of [...RECIPES, ...BASE_RECIPES]) {
    assert.ok(PLAY_ITEMS[r.out], r.id);
    assert.ok(named.has(craftCategory(r.out)), r.id);
  }
});

test("picks are tools, swords are weapons", () => {
  assert.equal(craftCategory("wpn_stone_pick"), "tools");
  assert.equal(craftCategory("wpn_stone_knife"), "weapons");
  assert.equal(craftCategory("cons_bandage"), "consumables");
  assert.equal(craftCategory("mat_steel"), "materials");
  assert.equal(craftCategory("arm_home_buckler"), "armour");
});

test("craftable times is the scarcest material", () => {
  assert.equal(craftableTimes([{ n: 2, have: 5 }, { n: 1, have: 1 }]), 1);
  assert.equal(craftableTimes([{ n: 2, have: 8 }, { n: 1, have: 9 }]), 4);
  assert.equal(craftableTimes([{ n: 2, have: 1 }]), 0);
  assert.equal(craftableTimes([]), 0);
});
