import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { rng, seedRng } from "./rng.ts";

// ---------------------------------------------------------------------------
// Helper: manually compute mulberry32 to derive expected values
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pre-compute reference values for seed 42
const ref42 = mulberry32(42);
const expected42: number[] = Array.from({ length: 20 }, () => ref42());

// Pre-compute reference values for seed 0
const ref0 = mulberry32(0);
const expected0: number[] = Array.from({ length: 10 }, () => ref0());

// Pre-compute reference values for seed 1
const ref1 = mulberry32(1);
const expected1: number[] = Array.from({ length: 10 }, () => ref1());

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("rng – exported constant", () => {
  beforeEach(() => {
    // Reset to Math.random before each test so tests are independent
    seedRng(null);
  });

  test("rng is a function", () => {
    assert.equal(typeof rng, "function");
  });

  test("rng returns a number", () => {
    assert.equal(typeof rng(), "number");
  });

  test("rng() returns values in [0, 1) by default (Math.random)", () => {
    for (let i = 0; i < 100; i++) {
      const v = rng();
      assert.ok(v >= 0, `value ${v} should be >= 0`);
      assert.ok(v < 1, `value ${v} should be < 1`);
    }
  });

  test("rng takes zero arguments (length property)", () => {
    assert.equal(rng.length, 0);
  });
});

describe("seedRng – switching to deterministic stream", () => {
  beforeEach(() => {
    seedRng(null);
  });

  test("seedRng is a function", () => {
    assert.equal(typeof seedRng, "function");
  });

  test("after seedRng(42), rng() matches mulberry32(42) first value", () => {
    seedRng(42);
    assert.equal(rng(), expected42[0]);
  });

  test("after seedRng(42), first 20 values match reference exactly", () => {
    seedRng(42);
    for (let i = 0; i < 20; i++) {
      assert.equal(rng(), expected42[i], `mismatch at index ${i}`);
    }
  });

  test("re-seeding with same seed restarts the sequence", () => {
    seedRng(42);
    const first = rng();
    rng(); // advance
    seedRng(42);
    assert.equal(rng(), first);
  });

  test("re-seeding with same seed produces identical full sequence", () => {
    seedRng(42);
    const run1 = Array.from({ length: 20 }, () => rng());
    seedRng(42);
    const run2 = Array.from({ length: 20 }, () => rng());
    assert.deepStrictEqual(run1, run2);
  });

  test("different seeds produce different sequences", () => {
    seedRng(42);
    const run42 = Array.from({ length: 10 }, () => rng());
    seedRng(1);
    const run1 = Array.from({ length: 10 }, () => rng());
    // At least one value should differ (overwhelmingly likely, and deterministic here)
    const allSame = run42.every((v, i) => v === run1[i]);
    assert.ok(!allSame, "seed 42 and seed 1 should produce different sequences");
  });
});

describe("seedRng – seed 0", () => {
  test("seed 0 produces deterministic output matching reference", () => {
    seedRng(0);
    for (let i = 0; i < 10; i++) {
      assert.equal(rng(), expected0[i], `mismatch at index ${i}`);
    }
  });

  test("seed 0 values are in [0, 1)", () => {
    seedRng(0);
    for (let i = 0; i < 100; i++) {
      const v = rng();
      assert.ok(v >= 0 && v < 1, `value ${v} out of range`);
    }
  });
});

describe("seedRng – seed 1", () => {
  test("seed 1 produces deterministic output matching reference", () => {
    seedRng(1);
    for (let i = 0; i < 10; i++) {
      assert.equal(rng(), expected1[i], `mismatch at index ${i}`);
    }
  });
});

