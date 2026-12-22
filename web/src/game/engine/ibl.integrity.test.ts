import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  IBL_DAY,
  IBL_NIGHT_SHARE,
  iblIntensity,
} from "./ibl.ts";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe("IBL constants", () => {
  it("IBL_DAY is 0.18", () => {
    assert.equal(IBL_DAY, 0.18);
  });

  it("IBL_NIGHT_SHARE is 0.3", () => {
    assert.equal(IBL_NIGHT_SHARE, 0.3);
  });

  it("IBL_DAY is positive", () => {
    assert.ok(IBL_DAY > 0);
  });

  it("IBL_NIGHT_SHARE is in (0, 1)", () => {
    assert.ok(IBL_NIGHT_SHARE > 0 && IBL_NIGHT_SHARE < 1);
  });
});

// ---------------------------------------------------------------------------
// iblIntensity – indoor path
// ---------------------------------------------------------------------------

describe("iblIntensity indoor", () => {
  it("returns IBL_DAY regardless of dayK when indoor is true", () => {
    for (const dayK of [-1, 0, 0.25, 0.5, 0.75, 1, 2]) {
      assert.equal(iblIntensity(dayK, true), IBL_DAY, `dayK=${dayK}`);
    }
  });
});

// ---------------------------------------------------------------------------
// iblIntensity – outdoor path, boundary values
// ---------------------------------------------------------------------------

describe("iblIntensity outdoor boundaries", () => {
  const nightFloor = IBL_DAY * IBL_NIGHT_SHARE; // 0.18 * 0.3 = 0.054

  it("dayK=0 (full night) returns IBL_DAY * IBL_NIGHT_SHARE", () => {
    const v = iblIntensity(0, false);
    assert.ok(Math.abs(v - nightFloor) < 1e-12, `got ${v}, expected ${nightFloor}`);
  });

  it("dayK=0.5 (threshold) returns IBL_DAY (full strength)", () => {
    const v = iblIntensity(0.5, false);
    assert.ok(Math.abs(v - IBL_DAY) < 1e-12, `got ${v}, expected ${IBL_DAY}`);
  });

  it("dayK=1 (full day) returns IBL_DAY (clamped at 1)", () => {
    const v = iblIntensity(1, false);
    assert.ok(Math.abs(v - IBL_DAY) < 1e-12, `got ${v}, expected ${IBL_DAY}`);
  });

  it("dayK > 1 still returns IBL_DAY (clamp upper)", () => {
    const v = iblIntensity(5, false);
    assert.ok(Math.abs(v - IBL_DAY) < 1e-12, `got ${v}, expected ${IBL_DAY}`);
  });

  it("negative dayK returns night floor (clamp lower)", () => {
    const v = iblIntensity(-3, false);
    assert.ok(Math.abs(v - nightFloor) < 1e-12, `got ${v}, expected ${nightFloor}`);
  });
});

// ---------------------------------------------------------------------------
// iblIntensity – outdoor smoothstep midpoint
// ---------------------------------------------------------------------------

describe("iblIntensity outdoor midpoint", () => {
  it("dayK=0.25 (midpoint of [0,0.5]) uses smoothstep(0.5)", () => {
    // x = 0.25/0.5 = 0.5, k = 0.5^2*(3-2*0.5) = 0.25*2 = 0.5
    const expected = IBL_DAY * (IBL_NIGHT_SHARE + (1 - IBL_NIGHT_SHARE) * 0.5);
    const v = iblIntensity(0.25, false);
    assert.ok(Math.abs(v - expected) < 1e-12, `got ${v}, expected ${expected}`);
  });

  it("dayK=0.125 uses smoothstep(0.25)", () => {
    // x = 0.125/0.5 = 0.25, k = 0.0625*2.5 = 0.15625
    const k = 0.25 * 0.25 * (3 - 2 * 0.25);
    const expected = IBL_DAY * (IBL_NIGHT_SHARE + (1 - IBL_NIGHT_SHARE) * k);
    const v = iblIntensity(0.125, false);
    assert.ok(Math.abs(v - expected) < 1e-12, `got ${v}, expected ${expected}`);
  });

  it("dayK=0.375 uses smoothstep(0.75)", () => {
    // x = 0.375/0.5 = 0.75, k = 0.5625*1.5 = 0.84375
    const k = 0.75 * 0.75 * (3 - 2 * 0.75);
    const expected = IBL_DAY * (IBL_NIGHT_SHARE + (1 - IBL_NIGHT_SHARE) * k);
    const v = iblIntensity(0.375, false);
    assert.ok(Math.abs(v - expected) < 1e-12, `got ${v}, expected ${expected}`);
  });
});

// ---------------------------------------------------------------------------
// iblIntensity – invariants
// ---------------------------------------------------------------------------

describe("iblIntensity outdoor invariants", () => {
  const nightFloor = IBL_DAY * IBL_NIGHT_SHARE;

  it("output is always in [nightFloor, IBL_DAY] for any dayK", () => {
    const samples = [-10, -1, -0.01, 0, 0.01, 0.1, 0.25, 0.49, 0.5, 0.51, 0.75, 1, 2, 100];
    for (const dayK of samples) {
      const v = iblIntensity(dayK, false);
      assert.ok(
        v >= nightFloor - 1e-15 && v <= IBL_DAY + 1e-15,
        `dayK=${dayK}: ${v} not in [${nightFloor}, ${IBL_DAY}]`,
      );
    }
  });

  it("is monotonically non-decreasing with dayK (outdoor)", () => {
    const steps = 200;
    let prev = iblIntensity(-1, false);
    for (let i = 0; i <= steps; i++) {
      const dayK = -1 + (3 * i) / steps; // range [-1, 2]
      const v = iblIntensity(dayK, false);
      assert.ok(v >= prev - 1e-15, `decreased at dayK=${dayK}: ${v} < ${prev}`);
      prev = v;
    }
  });

  it("is flat (constant IBL_DAY) for dayK >= 0.5", () => {
    const samples = [0.5, 0.6, 0.8, 1, 1.5, 10];
    for (const dayK of samples) {
      const v = iblIntensity(dayK, false);
      assert.ok(Math.abs(v - IBL_DAY) < 1e-12, `dayK=${dayK}: ${v} !== ${IBL_DAY}`);
    }
  });

  it("is flat (constant nightFloor) for dayK <= 0", () => {
    const samples = [-10, -1, -0.001, 0];
    for (const dayK of samples) {
      const v = iblIntensity(dayK, false);
      assert.ok(Math.abs(v - nightFloor) < 1e-12, `dayK=${dayK}: ${v} !== ${nightFloor}`);
    }
  });
});

// ---------------------------------------------------------------------------
// iblIntensity – outdoor vs indoor relationship
// ---------------------------------------------------------------------------

describe("iblIntensity outdoor vs indoor", () => {
  it("outdoor never exceeds indoor value", () => {
    const samples = [-1, 0, 0.25, 0.5, 0.75, 1, 2];
    for (const dayK of samples) {
      const outdoor = iblIntensity(dayK, false);
      const indoor = iblIntensity(dayK, true);
      assert.ok(outdoor <= indoor + 1e-15, `dayK=${dayK}: outdoor ${outdoor} > indoor ${indoor}`);
    }
  });

  it("outdoor equals indoor at dayK >= 0.5", () => {
    for (const dayK of [0.5, 1]) {
      const outdoor = iblIntensity(dayK, false);
      const indoor = iblIntensity(dayK, true);
      assert.ok(Math.abs(outdoor - indoor) < 1e-12, `dayK=${dayK}`);
    }
  });
});
