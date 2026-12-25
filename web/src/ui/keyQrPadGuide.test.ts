import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keyQrPadGuide } from "./keyQrPadGuide.ts";

// The key code is a square drawn on this device for a phone camera.
// The television menu's only stop is Close. A presses that button.
// B finds a button named Close and presses it. No other pad button
// reads the code, and this screen has no camera.

const XBOX = "Press A or B to close. A phone camera reads this code; the controller cannot scan it.";

test("a television says A or B closes and a phone reads the code", () => {
  assert.equal(keyQrPadGuide("xbox"), XBOX);
});

test("phone and computer add no controller line", () => {
  assert.equal(keyQrPadGuide("mobile"), "");
  assert.equal(keyQrPadGuide("desktop"), "");
  assert.equal(keyQrPadGuide(null), "");
});

test("the line does not invent a scan button or a stick move", () => {
  for (const said of ["X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "stick", "D-pad", "scan it with", "Point your phone"]) {
    assert.equal(XBOX.includes(said), false, said);
  }
  assert.match(XBOX, /phone camera/);
  assert.match(XBOX, /cannot scan/);
  assert.match(XBOX, /Press A or B to close/);
});

test("the code screen shows the guide once and keeps the phone warning", () => {
  const src = readFileSync(new URL("./KeyQr.tsx", import.meta.url), "utf8");
  assert.equal(src.split("keyQrPadGuide(").length - 1, 1, "guide computed more than once");
  assert.ok(src.includes('id="vm-qr-guide"'), "guide paragraph has no id");
  assert.equal(src.split('aria-describedby={guide ? "vm-qr-guide" : undefined}').length - 1, 2, "dialog and Close should point at the guide");
  assert.equal(src.split("Point your phone's camera at this.").length - 1, 1, "phone sentence was duplicated or removed");
  assert.ok(src.includes("do not show it on a stream"), "stream warning was removed");
  assert.ok(src.includes(">Close<"), "Close button was removed");
});
