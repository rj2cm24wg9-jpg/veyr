import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { earthworksPadGuide } from "./earthworksPadGuide.ts";

// The open panel is a PadMenu root. The D-pad and the left stick move
// the highlight, A clicks it, and B presses the Close button. A does
// not apply the plan unless Apply itself is highlighted.

test("a controller is told how the earthworks panel is used", () => {
  assert.equal(earthworksPadGuide(true), "D-pad or left stick chooses, A selects, B goes back");
});

test("keyboard, mouse, and touch get no controller line", () => {
  assert.equal(earthworksPadGuide(false), "");
});

test("the line names the menu controls the panel actually has", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes('".earth-panel"'), "earthworks is not a controller menu");
  assert.ok(menu.includes("d.has(12)") && menu.includes("d.has(13)") && menu.includes("d.has(14)") && menu.includes("d.has(15)"), "D-pad does not move the highlight");
  assert.ok(menu.includes("Math.hypot(f.lx, f.ly)"), "the left stick does not move the highlight");
  assert.ok(menu.includes("if (b === 0) this.confirm(root)"), "A does not click the highlight");
  assert.ok(menu.includes("else if (b === 1) this.back(root)"), "B does not go back");
  assert.ok(menu.includes("Close\\b"), "B no longer looks for a Close button");

  const panel = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(panel.includes('aria-label="Close earthworks"'), "B cannot find Close");
  assert.equal(earthworksPadGuide(true).includes("applies"), false, "the line invented an Apply button");
});

test("the open panel shows the helper once, and the closed button does not", () => {
  const src = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { earthworksPadGuide } from "./earthworksPadGuide"'), "panel does not use the guide");
  assert.ok(src.includes("const padGuide = earthworksPadGuide(usePad());"), "guide is not taken from the controller");
  assert.equal(src.split("earthworksPadGuide(").length - 1, 1, "guide computed more than once");
  const closed = src.indexOf('className="vm-mbtn earth-entry"');
  const open = src.indexOf('className="earth-panel"');
  const line = src.indexOf("{padGuide && <small>{padGuide}</small>}");
  const end = src.indexOf("</section>");
  assert.ok(closed >= 0 && open > closed && line > open && end > line, "the line is not on the open panel");
  assert.ok(!src.slice(closed, open).includes("padGuide"), "the closed Earthworks button shows the controller line");
});
