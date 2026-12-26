import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TOY_CLOSE_M, TOY_HERE_M, toyDistLabel } from "./toyDistLabel.ts";

// The objective card kept a bare "0 m" … "3 m" even when the player was on the spot.
test("the card says Here at 3 m and closer", () => {
  assert.equal(TOY_HERE_M, 3);
  assert.equal(TOY_CLOSE_M, 10);
  assert.equal(toyDistLabel(0), "Here");
  assert.equal(toyDistLabel(0.4), "Here");
  assert.equal(toyDistLabel(1), "Here");
  assert.equal(toyDistLabel(2.4), "Here");
  assert.equal(toyDistLabel(2.999), "Here");
  assert.equal(toyDistLabel(3), "Here");
  assert.equal(toyDistLabel(TOY_HERE_M), "Here");
});

test("past 3 m and through 10 m the card says the rounded distance is close", () => {
  assert.equal(toyDistLabel(3.001), "3 m, close");
  assert.equal(toyDistLabel(3.4), "3 m, close");
  assert.equal(toyDistLabel(3.5), "4 m, close");
  assert.equal(toyDistLabel(4), "4 m, close");
  assert.equal(toyDistLabel(9.4), "9 m, close");
  assert.equal(toyDistLabel(9.5), "10 m, close");
  assert.equal(toyDistLabel(10), "10 m, close");
  assert.equal(toyDistLabel(TOY_CLOSE_M), "10 m, close");
  assert.equal(toyDistLabel(TOY_HERE_M + 0.001), "3 m, close");
});

test("farther than 10 m the card stays a rounded metre count", () => {
  assert.equal(toyDistLabel(10.001), "10 m");
  assert.equal(toyDistLabel(10.4), "10 m");
  assert.equal(toyDistLabel(10.5), "11 m");
  assert.equal(toyDistLabel(11), "11 m");
  assert.equal(toyDistLabel(42.2), "42 m");
  assert.equal(toyDistLabel(200), "200 m");
  assert.equal(toyDistLabel(TOY_CLOSE_M + 0.001), "10 m");
});

test("a nonsense distance is not Here and not close", () => {
  assert.equal(toyDistLabel(-0.01), "0 m");
  assert.equal(toyDistLabel(-1), "-1 m");
  assert.equal(toyDistLabel(-10), "-10 m");
  assert.equal(toyDistLabel(Number.NaN), "NaN m");
  assert.equal(toyDistLabel(Number.POSITIVE_INFINITY), "Infinity m");
  assert.equal(toyDistLabel(Number.NEGATIVE_INFINITY), "-Infinity m");
});

test("the objective card uses the distance label and keeps the arrow", () => {
  const src = readFileSync(new URL("./ToyLead.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{ toyDistLabel \} from "\.\/toyDistLabel";/);
  assert.match(src, /\{toyDistLabel\(to\.dist\)\}/);
  assert.equal(src.includes("{Math.round(to.dist)} m"), false);
  assert.match(src, /aria-hidden="true">▲<\/i>/);
});
