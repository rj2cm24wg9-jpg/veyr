import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SNEAK_MUL,
  isUnaware,
  hardPoise,
  openingMulFor,
} from "./crit-backstab.ts";

// Re-import BACKSTAB_MUL from dagger so we can reference the actual value the
// module depends on, without inventing a number.
import { BACKSTAB_MUL } from "./dagger.ts";

/* ------------------------------------------------------------------ */
/*  Exported constants – sanity                                        */
/* ------------------------------------------------------------------ */

describe("SNEAK_MUL constant", () => {
  it("is a finite positive number", () => {
    assert.equal(typeof SNEAK_MUL, "number");
    assert.ok(Number.isFinite(SNEAK_MUL));
    assert.ok(SNEAK_MUL > 0);
  });

  it("equals 1.5", () => {
    assert.equal(SNEAK_MUL, 1.5);
  });

  it("is greater than the normal opening (1.25)", () => {
    assert.ok(SNEAK_MUL > 1.25);
  });

  it("is less than or equal to BACKSTAB_MUL (dagger backstab is at least as strong)", () => {
    assert.ok(SNEAK_MUL <= BACKSTAB_MUL);
  });
});

describe("BACKSTAB_MUL (re-exported via dagger)", () => {
  it("is a finite positive number", () => {
    assert.equal(typeof BACKSTAB_MUL, "number");
    assert.ok(Number.isFinite(BACKSTAB_MUL));
    assert.ok(BACKSTAB_MUL > 0);
  });

  it("is >= SNEAK_MUL (dagger backstab is never weaker than generic sneak)", () => {
    assert.ok(BACKSTAB_MUL >= SNEAK_MUL);
  });
});

/* ------------------------------------------------------------------ */
/*  isUnaware                                                          */
/* ------------------------------------------------------------------ */

describe("isUnaware", () => {
  it("returns true for idle + not aggroed", () => {
    assert.equal(isUnaware({ state: "idle", aggro: false }), true);
  });

  it("returns false when aggroed even if idle", () => {
    assert.equal(isUnaware({ state: "idle", aggro: true }), false);
  });

  it("returns false for non-idle state without aggro", () => {
    assert.equal(isUnaware({ state: "chase", aggro: false }), false);
    assert.equal(isUnaware({ state: "attack", aggro: false }), false);
    assert.equal(isUnaware({ state: "patrol", aggro: false }), false);
  });

  it("returns false for non-idle state with aggro", () => {
    assert.equal(isUnaware({ state: "chase", aggro: true }), false);
  });

  it("returns false for empty-string state", () => {
    assert.equal(isUnaware({ state: "", aggro: false }), false);
  });
});

/* ------------------------------------------------------------------ */
/*  hardPoise                                                          */
/* ------------------------------------------------------------------ */

describe("hardPoise", () => {
  it("is true when crit is true regardless of other flags", () => {
    assert.equal(hardPoise(true, false, false), true);
    assert.equal(hardPoise(true, true, false), true);
    assert.equal(hardPoise(true, false, true), true);
    assert.equal(hardPoise(true, true, true), true);
  });

  it("is true for a backstab on an unaware foe (no crit needed)", () => {
    assert.equal(hardPoise(false, true, true), true);
  });

  it("is false for a backstab on an aware foe without crit", () => {
    assert.equal(hardPoise(false, true, false), false);
  });

  it("is false when neither crit nor backstab", () => {
    assert.equal(hardPoise(false, false, false), false);
    assert.equal(hardPoise(false, false, true), false);
  });
});

/* ------------------------------------------------------------------ */
/*  openingMulFor                                                      */
/* ------------------------------------------------------------------ */

describe("openingMulFor", () => {
  describe("dagger moveset backstab (CB-09)", () => {
    it("returns BACKSTAB_MUL for 'Backstab' with dagger moveset, unaware", () => {
      assert.equal(openingMulFor("Backstab", true, true), BACKSTAB_MUL);
    });

    it("returns BACKSTAB_MUL for 'Backstab' with dagger moveset, aware", () => {
      // Dagger backstab applies regardless of awareness
      assert.equal(openingMulFor("Backstab", true, false), BACKSTAB_MUL);
    });
  });

  describe("non-dagger backstab on unaware foe", () => {
    it("returns SNEAK_MUL", () => {
      assert.equal(openingMulFor("Backstab", false, true), SNEAK_MUL);
    });
  });

  describe("non-dagger backstab on aware foe", () => {
    it("returns the usual 1.25 opening", () => {
      assert.equal(openingMulFor("Backstab", false, false), 1.25);
    });
  });

  describe("non-backstab words", () => {
    it("returns 1.25 regardless of dagger or awareness", () => {
      assert.equal(openingMulFor("Normal", false, false), 1.25);
      assert.equal(openingMulFor("Normal", true, false), 1.25);
      assert.equal(openingMulFor("Normal", false, true), 1.25);
      assert.equal(openingMulFor("Normal", true, true), 1.25);
      assert.equal(openingMulFor("Heavy", false, false), 1.25);
      assert.equal(openingMulFor("", false, false), 1.25);
    });
  });

  describe("ordering / monotonicity of multipliers", () => {
    it("dagger backstab >= sneak backstab >= normal opening", () => {
      const dagger = openingMulFor("Backstab", true, true);
      const sneak = openingMulFor("Backstab", false, true);
      const normal = openingMulFor("Backstab", false, false);
      assert.ok(dagger >= sneak, "dagger backstab should be >= sneak backstab");
      assert.ok(sneak >= normal, "sneak backstab should be >= normal opening");
      assert.ok(normal > 1, "normal opening should be > 1 (still a bonus)");
    });

    it("all returned values are finite and positive", () => {
      const vals = [
        openingMulFor("Backstab", true, true),
        openingMulFor("Backstab", true, false),
        openingMulFor("Backstab", false, true),
        openingMulFor("Backstab", false, false),
        openingMulFor("Normal", false, false),
      ];
      for (const v of vals) {
        assert.equal(typeof v, "number");
        assert.ok(Number.isFinite(v));
        assert.ok(v > 0);
      }
    });
  });
});
