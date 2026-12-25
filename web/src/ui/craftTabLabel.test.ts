import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRAFT_CATS } from "./craftCategory.ts";
import { craftTabLabel } from "./craftTabLabel.ts";

// Category tabs showed a name and a bare count. Selection was a class
// and aria-pressed only, so hover had nothing to say which category
// it was, how many recipes it held, or that it was the open one.

test("a category title names the tab and how many recipes it holds", () => {
  assert.equal(craftTabLabel("Weapons", 1, false), "Weapons, 1 recipe");
  assert.equal(craftTabLabel("Weapons", 4, false), "Weapons, 4 recipes");
  assert.equal(craftTabLabel("All", 0, false), "All, 0 recipes");
  assert.equal(craftTabLabel("Tools", 12, false), "Tools, 12 recipes");
  assert.equal(craftTabLabel("Materials", 2, false), "Materials, 2 recipes");
});

test("the selected category says so after the recipe count", () => {
  assert.equal(craftTabLabel("Armour", 2, true), "Armour, 2 recipes, selected");
  assert.equal(craftTabLabel("Structures", 1, true), "Structures, 1 recipe, selected");
  assert.equal(craftTabLabel("Misc", 0, true), "Misc, 0 recipes, selected");
  assert.equal(craftTabLabel("Consumables", 8, true), "Consumables, 8 recipes, selected");
});

test("every crafting category can title with a count and a selected state", () => {
  for (const [, label] of CRAFT_CATS) {
    assert.equal(craftTabLabel(label, 1, false), `${label}, 1 recipe`);
    assert.equal(craftTabLabel(label, 3, true), `${label}, 3 recipes, selected`);
  }
});

test("category tabs take their hover title from the helper and leave action buttons untitled", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftTabLabel } from "./craftTabLabel";'), "tabs do not use the title helper");
  assert.ok(
    src.includes("const n = rows.filter((r) => inCat(r, c)).length;"),
    "recipe count is not shared by the badge and the title",
  );
  assert.ok(src.includes("const selected = cat === c;"), "selected state is not shared by the tab and the title");
  assert.ok(
    src.includes('title={craftTabLabel(label, n, selected)}'),
    "category tab has no hover title",
  );
  assert.ok(src.includes('className={selected ? "on" : ""} aria-pressed={selected}'), "selection class or pressed state changed");
  assert.ok(src.includes("<span>{label}</span>"), "visible category name changed");
  assert.ok(src.includes("<em>{n}</em>"), "visible category count changed");
  assert.equal(src.split("craftTabLabel(").length - 1, 1, "category title is built more than once");
  assert.equal(src.split("title=").length - 1, 1, "hover title is not only on the category tabs");
  const cats = src.slice(src.indexOf('aria-label="Recipe categories"'), src.indexOf('className="vm-crafts'));
  assert.ok(cats.includes("craftTabLabel(label, n, selected)"), "title is not on the category tabs");
  assert.equal(src.slice(src.indexOf('className="vm-crafts')).includes("craftTabLabel"), false, "action buttons picked up the category title");
  assert.ok(src.includes("aria-label={`Craft ${c.name}: ${c.have}"), "craft action label changed");
  assert.ok(src.includes("aria-label={`Upgrade ${station.name} to Tier 2: ${station.cost}"), "upgrade action label changed");
});
