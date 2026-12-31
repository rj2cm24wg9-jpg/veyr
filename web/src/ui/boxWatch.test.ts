import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { boxWatch } from "./boxWatch.ts";

const a = {}, b = {}, c = {};

test("a quiet screen is measured at most every half second", () => {
  const due = boxWatch();
  assert.equal(due(1000, false, "800x600", [a, b]), true, "the first look");
  for (let t = 1100; t < 1500; t += 100) assert.equal(due(t, false, "800x600", [a, b]), false, `${t}`);
  assert.equal(due(1500, false, "800x600", [a, b]), true);
  assert.equal(due(1600, false, "800x600", [a, b]), false);
});

test("a box that comes, goes or is replaced is measured at once, and so is another screen", () => {
  const due = boxWatch();
  due(0, false, "800x600", [a, b]);
  assert.equal(due(1, false, "800x600", [a, b, c]), true, "comes");
  assert.equal(due(2, false, "800x600", [a, b]), true, "goes");
  assert.equal(due(3, false, "800x600", [a, c]), true, "replaced");
  assert.equal(due(4, false, "600x800", [a, c]), true, "turned");
  assert.equal(due(5, false, "600x800", [a, c]), false);
});

test("a fight or a word in the air is measured on every snapshot, as before", () => {
  const due = boxWatch();
  for (let t = 0; t < 300; t += 100) assert.equal(due(t, true, "800x600", [a]), true);
});

test("the HUD's boxes are measured only when the watch says so, and what the plaque says is counted every time", () => {
  const src = readFileSync(new URL("./GuardRead.tsx", import.meta.url), "utf8");
  const keep = src.slice(src.indexOf("function keepHud("), src.indexOf("const glimpsed"));
  assert.match(keep, /if \(due\(/);
  assert.match(keep, /\n {2}countWords\(\);\n/, "the count is not behind the watch");
  assert.match(src, /keepClear\(\[\]\);\s*due = boxWatch\(\);/, "boxes let go are measured again by the next one");
});
