import test from "node:test";
import assert from "node:assert/strict";
import { COMPASS_NEAR_M, compassNear } from "./compassNear.ts";

// The objective diamond looked the same at 200 m and at 5 m.
test("the objective is near only at 10 m and closer, with a bearing", () => {
  assert.equal(COMPASS_NEAR_M, 10);
  assert.equal(compassNear(0, 5), true);
  assert.equal(compassNear(0.4, 5), true);
  assert.equal(compassNear(-0.4, 5), true);
  assert.equal(compassNear(Math.PI, 5), true);
  assert.equal(compassNear(0, 0), true);
  assert.equal(compassNear(0, 10), true);
  assert.equal(compassNear(0, 9.999), true);
  assert.equal(compassNear(0, 10.001), false);
  assert.equal(compassNear(0, 11), false);
  assert.equal(compassNear(0, 200), false);
  assert.equal(compassNear(1.2, 200), false);
});

test("no bearing is not near, even inside 10 m", () => {
  assert.equal(compassNear(null, 0), false);
  assert.equal(compassNear(null, 5), false);
  assert.equal(compassNear(null, 10), false);
  assert.equal(compassNear(null, 200), false);
});

test("a bearing with a nonsense distance is not near", () => {
  assert.equal(compassNear(0, -0.01), false);
  assert.equal(compassNear(0, -10), false);
  assert.equal(compassNear(0, Number.NaN), false);
  assert.equal(compassNear(0, Number.POSITIVE_INFINITY), false);
  assert.equal(compassNear(0, Number.NEGATIVE_INFINITY), false);
});
