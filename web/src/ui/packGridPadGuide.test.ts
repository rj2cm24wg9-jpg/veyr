import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { packGridPadGuide } from "./packGridPadGuide.ts";

// The backpack grid has no buttons of its own. The menu controller walks it:
// D-pad (buttons 12 to 15) or the left stick, and landing on a pocket clicks
// it, which selects it. The television bar already says A is Select, X is
// use or equip, and the bumpers and triggers change section and category.
// This line is only the missing move and select. Arrow keys stay on the keyboard.

const XBOX = "The left stick or D-pad moves between items. Landing on one selects it.";

test("a television backpack says the stick or D-pad moves and landing selects", () => {
  assert.equal(packGridPadGuide("xbox"), XBOX);
});

test("phone and computer backpacks add no controller line", () => {
  assert.equal(packGridPadGuide("mobile"), "");
  assert.equal(packGridPadGuide("desktop"), "");
  assert.equal(packGridPadGuide(null), "");
});

test("the line names only the grid move and select", () => {
  assert.match(XBOX, /left stick/);
  assert.match(XBOX, /D-pad/);
  assert.match(XBOX, /selects it/);
  for (const said of [
    "Press A",
    "Arrow",
    "Home",
    "End",
    "Use, equip or craft",
    "Section",
    "Category",
    "Back",
    "LB",
    "RB",
    "LT",
    "RT",
    "View",
    "Menu",
    "Select an item",
    "Hotbar",
    "Carry weight",
  ]) {
    assert.equal(XBOX.includes(said), false, said);
  }
});

test("the claim is what the menu controller does, and the grid shows it once", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes('d.has(12) ? "up" : d.has(13) ? "down" : d.has(14) ? "left" : d.has(15) ? "right"'), "D-pad no longer walks menus");
  assert.ok(menu.includes("Math.hypot(f.lx, f.ly)"), "left stick no longer walks menus");
  assert.ok(
    menu.includes('el.matches(".vm-item, .vm-craft-pick") && el.getAttribute("aria-pressed") !== "true") el.click()'),
    "landing on a pocket no longer selects it",
  );
  const src = readFileSync(new URL("./packGrid.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { packGridPadGuide } from "./packGridPadGuide";'), "grid does not use the guide");
  assert.equal(src.split("packGridPadGuide(usePlatform())").length - 1, 1, "guide computed more than once");
  assert.equal(src.split('id="vm-pack-guide"').length - 1, 1, "guide line missing or duplicated");
  assert.equal(src.split(XBOX).length - 1, 0, "guide text was copied into the component");
  assert.ok(src.includes("ArrowRight:"), "keyboard walk of the grid was removed");
});
