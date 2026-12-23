import test from "node:test";
import assert from "node:assert/strict";
import { clamp, fbm, noise2, smoothstep } from "./noise.ts";

// Lane C: degenerate inputs must not leak NaN into world generation —
// a single NaN height/opacity poisons every vertex that reads it.

test("fbm with zero or negative octaves reads as one octave, never NaN", () => {
  assert.equal(fbm(1.5, -2.5, 0), noise2(1.5, -2.5));
  assert.equal(fbm(1.5, -2.5, -3), noise2(1.5, -2.5));
  assert.ok(Number.isFinite(fbm(1.5, -2.5, Number.NaN)));
});

test("smoothstep with equal edges is a step, never NaN", () => {
  assert.equal(smoothstep(1, 1, 0.5), 0);
  assert.equal(smoothstep(1, 1, 1), 1);
  assert.equal(smoothstep(1, 1, 2), 1);
  assert.equal(smoothstep(0, 1, 0.5), 0.5, "ordinary edges unchanged");
});

test("clamp of NaN falls to the low bound, never NaN", () => {
  assert.equal(clamp(Number.NaN, 0, 1), 0);
  assert.equal(clamp(Number.NaN, 2, 5), 2);
  assert.equal(clamp(0.5, 0, 1), 0.5, "ordinary values unchanged");
  assert.equal(clamp(Number.POSITIVE_INFINITY, 0, 1), 1);
  assert.equal(clamp(Number.NEGATIVE_INFINITY, 0, 1), 0);
});
