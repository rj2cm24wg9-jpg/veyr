import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { platformPadGuide } from "./platformPadGuide.ts";

// The platform picker is on screen only before a platform is stored, and the
// television's "A Select" hint is drawn only after Xbox mode is on. A first
// visit with a controller therefore never said that A confirms the highlight.
// The cards already say controller play, the console notes already say the
// graphics, and Back is already a button. This line is only the missing press.

const XBOX = "Press A to choose the highlighted one. The left stick or D-pad moves.";

test("a controller suggestion says to press A on the highlight", () => {
  assert.equal(platformPadGuide("xbox"), XBOX);
});

test("phone and computer suggestions add no controller line", () => {
  assert.equal(platformPadGuide("mobile"), "");
  assert.equal(platformPadGuide("desktop"), "");
});

test("the line does not repeat what the picker already says", () => {
  for (const said of [
    "Full controller play",
    "Suggested for this device",
    "This sets the starting graphics",
    "High detail",
    "Balanced",
    "Smoothest",
    "Back",
  ]) {
    assert.equal(XBOX.includes(said), false, said);
  }
});

test("the picker shows the guide once and points the dialog and its buttons at it", () => {
  const src = readFileSync(new URL("./PlatformSelect.tsx", import.meta.url), "utf8");
  assert.equal(src.split("platformPadGuide(best)").length - 1, 1, "guide computed more than once");
  assert.ok(src.includes('id="vm-plat-guide"'), "guide paragraph has no id");
  assert.equal(src.split("aria-describedby={describedBy}").length - 1, 6, "dialog and every button should point at the guide");
  assert.equal(src.split("Full controller play").length - 1, 1, "controller sentence was duplicated or removed");
  assert.ok(src.includes('aria-label="Back"'), "Back lost its name");
  assert.ok(src.includes('seriesx: "High detail"'), "Series X note changed");
  assert.ok(src.includes('one: "Smoothest"'), "Xbox One note changed");
});
