import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { padLockHint } from "./padLockHint.ts";

// The strip said "Hold in view" and, once locked, "Let go". Those sit
// beside "Hold: block", so they read as hold the button and release it.
// Lock is a press, then another press. Letting the button up does nothing,
// and the line stayed on "Let go" after the button was already up.

test("an open lock says to press, and names the bound button", () => {
  assert.deepEqual(padLockHint(false, "A"), {
    text: "Press to hold in view",
    label: "Press A to hold the foe in view",
  });
  assert.deepEqual(padLockHint(false, "LB + Y"), {
    text: "Press to hold in view",
    label: "Press LB + Y to hold the foe in view",
  });
  assert.equal(padLockHint(false, "A").text.includes("Hold"), false);
  assert.equal(padLockHint(false, "A").label.startsWith("Press "), true);
});

test("a held foe says to press again, not to release the button", () => {
  assert.deepEqual(padLockHint(true, "A"), {
    text: "Press again to let go",
    label: "Press A again to let the foe go",
  });
  assert.deepEqual(padLockHint(true, "X"), {
    text: "Press again to let go",
    label: "Press X again to let the foe go",
  });
  assert.equal(padLockHint(true, "A").text, "Press again to let go");
  assert.equal(padLockHint(true, "B").label.includes("release"), false);
});

test("a missing button name still says which gesture, without a blank", () => {
  assert.deepEqual(padLockHint(false, "  "), {
    text: "Press to hold in view",
    label: "Press the button to hold the foe in view",
  });
  assert.deepEqual(padLockHint(true, ""), {
    text: "Press again to let go",
    label: "Press the button again to let the foe go",
  });
});

test("the play strip shows the press line and speaks the bound button", () => {
  const src = readFileSync(new URL("./PadLayer.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { padLockHint } from "./padLockHint";'), "play strip does not use the lock line");
  assert.ok(
    src.includes('const lock = padLockHint(hud.locked, padLabel(padCode("lock")));'),
    "the line does not follow the bound lock button",
  );
  const at = src.indexOf('const lock = padLockHint(hud.locked, padLabel(padCode("lock")));');
  const div = src.indexOf('<div className="vm-pad-hints"', at);
  const tag = src.slice(div, src.indexOf(">", div) + 1);
  assert.equal(tag.includes("aria-hidden"), false, "the play strip hides the press line");
  assert.ok(
    src.includes('<Hint text={lock.text} label={lock.label}><PadGlyph action="lock" /></Hint>'),
    "the lock row does not show and speak the helper",
  );
  assert.ok(src.includes('label ? <span role="img" aria-label={label}>'), "a spoken lock line has no name");
  assert.ok(src.includes('<span aria-hidden="true">{children} {text}</span>'), "the visible words are read again beside the name");
  assert.equal(src.includes("Hold in view"), false, "the strip still says Hold in view");
  assert.equal(src.includes('"Let go"'), false, "the strip still says Let go");
  assert.equal(src.includes("'Let go'"), false, "the strip still says Let go");
});