describe("seedRng – edge-case seeds", () => {
  beforeEach(() => {
    seedRng(null);
  });

  test("seed 0xFFFFFFFF (max uint32) produces values in [0, 1)", () => {
    seedRng(0xffffffff);
    for (let i = 0; i < 50; i++) {
      const v = rng();
      assert.ok(v >= 0 && v < 1, `value ${v} out of range`);
    }
  });

  test("seed 0xFFFFFFFF is deterministic", () => {
    seedRng(0xffffffff);
    const run1 = Array.from({ length: 10 }, () => rng());
    seedRng(0xffffffff);
    const run2 = Array.from({ length: 10 }, () => rng());
    assert.deepStrictEqual(run1, run2);
  });

  test("negative seed is coerced via >>> 0 and is deterministic", () => {
    seedRng(-1);
    const run1 = Array.from({ length: 10 }, () => rng());
    seedRng(-1);
    const run2 = Array.from({ length: 10 }, () => rng());
    assert.deepStrictEqual(run1, run2);
  });

  test("negative seed -1 behaves same as 0xFFFFFFFF (>>> 0 coercion)", () => {
    seedRng(-1);
    const runNeg = Array.from({ length: 10 }, () => rng());
    seedRng(0xffffffff);
    const runMax = Array.from({ length: 10 }, () => rng());
    assert.deepStrictEqual(runNeg, runMax);
  });

  test("large seed beyond 32 bits is truncated via >>> 0", () => {
    // 0x100000001 >>> 0 === 1
    seedRng(0x100000001);
    const runLarge = Array.from({ length: 10 }, () => rng());
    seedRng(1);
    const run1 = Array.from({ length: 10 }, () => rng());
    assert.deepStrictEqual(runLarge, run1);
  });

  test("fractional seed is truncated via >>> 0", () => {
    // 42.9 >>> 0 === 42
    seedRng(42.9);
    const runFrac = Array.from({ length: 10 }, () => rng());
    seedRng(42);
    const runInt = Array.from({ length: 10 }, () => rng());
    assert.deepStrictEqual(runFrac, runInt);
  });
});

describe("seedRng(null) – return to Math.random", () => {
  test("seedRng(null) makes rng() non-deterministic again", () => {
    seedRng(42);
    rng(); // consume one
    seedRng(null);
    // After returning to Math.random, values should still be in [0,1)
    for (let i = 0; i < 50; i++) {
      const v = rng();
      assert.ok(v >= 0 && v < 1, `value ${v} out of range`);
    }
  });

  test("seedRng(null) then seedRng(42) restarts deterministic stream", () => {
    seedRng(42);
    const first = rng();
    seedRng(null);
    rng(); // consume from Math.random
    seedRng(42);
    assert.equal(rng(), first);
  });

  test("calling seedRng(null) multiple times is harmless", () => {
    seedRng(null);
    seedRng(null);
    seedRng(null);
    const v = rng();
    assert.equal(typeof v, "number");
    assert.ok(v >= 0 && v < 1);
  });
});

describe("mulberry32 – output range invariant", () => {
  test("seeded rng never returns exactly 1.0 in 10000 samples", () => {
    seedRng(12345);
    for (let i = 0; i < 10000; i++) {
      const v = rng();
      assert.ok(v < 1, `value should be < 1, got ${v}`);
    }
  });

  test("seeded rng never returns a negative value in 10000 samples", () => {
    seedRng(12345);
    for (let i = 0; i < 10000; i++) {
      const v = rng();
      assert.ok(v >= 0, `value should be >= 0, got ${v}`);
    }
  });

  test("seeded rng returns finite numbers", () => {
    seedRng(99999);
    for (let i = 0; i < 1000; i++) {
      assert.ok(Number.isFinite(rng()));
    }
  });
});

describe("mulberry32 – distribution sanity", () => {
  test("10000 samples from seed 7 have both values < 0.5 and >= 0.5", () => {
    seedRng(7);
    let below = 0;
    let above = 0;
    for (let i = 0; i < 10000; i++) {
      if (rng() < 0.5) below++;
      else above++;
    }
    // Very loose check – just ensure it's not stuck on one side
    assert.ok(below > 100, `expected many values < 0.5, got ${below}`);
    assert.ok(above > 100, `expected many values >= 0.5, got ${above}`);
  });
});

describe("mulberry32 – successive calls advance state", () => {
  test("consecutive calls do not all return the same value", () => {
    seedRng(42);
    const values = new Set(Array.from({ length: 20 }, () => rng()));
    // 20 values from a good PRNG should all be unique
    assert.equal(values.size, 20, "expected 20 unique values");
  });
});

describe("no location in Node – default behavior", () => {
  // In Node, typeof location === "undefined", so the auto-seed code at module
  // level sets q = null and does NOT call seedRng. The default next is Math.random.
  test("rng works without any explicit seedRng call (module default)", () => {
    // We haven't called seedRng yet in this describe block, but beforeEach in
    // other blocks may have run. Just verify it doesn't throw.
    seedRng(null); // ensure Math.random
    const v = rng();
    assert.equal(typeof v, "number");
    assert.ok(v >= 0 && v < 1);
  });
});

describe("seedRng – rapid re-seeding", () => {
  test("seeding many different seeds in sequence, last one wins", () => {
    for (let s = 0; s < 50; s++) {
      seedRng(s);
    }
    // Now seeded with 49
    const ref49 = mulberry32(49);
    for (let i = 0; i < 5; i++) {
      assert.equal(rng(), ref49(), `mismatch at index ${i} for seed 49`);
    }
  });
});
