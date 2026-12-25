import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetPadGuide } from "./sheetPadGuide.ts";

// The interface sheet shows section tabs and a Close control.
// It never said which controller buttons do those.

test("a screen with sections and a close names both buttons", () => {
  assert.equal(sheetPadGuide({ sections: true, closes: true }), "LB and RB move between sections. B closes.");
});

test("a screen says only the part it has", () => {
  assert.equal(sheetPadGuide({ sections: true, closes: false }), "LB and RB move between sections.");
  assert.equal(sheetPadGuide({ sections: false, closes: true }), "B closes.");
});

test("a screen with neither says nothing", () => {
  assert.equal(sheetPadGuide({ sections: false, closes: false }), "");
});

test("the sheet shows the controller line as text", () => {
  const src = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { sheetPadGuide } from "./sheetPadGuide";'), "sheet does not use the pad guide");
  assert.equal(src.split("sheetPadGuide(").length - 1, 1, "pad guide is computed more than once");
  assert.ok(src.includes("const padGuide = sheetPadGuide({ sections: true, closes: true });"), "sheet does not ask for sections and close");
  const line = '{padGuide && <p className="vm-sub">{padGuide}</p>}';
  assert.ok(src.includes(line), "pad guide is not a visible line");
  assert.equal(line.includes("aria-hidden"), false, "the controller line is hidden from reading");
});
