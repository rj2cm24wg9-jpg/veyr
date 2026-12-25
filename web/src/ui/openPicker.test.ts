import assert from "node:assert/strict";
import { test } from "node:test";
import { openPicker, pickerRefused } from "./openPicker.ts";

test("a refused file picker is reported, whichever way the browser refuses", () => {
  let clicks = 0;
  const click = () => void clicks++;
  assert.equal(openPicker({ click, showPicker() {} }), true);
  assert.equal(openPicker({ click, showPicker() { throw new DOMException("no gesture", "NotAllowedError"); } }), false);
  assert.equal(openPicker({ click }, { isActive: false }), false);
  assert.equal(clicks, 0);
  assert.equal(openPicker({ click }, { isActive: true }), true);
  assert.equal(clicks, 1);
  assert.equal(openPicker(null), false);
});

test("an Xbox is told how to reach Edge's pointer", () => {
  assert.match(pickerRefused(true), /Hold Menu/);
  assert.doesNotMatch(pickerRefused(false), /Menu/);
});
