import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { oskLimitLabel } from "./oskLimitLabel.ts";

// Naming a character (18), a world (32) or a join code (8) stops at
// maxLength and the keyboard used to drop the next letter in silence.

test("a limited field shows how many letters are used", () => {
  assert.equal(oskLimitLabel(0, 18), "0 of 18");
  assert.equal(oskLimitLabel(4, 18), "4 of 18");
  assert.equal(oskLimitLabel(17, 18), "17 of 18");
  assert.equal(oskLimitLabel(1, 8), "1 of 8");
  assert.equal(oskLimitLabel(31, 32), "31 of 32");
  assert.equal(oskLimitLabel(4.9, 18), "4 of 18");
});

test("at the cap the line says full, and does not count past it", () => {
  assert.equal(oskLimitLabel(18, 18), "18 of 18, full");
  assert.equal(oskLimitLabel(16, 16), "16 of 16, full");
  assert.equal(oskLimitLabel(19, 18), "18 of 18, full");
  assert.equal(oskLimitLabel(100, 8), "8 of 8, full");
  assert.equal(oskLimitLabel(-3, 18), "0 of 18");
  assert.equal(oskLimitLabel(Number.NaN, 18), "0 of 18");
});

test("no maxLength means no count", () => {
  assert.equal(oskLimitLabel(3, -1), "");
  assert.equal(oskLimitLabel(0, 0), "");
  assert.equal(oskLimitLabel(3, Number.NaN), "");
  assert.equal(oskLimitLabel(3, Number.POSITIVE_INFINITY), "");
  assert.equal(oskLimitLabel(1, 0.4), "");
});

test("the on-screen keyboard shows the limit in gold and speaks it", () => {
  const src = readFileSync(new URL("./PadKeyboard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { oskLimitLabel } from "./oskLimitLabel"'), "keyboard does not use the limit helper");
  assert.equal(src.split("oskLimitLabel(").length - 1, 1, "limit computed more than once");
  assert.ok(src.includes("const limit = oskLimitLabel(text.length, field.maxLength);"), "limit does not follow the field");
  assert.ok(
    src.includes("aria-label={limit ? `Keyboard: ${label}, ${limit}` : `Keyboard: ${label}`}"),
    "dialog name omits the limit",
  );
  assert.ok(src.includes('<span className="vm-gold">'), "limit is not drawn in the existing gold");
  assert.ok(src.includes('<span aria-hidden="true"> · </span>'), "the dot is spoken as part of the count");
  assert.ok(src.includes('<span role="status">{limit}</span>'), "the count is not a status");
  assert.ok(
    src.includes('<output className="vm-osk-text" aria-live="polite">{text}<i aria-hidden="true" /></output>'),
    "the typed letters no longer stand alone",
  );
});
