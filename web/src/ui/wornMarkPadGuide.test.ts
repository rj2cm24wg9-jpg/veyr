import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { wornMarkPadGuide } from "./wornMarkPadGuide.ts";

// The worn mark is a picture and a few words. Nothing in the controller
// loop focuses it or presses it. Equipment (View) opens another screen.
// This line only says that, and only on the television.

const XBOX = "No controller button changes the worn mark.";

test("xbox names no button for the worn mark", () => {
  assert.equal(wornMarkPadGuide("xbox"), XBOX);
});

test("phone, computer, and an unset platform add no controller line", () => {
  assert.equal(wornMarkPadGuide("mobile"), "");
  assert.equal(wornMarkPadGuide("desktop"), "");
  assert.equal(wornMarkPadGuide(null), "");
});

test("the line does not invent a button or repeat the trinket title", () => {
  for (const said of ["Press", "View", "D-pad", "stick", "LB", "RB", "LT", "RT", "Menu", "Worn trinket", "defence", "Calm"]) {
    assert.equal(XBOX.includes(said), false, said);
  }
});

test("the worn mark shows the guide once and keeps the shared title", () => {
  const src = readFileSync(new URL("./WornMark.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { wornMarkPadGuide } from "./wornMarkPadGuide";'), "mark does not use the pad guide");
  assert.ok(src.includes("const guide = wornMarkPadGuide(where);"), "guide is not taken once from the platform");
  assert.equal(src.split("wornMarkPadGuide(").length - 1, 1, "guide computed more than once");
  assert.equal(src.split('className="vm-worn-pad"').length - 1, 1, "guide line missing or duplicated");
  assert.ok(src.includes("{guide}"), "guide text is not shown");
  assert.ok(src.includes('import { wornMarkTitle } from "./wornMarkTitle";'), "title helper was dropped");
  assert.equal(src.split("wornMarkTitle(").length - 1, 1, "worn mark title is computed more than once");
  assert.ok(src.includes("if (!shown) return null;"), "empty mark is no longer hidden");
});
