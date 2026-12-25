import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftingIconLabel, type CraftingIconName } from "./craftingIconLabel.ts";

const NAMES: readonly CraftingIconName[] = ["anvil", "guarded-tower", "plus", "minus", "check-mark"];

// Crafting glyphs sit inside a control that already names the category,
// station, quantity step, or "enough". They were aria-hidden, but an svg
// can still take focus unless focusable is false. None of them is the
// station's only name, so none of them grows a title.
test("every crafting glyph stays decorative and out of the tab order", () => {
  for (const name of NAMES) {
    const props = craftingIconLabel(name);
    assert.deepEqual(props, { "aria-hidden": "true", focusable: "false" }, name);
    assert.equal(Object.keys(props).length, 2, name);
    assert.equal("title" in props, false, name);
    assert.equal("aria-label" in props, false, name);
  }
});

test("the crafting icon spreads the helper once and keeps the drawn paths", () => {
  const src = readFileSync(new URL("./CraftingIcon.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftingIconLabel, type CraftingIconName } from "./craftingIconLabel";'), "icon does not use the helper");
  assert.equal(src.split("craftingIconLabel(").length - 1, 1, "helper is called more than once");
  assert.ok(src.includes("{...craftingIconLabel(name)}"), "svg does not spread the helper");
  assert.equal(src.split("aria-hidden").length - 1, 0, "svg sets aria-hidden on its own");
  assert.equal(src.split("focusable").length - 1, 0, "svg sets focusable on its own");
  assert.equal(src.split("aria-label").length - 1, 0, "svg grew an accessible name");
  assert.equal(src.split("<title").length - 1, 0, "svg grew a title element");
  assert.equal(src.includes("title="), false, "svg grew a hover title");
  assert.ok(src.includes("d={paths[name]}"), "path data is no longer the named glyph");
  for (const name of NAMES) assert.ok(src.includes(`"${name}"`), `${name} path is gone`);
});
