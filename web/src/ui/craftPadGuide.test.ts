import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftPadGuide, type CraftPadAct } from "./craftPadGuide.ts";

// The crafting card never said which controller button crafts, steps the
// quantity, or leaves. The menu already does those with X, A and B.

const acts: CraftPadAct[] = ["craft", "equip", "wear", "upgrade", "none"];

test("a keyboard or a phone gets no controller line", () => {
  for (const act of acts) {
    assert.equal(craftPadGuide(false, act, false), "");
    assert.equal(craftPadGuide(false, act, true), "");
  }
});

test("a ready craft names craft, quantity and back", () => {
  assert.equal(
    craftPadGuide(true, "craft", true),
    "X crafts. A on the minus or the plus changes quantity. B goes back.",
  );
});

test("a craft with nothing to step omits quantity", () => {
  assert.equal(craftPadGuide(true, "craft", false), "X crafts. B goes back.");
});

test("equip, wear and upgrade name that button, and still go back", () => {
  assert.equal(craftPadGuide(true, "equip", false), "X equips. B goes back.");
  assert.equal(craftPadGuide(true, "wear", false), "X wears it. B goes back.");
  assert.equal(craftPadGuide(true, "upgrade", false), "X upgrades. B goes back.");
  // quantity is the craft stepper; these buttons do not have one
  assert.equal(craftPadGuide(true, "equip", true), "X equips. B goes back.");
  assert.equal(craftPadGuide(true, "wear", true), "X wears it. B goes back.");
  assert.equal(craftPadGuide(true, "upgrade", true), "X upgrades. B goes back.");
});

test("a card with nothing to press still says how to leave", () => {
  assert.equal(craftPadGuide(true, "none", false), "B goes back.");
  assert.equal(craftPadGuide(true, "none", true), "B goes back.");
});

test("the crafting card shows the helper as words, and the buttons stay", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftPadGuide, type CraftPadAct } from "./craftPadGuide";'), "card does not use the pad guide");
  assert.equal(src.split("craftPadGuide(").length - 1, 1, "pad guide computed more than once");
  assert.ok(
    src.includes('const padGuide = craftPadGuide(hud.pad, padAct, padAct === "craft" && !owned && max > 1);'),
    "pad guide does not follow the controller and a real quantity step",
  );
  assert.ok(src.includes('const padLine = padGuide ? <p className="vm-sub">{padGuide}</p> : null;'), "guide is not a visible line");
  assert.equal(src.split("{padLine}").length - 1, 3, "guide is not on the empty card, the upgrade and the craft");
  assert.ok(src.includes('{busy ? "Crafting…" : n > 1 ? `Craft ${n}` : "Craft"}'), "craft visible text changed");
  assert.ok(src.includes(">Upgrade to Tier 2</button>"), "upgrade visible text changed");
});
