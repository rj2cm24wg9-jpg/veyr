import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAVE_SKETCH_PAD_GUIDE, caveSketchPadGuide } from "./caveSketchPadGuide.ts";

// A cave sketch is a drawing on the open map, not a control. The menu moves
// between buttons, scrolls the page with the right stick, and B and Menu
// close the map. None of that reads or closes the sketch on its own, so the
// line names no button.

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("an Xbox controller is told the sketch has no button of its own", () => {
  assert.equal(CAVE_SKETCH_PAD_GUIDE, "No button reads or closes this sketch. It closes with the map.");
  assert.equal(caveSketchPadGuide("xbox", true), CAVE_SKETCH_PAD_GUIDE);
  assert.equal(/\b(A|B|X|Y|LB|RB|LT|RT|Menu|View|stick|D-pad)\b/i.test(CAVE_SKETCH_PAD_GUIDE), false);
  assert.equal(/press/i.test(CAVE_SKETCH_PAD_GUIDE), false);
});

test("phone, computer, and a keyboard on Xbox add no controller line", () => {
  assert.equal(caveSketchPadGuide("mobile", true), "");
  assert.equal(caveSketchPadGuide("desktop", true), "");
  assert.equal(caveSketchPadGuide("xbox", false), "");
  assert.equal(caveSketchPadGuide(null, true), "");
  assert.equal(caveSketchPadGuide(null, false), "");
});

test("the sketch is not a control, and the menu does not give it a button", () => {
  const sketch = read("./CaveSketch.tsx");
  const menu = read("../input/padMenu.ts");
  const map = read("../../src/App.tsx");
  assert.equal(sketch.includes("<button"), false, "the sketch grew a button");
  assert.equal(sketch.includes("onClick"), false, "the sketch grew a press");
  assert.equal(menu.includes("vm-sketch"), false, "the menu learned the sketch");
  assert.match(menu, /if \(b === 0\) this\.confirm\(root\);/);
  assert.match(menu, /else if \(b === 1\) this\.back\(root\);/);
  assert.match(menu, /else if \(b === 9 && !root\.matches\("\.vm-osk"\)\) this\.back\(root\);/);
  assert.match(menu, /list\.scrollTop \+= f\.ry \* 1100 \* dt;/);
  assert.match(map, /className="vm-journal vm-scroll"/);
  assert.match(map, /aria-label="Close"/);
  assert.match(map, /onClick=\{\(\) => api\.press\("close"\)\}/);
});

test("CaveSketch shows the guide once, under the note", () => {
  const src = read("./CaveSketch.tsx");
  assert.match(src, /import \{ caveSketchPadGuide \} from "\.\/caveSketchPadGuide"/);
  assert.match(src, /import \{ usePad, usePlatform \} from "\.\.\/input\/usePad"/);
  assert.equal(src.split("caveSketchPadGuide(").length - 1, 1, "guide computed more than once");
  assert.match(src, /const guide = caveSketchPadGuide\(usePlatform\(\), usePad\(\)\);/);
  assert.match(src, /<span>\{sketch\.note\}<\/span>/);
  assert.match(src, /\{guide && <p className="vm-sketch-pad" style=\{PAD_GUIDE_STYLE\}>\{guide\}<\/p>\}/);
  const note = src.indexOf("<span>{sketch.note}</span>");
  const line = src.indexOf('{guide && <p className="vm-sketch-pad"');
  assert.ok(note >= 0 && line > note, "the line is not under the note");
  assert.equal(src.includes("aria-live"), false, "the guide must not be a live region");
  assert.equal(src.includes("aria-hidden"), false, "the controller line is hidden from reading");
});
