import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { padLabel } from "../input/pad.ts";
import { mapPadGuide } from "./mapPadGuide.ts";

// The open map is a menu. The left stick and D-pad move between its
// marks, the right stick scrolls the page, and B and Menu leave it.
// The chart has no zoom control, so the line must not invent one.

test("the map guide names the sticks and the buttons that close it", () => {
  assert.equal(padLabel(1), "B");
  assert.equal(padLabel(9), "Menu");
  const text = mapPadGuide(padLabel(1), padLabel(9));
  assert.equal(text, "Left stick or D-pad moves between marks. Right stick scrolls the map. B or Menu closes the map.");
  assert.equal(text.includes("zoom"), false);
});

test("a missing close button is left out, and blank names are trimmed", () => {
  assert.equal(mapPadGuide("  B  ", ""), "Left stick or D-pad moves between marks. Right stick scrolls the map. B closes the map.");
  assert.equal(mapPadGuide("", " Menu "), "Left stick or D-pad moves between marks. Right stick scrolls the map. Menu closes the map.");
  assert.equal(mapPadGuide(" ", "  "), "Left stick or D-pad moves between marks. Right stick scrolls the map.");
});

test("the survey chart shows the guide in the existing note style", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapPadGuide } from "./mapPadGuide";'), "chart does not use the pad guide");
  assert.ok(src.includes("const guide = mapPadGuide(padLabel(1), padLabel(9));"), "guide is not built from the menu's close buttons");
  assert.equal(src.split("mapPadGuide(").length - 1, 1, "map pad guide computed more than once");
  assert.ok(src.includes('<p className="vm-chart-note">{guide}</p>'), "guide is not a visible chart note");
});
