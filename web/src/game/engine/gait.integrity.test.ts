import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gaitPick } from "./gait.ts";

describe("gaitPick", () => {
  // ── clip selection ──

  it("selects walk when runV is undefined regardless of speed", () => {
    assert.equal(gaitPick(0, 1, undefined).clip, "walk");
    assert.equal(gaitPick(5, 1, undefined).clip, "walk");
    assert.equal(gaitPick(100, 1, undefined).clip, "walk");
  });

  it("selects walk when runV is defined but speed <= 2.0", () => {
    assert.equal(gaitPick(0, 1, 4).clip, "walk");
    assert.equal(gaitPick(1.5, 1, 4).clip, "walk");
    assert.equal(gaitPick(2.0, 1, 4).clip, "walk"); // boundary: not > 2.0
  });

  it("selects run when runV is defined and speed > 2.0", () => {
    assert.equal(gaitPick(2.01, 1, 4).clip, "run");
    assert.equal(gaitPick(3, 1, 4).clip, "run");
    assert.equal(gaitPick(100, 1, 4).clip, "run");
  });

  // ── rate calculation: walk path ──

  it("computes rate as speed / walkV when walking", () => {
    const result = gaitPick(1.5, 1.5, undefined);
    assert.equal(result.clip, "walk");
    assert.equal(result.rate, 1.0);
  });

  it("computes rate as speed / walkV when runV defined but speed <= 2", () => {
    const result = gaitPick(2.0, 2.0, 5);
    assert.equal(result.clip, "walk");
    assert.equal(result.rate, 1.0);
  });

  // ── rate calculation: run path ──

  it("computes rate as speed / runV when running", () => {
    const result = gaitPick(4, 1, 4);
    assert.equal(result.clip, "run");
    assert.equal(result.rate, 1.0);
  });

  it("uses runV (not walkV) as base when running", () => {
    const result = gaitPick(6, 1, 3);
    assert.equal(result.clip, "run");
    // 6 / 3 = 2.0 → clamped to 1.8
    assert.equal(result.rate, 1.8);
  });

  // ── rate clamping ──

  it("clamps rate to minimum 0.4", () => {
    // speed=0, walkV=5 → ratio=0 → clamped to 0.4
    const result = gaitPick(0, 5, undefined);
    assert.equal(result.rate, 0.4);
  });

  it("clamps rate to minimum 0.4 for very small ratios", () => {
    // 0.1 / 5 = 0.02 → clamped to 0.4
    assert.equal(gaitPick(0.1, 5, undefined).rate, 0.4);
  });

  it("clamps rate to maximum 1.8", () => {
    // 9 / 1 = 9 → clamped to 1.8
    const result = gaitPick(1.8, 1, undefined);
    assert.equal(result.rate, 1.8);

    const result2 = gaitPick(9, 1, undefined);
    assert.equal(result2.rate, 1.8);
  });

  it("does not clamp rate when within [0.4, 1.8]", () => {
    // 1.0 / 1.0 = 1.0
    assert.equal(gaitPick(1.0, 1.0, undefined).rate, 1.0);
    // 0.8 / 1.0 = 0.8
    assert.equal(gaitPick(0.8, 1.0, undefined).rate, 0.8);
    // 0.4 / 1.0 = 0.4 (exact boundary)
    assert.equal(gaitPick(0.4, 1.0, undefined).rate, 0.4);
  });

  // ── edge case: base velocity is zero ──

  it("returns rate 1.8 when walkV is 0 (Infinity ratio clamped)", () => {
    const result = gaitPick(1, 0, undefined);
    assert.equal(result.rate, 1.8);
  });

  it("returns rate 1.8 when runV is 0 and running (Infinity ratio clamped)", () => {
    const result = gaitPick(3, 1, 0);
    assert.equal(result.clip, "run");
    assert.equal(result.rate, 1.8);
  });

  // ── edge case: base velocity is negative ──

  it("handles negative walkV (non-positive base gives Infinity ratio, clamped to 1.8)", () => {
    // base <= 0 is not usable, so ratio = Infinity -> clamped to 1.8
    const result = gaitPick(1, -1, undefined);
    assert.equal(result.rate, 1.8);
  });

  // ── edge case: non-finite base ──

  it("returns rate 1.8 when walkV is NaN (ratio is Infinity)", () => {
    // NaN is not finite → ratio = Infinity → clamped to 1.8
    const result = gaitPick(1, NaN, undefined);
    assert.equal(result.rate, 1.8);
  });

  it("returns rate 1.8 when walkV is Infinity (not finite → ratio Infinity)", () => {
    const result = gaitPick(1, Infinity, undefined);
    assert.equal(result.rate, 1.8);
  });

  it("returns rate 1.8 when walkV is -Infinity", () => {
    const result = gaitPick(1, -Infinity, undefined);
    assert.equal(result.rate, 1.8);
  });

  // ── edge case: speed is zero ──

  it("returns walk with rate 0.4 when speed is 0", () => {
    const result = gaitPick(0, 1, 4);
    assert.equal(result.clip, "walk");
    assert.equal(result.rate, 0.4);
  });

  // ── return type shape ──

  it("returns an object with exactly clip and rate keys", () => {
    const result = gaitPick(1, 1, undefined);
    assert.deepEqual(Object.keys(result).sort(), ["clip", "rate"]);
  });

  // ── boundary: speed exactly 2.0 with runV defined ──

  it("speed=2.0 is NOT > 2.0, so walk is selected even with runV", () => {
    const result = gaitPick(2.0, 2.0, 4.0);
    assert.equal(result.clip, "walk");
    assert.equal(result.rate, 1.0);
  });

  it("speed=2.0000001 triggers run", () => {
    const result = gaitPick(2.0000001, 2.0, 4.0);
    assert.equal(result.clip, "run");
  });

  // ── rate boundary values ──

  it("rate exactly 0.4 is preserved (not further clamped)", () => {
    // speed / walkV = 0.4 → 0.4 / 1.0
    assert.equal(gaitPick(0.4, 1.0, undefined).rate, 0.4);
  });

  it("rate exactly 1.8 is preserved", () => {
    // speed / walkV = 1.8 → 1.8 / 1.0
    assert.equal(gaitPick(1.8, 1.0, undefined).rate, 1.8);
  });

  it("rate just below 0.4 is clamped up to 0.4", () => {
    assert.equal(gaitPick(0.39, 1.0, undefined).rate, 0.4);
  });

  it("rate just above 1.8 is clamped down to 1.8", () => {
    assert.equal(gaitPick(1.81, 1.0, undefined).rate, 1.8);
  });
});
