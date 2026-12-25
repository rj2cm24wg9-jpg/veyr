import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRAFT_CATS } from "./craftCategory.ts";
import { craftCategoryLabel } from "./craftCategoryLabel.ts";

// Category tabs showed a name and a bare count. Selection was a class
// and aria-pressed only, so hover said nothing and the name never said
// which category it was or whether that tab was the one in use.

test("a category name says the tab, how many recipes it holds, and that it is not selected", () => {
  assert.equal(craftCategoryLabel("Weapons", 1, false), "Weapons, 1 recipe, not selected");
  assert.equal(craftCategoryLabel("Weapons", 4, false), "Weapons, 4 recipes, not selected");
  assert.equal(craftCategoryLabel("All", 0, false), "All, 0 recipes, not selected");
  assert.equal(craftCategoryLabel("Tools", 12, false), "Tools, 12 recipes, not selected");
  assert.equal(craftCategoryLabel("Materials", 2, false), "Materials, 2 recipes, not selected");
});

test("the selected category says so after the recipe count", () => {
  assert.equal(craftCategoryLabel("Armour", 2, true), "Armour, 2 recipes, selected");
  assert.equal(craftCategoryLabel("Structures", 1, true), "Structures, 1 recipe, selected");
  assert.equal(craftCategoryLabel("Misc", 0, true), "Misc, 0 recipes, selected");
  assert.equal(craftCategoryLabel("Consumables", 8, true), "Consumables, 8 recipes, selected");
});

test("every crafting category names its count and whether it is selected", () => {
  for (const [, label] of CRAFT_CATS) {
    const open = craftCategoryLabel(label, 3, false);
    assert.equal(open, `${label}, 3 recipes, not selected`);
    assert.equal(craftCategoryLabel(label, 3, true), `${label}, 3 recipes, selected`);
    assert.equal(craftCategoryLabel(label, 1, true), `${label}, 1 recipe, selected`);
    assert.equal(open.endsWith(", selected"), false, open);
  }
});

test("category tabs share that name as the hover title and the accessible name", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftCategoryLabel } from "./craftCategoryLabel";'), "tabs do not use the label helper");
  assert.ok(src.includes("const n = rows.filter((r) => inCat(r, c)).length;"), "recipe count is not shared by the badge and the name");
  assert.ok(src.includes("const name = craftCategoryLabel(label, n, cat === c);"), "category name is not computed once");
  assert.equal(src.split("craftCategoryLabel(").length - 1, 1, "craftCategoryLabel is called more than once");
  assert.ok(
    src.includes('className={cat === c ? "on" : ""} aria-pressed={cat === c} title={name} aria-label={name} onClick={() => { setCat(c); setSelKey(null); setQty(1); }}'),
    "category tab lacks a shared title and name, or dropped pressed state or its click",
  );
  assert.ok(src.includes("<span>{label}</span>"), "visible category name changed");
  assert.ok(src.includes("<em>{n}</em>"), "visible category count changed");
  const cats = src.slice(src.indexOf('aria-label="Recipe categories"'), src.indexOf('className="vm-crafts'));
  assert.ok(cats.includes("title={name}"), "hover title is not on the category tabs");
  assert.ok(cats.includes("aria-label={name}"), "accessible name is not on the category tabs");
  assert.equal(src.slice(src.indexOf('className="vm-crafts')).includes("craftCategoryLabel"), false, "recipe rows picked up the category name");
  assert.ok(src.includes("aria-label={`Craft ${c.name}: ${c.have}"), "craft action label changed");
  assert.ok(src.includes("aria-label={`Upgrade ${station.name} to Tier 2: ${station.cost}"), "upgrade action label changed");
});
