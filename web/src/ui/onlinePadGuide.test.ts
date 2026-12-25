import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onlinePadGuide } from "./onlinePadGuide.ts";

// The Online screens take the controller, and the button names were only
// in the corner glyphs. This line says what A and B do there, and only
// there: other menus are not this helper's job.

test("Xbox mode names A and B on the Online screens", () => {
  assert.equal(onlinePadGuide("xbox"), "A confirms. B goes back.");
});

test("a phone or a computer gets no controller line", () => {
  assert.equal(onlinePadGuide("desktop"), "");
  assert.equal(onlinePadGuide("mobile"), "");
  assert.equal(onlinePadGuide(null), "");
  assert.equal(onlinePadGuide(""), "");
  assert.equal(onlinePadGuide("Xbox"), "");
});

test("the Online screens show that line, and do not invent another", () => {
  const src = readFileSync(new URL("./Online.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { onlinePadGuide } from "./onlinePadGuide";'), "panel does not use the guide helper");
  assert.ok(src.includes("const guide = onlinePadGuide(usePlatform());"), "guide is not tied to the platform");
  assert.ok(src.includes('const guideLine = guide ? <p className="vm-sub">{guide}</p> : null;'), "guide is not a plain line");
  assert.equal(src.split("{guideLine}").length - 1, 2, "character list and the other phases should each show the line once");
  assert.equal(src.includes("A confirms"), false, "the screen hardcodes a button line instead of the helper");
  assert.equal(src.includes("B goes back"), false, "the screen hardcodes a button line instead of the helper");
});
