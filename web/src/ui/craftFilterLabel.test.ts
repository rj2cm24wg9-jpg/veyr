import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftFilterLabel } from "./craftFilterLabel.ts";

// Recipe category buttons showed the short label and a count, and
// announced pressed, but a hover said nothing and the name never said
// it was a filter or which one was in use.

test("a category filter names itself, its recipes, and whether it is selected", () => {
  assert.equal(craftFilterLabel("Weapons", 3, true), "Weapons filter, 3 recipes, selected");
  assert.equal(craftFilterLabel("Weapons", 3, false), "Weapons filter, 3 recipes");
  assert.equal(craftFilterLabel("Tools", 1, true), "Tools filter, 1 recipe, selected");
  assert.equal(craftFilterLabel("Tools", 1, false), "Tools filter, 1 recipe");
  assert.equal(craftFilterLabel("All", 0, true), "All filter, 0 recipes, selected");
  assert.equal(craftFilterLabel("All", 0, false), "All filter, 0 recipes");
  assert.equal(craftFilterLabel("Materials", 12, false), "Materials filter, 12 recipes");
  assert.equal(craftFilterLabel("Structures", 2, true), "Structures filter, 2 recipes, selected");
});

test("an unselected filter does not claim to be the one in use", () => {
  for (const label of ["All", "Weapons", "Armour", "Tools", "Consumables", "Structures", "Materials", "Misc"]) {
    const name = craftFilterLabel(label, 4, false);
    assert.equal(name.endsWith(", selected"), false, name);
    assert.equal(craftFilterLabel(label, 4, true), `${name}, selected`);
  }
});

test("the craft category buttons share that name as the hover title and the accessible name", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftFilterLabel } from "./craftFilterLabel";'), "filters do not use the label helper");
  assert.ok(src.includes("const filterName = craftFilterLabel(label, n, cat === c);"), "filter name is not computed once");
  assert.equal(src.split("craftFilterLabel(").length - 1, 1, "craftFilterLabel is called more than once");
  assert.ok(
    src.includes('className={cat === c ? "on" : ""} aria-pressed={cat === c} title={filterName} aria-label={filterName} onClick={() => { setCat(c); setSelKey(null); setQty(1); }}'),
    "filter button lacks a shared title and name, or dropped pressed state or its click",
  );
  assert.ok(!src.includes("aria-pressed={cat === c} onClick"), "category filter still has no title");
  assert.ok(src.includes("<span>{label}</span>"), "visible category label changed");
  assert.ok(src.includes("<em>{n}</em>"), "visible category count changed");
});
