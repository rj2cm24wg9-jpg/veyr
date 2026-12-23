import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { clamp01 } from "./types.ts";

describe("clamp01", () => {
  // ── basic clamping ──────────────────────────────────────────────

  it("returns 0 for 0", () => {
    assert.equal(clamp01(0), 0);
  });

  it("returns 1 for 1", () => {
    assert.equal(clamp01(1), 1);
  });

  it("returns the value when inside (0, 1)", () => {
    assert.equal(clamp01(0.5), 0.5);
    assert.equal(clamp01(0.001), 0.001);
    assert.equal(clamp01(0.999), 0.999);
  });

  // ── lower bound clamping ────────────────────────────────────────

  it("clamps negative values to 0", () => {
    assert.equal(clamp01(-1), 0);
    assert.equal(clamp01(-0.0001), 0);
    assert.equal(clamp01(-100), 0);
  });

  it("returns 0 for -0 (clamped via Math.max)", () => {
    // Math.max(0, -0) === 0 per IEEE 754 / ES spec
    assert.equal(clamp01(-0), 0);
    // Object.is distinguishes +0/-0; actual result is +0
    assert.ok(Object.is(clamp01(-0), 0));
  });

  // ── upper bound clamping ────────────────────────────────────────

  it("clamps values above 1 to 1", () => {
    assert.equal(clamp01(1.0001), 1);
    assert.equal(clamp01(2), 1);
    assert.equal(clamp01(999), 1);
  });

  // ── non-finite inputs → 0 ──────────────────────────────────────

  it("returns 0 for NaN", () => {
    assert.equal(clamp01(NaN), 0);
  });

  it("returns 0 for Infinity", () => {
    assert.equal(clamp01(Infinity), 0);
  });

  it("returns 0 for -Infinity", () => {
    assert.equal(clamp01(-Infinity), 0);
  });

  // ── Number.isFinite guard ───────────────────────────────────────

  it("treats Number.MAX_VALUE as finite and clamps to 1", () => {
    assert.equal(clamp01(Number.MAX_VALUE), 1);
  });

  it("treats Number.MIN_VALUE (smallest positive subnormal) as in-range", () => {
    const v = Number.MIN_VALUE; // ~5e-324, positive and finite
    assert.equal(clamp01(v), v);
  });

  it("treats Number.EPSILON as in-range", () => {
    assert.equal(clamp01(Number.EPSILON), Number.EPSILON);
  });

  // ── return type ─────────────────────────────────────────────────

  it("always returns a number", () => {
    const cases = [0, 1, 0.5, -1, 2, NaN, Infinity, -Infinity, -0];
    for (const c of cases) {
      assert.equal(typeof clamp01(c), "number");
    }
  });

  // ── pure function invariant ─────────────────────────────────────

  it("is referentially transparent (same input → same output)", () => {
    for (const v of [0, 0.25, 0.5, 0.75, 1, -5, 5, NaN, Infinity]) {
      assert.equal(
        Object.is(clamp01(v), clamp01(v)),
        true,
        `clamp01(${v}) was not stable`,
      );
    }
  });

  // ── output range invariant ──────────────────────────────────────

  it("output is always in [0, 1] for any finite input", () => {
    const finites = [-1e308, -1, -0.5, 0, 0.5, 1, 1.5, 1e308];
    for (const v of finites) {
      const r = clamp01(v);
      assert.ok(r >= 0 && r <= 1, `clamp01(${v}) = ${r} out of [0,1]`);
    }
  });

  it("output is exactly 0 for any non-finite input", () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      assert.equal(clamp01(v), 0, `clamp01(${v}) should be 0`);
    }
  });
});
