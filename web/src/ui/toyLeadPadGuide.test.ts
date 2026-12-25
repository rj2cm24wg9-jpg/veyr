import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toyLeadPadGuide } from "./toyLeadPadGuide.ts";

// The toy card showed an arrow and a distance. The pickup button already
// draws the interact glyph. Neither said that the left stick is how you
// move the way the arrow points. The D-pad is the bag and crafting.

const LINE = "Move the way the arrow points with the left stick.";

test("a controller following the toy lead is told to move with the left stick", () => {
  assert.equal(toyLeadPadGuide(true, true), LINE);
});

test("keyboard play and a lead with no arrow add no controller line", () => {
  assert.equal(toyLeadPadGuide(false, true), "");
  assert.equal(toyLeadPadGuide(false, false), "");
  assert.equal(toyLeadPadGuide(true, false), "");
});

test("the line does not invent a button or repeat the pickup", () => {
  for (const said of ["A", "B", "X", "Y", "D-pad", "LB", "RB", "LT", "RT", "Press", "Pick up", "interact"]) {
    assert.equal(LINE.includes(said), false, said);
  }
  assert.match(LINE, /left stick/);
  assert.match(LINE, /arrow/);
});

test("the toy card shows that line once, only while its arrow is up", () => {
  const src = readFileSync(new URL("./ToyLead.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{ toyLeadPadGuide \} from "\.\/toyLeadPadGuide"/);
  assert.equal(src.split("toyLeadPadGuide(").length - 1, 1, "guide computed more than once");
  assert.match(src, /toyLeadPadGuide\(hud\.pad, !!\(toy && !toy\.done && to\)\)/);
  assert.equal(src.split("{guide && <span>{guide}</span>}").length - 1, 1, "guide drawn more than once");
  assert.match(src, /hud\.pad \? <PadGlyph action="interact" \/>/, "pickup kept its own button");
});
