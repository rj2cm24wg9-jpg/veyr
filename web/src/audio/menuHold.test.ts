import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MenuHold } from "./menuHold.ts";

test("the menus are held, and the first world screen lifts the hold once", () => {
  const h = new MenuHold(() => true);
  for (const mode of [undefined, "loading", "title", "select", "create"]) assert.equal(h.see(mode), false);
  assert.equal(h.holding, true);
  assert.equal(h.see("play"), true);
  assert.equal(h.holding, false);
  assert.equal(h.see("pause"), false);
  assert.equal(h.see("title"), false);
  assert.equal(h.holding, false); // back at the menu later, the engine already runs
});

test("unmuting lifts it at the menu", () => {
  const h = new MenuHold(() => true);
  h.lift();
  assert.equal(h.holding, false);
});

test("nothing is held anywhere but Xbox", () => {
  const h = new MenuHold(() => false);
  assert.equal(h.holding, false);
  assert.equal(h.see("play"), false);
});

// the engine cannot be loaded in Node, so its use of the hold is read from its source
test("the engine starts nothing while held, whoever asks", () => {
  const src = readFileSync(new URL("../game/engine/audio.ts", import.meta.url), "utf8");
  assert.match(src, /\n  unlock\(\) \{\n(    \/\/[^\n]*\n)*    if \(!this\.ctx && this\.hold\.holding\) return;\n/);
  assert.equal(src.match(/new AC\(\)/g)?.length, 1);
  assert.match(src, /if \(this\.hold\.see\(o\.scene\?\.mode\)\) this\.unlock\(\);/);
});
