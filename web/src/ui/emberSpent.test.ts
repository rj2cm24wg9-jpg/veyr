import test from "node:test";
import assert from "node:assert/strict";
import { EMBER_SPENT_CLEAR, emberSpent } from "./emberSpent.ts";

test("ember is spent only at or below zero", () => {
  assert.equal(EMBER_SPENT_CLEAR, 0);
  assert.equal(emberSpent(0, 100), true);
  assert.equal(emberSpent(-1, 100), true);
  assert.equal(emberSpent(-0.01, 40), true);
  assert.equal(emberSpent(0.01, 100), false);
  assert.equal(emberSpent(1, 100), false);
  assert.equal(emberSpent(100, 100), false);
});

test("spent clears once ember is above the threshold", () => {
  assert.equal(emberSpent(EMBER_SPENT_CLEAR, 100), true);
  assert.equal(emberSpent(EMBER_SPENT_CLEAR + 0.001, 100), false);
  assert.equal(emberSpent(EMBER_SPENT_CLEAR + 1, 50), false);
});

test("ember is never spent when max ember is not positive", () => {
  assert.equal(emberSpent(0, 0), false);
  assert.equal(emberSpent(-4, 0), false);
  assert.equal(emberSpent(0, -1), false);
  assert.equal(emberSpent(-4, -1), false);
  assert.equal(emberSpent(3, 0), false);
});
