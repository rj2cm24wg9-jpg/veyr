import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HUMANOID_KINDS,
  FINISH_BELOW,
  FINISH_IFRAME,
  isHumanoid,
  finishable,
  finishDamage,
  finishIframe,
  type FinishTarget,
} from "./finisher.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mkTarget(overrides: Partial<FinishTarget> = {}): FinishTarget {
  return {
    kind: "bandit",
    state: "stagger",
    hp: 10,
    max: 100,
    alive: true,
    puppet: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Exported constants – ranges & ordering
// ---------------------------------------------------------------------------

describe("HUMANOID_KINDS", () => {
  it("is a non-empty ReadonlySet of strings", () => {
    assert.ok(HUMANOID_KINDS instanceof Set);
    assert.ok(HUMANOID_KINDS.size > 0);
    for (const k of HUMANOID_KINDS) {
      assert.equal(typeof k, "string");
      assert.ok(k.length > 0, "kind must be a non-empty string");
    }
  });

  it("contains every kind listed in the source", () => {
    const expected = [
      "bandit", "deserter", "soldier", "redcap", "goblin",
      "drowned", "black_guard", "keep_knight", "undead_knight",
      "skeleton", "crypt_dead",
    ];
    for (const k of expected) {
      assert.ok(HUMANOID_KINDS.has(k), `missing kind: ${k}`);
    }
    assert.equal(HUMANOID_KINDS.size, expected.length, "unexpected extra kinds");
  });
});

describe("FINISH_BELOW", () => {
  it("is a number strictly between 0 and 1", () => {
    assert.equal(typeof FINISH_BELOW, "number");
    assert.ok(FINISH_BELOW > 0);
    assert.ok(FINISH_BELOW < 1);
  });

  it("equals 0.3", () => {
    assert.equal(FINISH_BELOW, 0.3);
  });
});

describe("FINISH_IFRAME", () => {
  it("is a positive number", () => {
    assert.equal(typeof FINISH_IFRAME, "number");
    assert.ok(FINISH_IFRAME > 0);
  });

  it("equals 0.9", () => {
    assert.equal(FINISH_IFRAME, 0.9);
  });
});

// ---------------------------------------------------------------------------
// isHumanoid
// ---------------------------------------------------------------------------

describe("isHumanoid", () => {
  it("returns true for every member of HUMANOID_KINDS", () => {
    for (const k of HUMANOID_KINDS) {
      assert.equal(isHumanoid(k), true, `expected true for "${k}"`);
    }
  });

  it("returns false for non-humanoid kinds", () => {
    for (const k of ["wolf", "dragon", "boss", "beast", "", "BANDIT", "Bandit"]) {
      assert.equal(isHumanoid(k), false, `expected false for "${k}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// finishable – boundary & invalid inputs
// ---------------------------------------------------------------------------

describe("finishable", () => {
  it("returns true for a canonical finishable target", () => {
    // hp/max = 10/100 = 0.10 < 0.3, staggered, alive, humanoid, not puppet
    assert.equal(finishable(mkTarget()), true);
  });

  // --- HP fraction boundary ---

  it("returns true just below the threshold", () => {
    // 29/100 = 0.29 < 0.3
    assert.equal(finishable(mkTarget({ hp: 29, max: 100 })), true);
  });

  it("returns false at exactly the threshold (hp/max === FINISH_BELOW)", () => {
    // 30/100 = 0.30, NOT strictly less than 0.3
    assert.equal(finishable(mkTarget({ hp: 30, max: 100 })), false);
  });

  it("returns false above the threshold", () => {
    assert.equal(finishable(mkTarget({ hp: 31, max: 100 })), false);
  });

  it("returns true for hp = 1 (minimal positive hp)", () => {
    assert.equal(finishable(mkTarget({ hp: 1, max: 100 })), true);
  });

  it("returns true for fractional hp just under threshold", () => {
    assert.equal(finishable(mkTarget({ hp: 2.99, max: 10 })), true);
  });

  // --- alive ---

  it("returns false when not alive", () => {
    assert.equal(finishable(mkTarget({ alive: false })), false);
  });

  // --- puppet ---

  it("returns false when puppet is true", () => {
    assert.equal(finishable(mkTarget({ puppet: true })), false);
  });

  it("returns true when puppet is undefined (defaults to non-puppet)", () => {
    const t = mkTarget();
    delete t.puppet;
    assert.equal(finishable(t), true);
  });

  it("returns true when puppet is explicitly false", () => {
    assert.equal(finishable(mkTarget({ puppet: false })), true);
  });

  // --- kind ---

  it("returns false for a non-humanoid kind", () => {
    assert.equal(finishable(mkTarget({ kind: "wolf" })), false);
  });

  it("returns false for an empty-string kind", () => {
    assert.equal(finishable(mkTarget({ kind: "" })), false);
  });

  // --- state ---

  it("returns false when state is not 'stagger'", () => {
    for (const state of ["idle", "attack", "dead", "run", "stunned", ""]) {
      assert.equal(finishable(mkTarget({ state })), false, `state="${state}" should not be finishable`);
    }
  });

  // --- max / hp edge cases ---

  it("returns false when max is 0 (division guard)", () => {
    assert.equal(finishable(mkTarget({ hp: 0, max: 0 })), false);
  });

  it("returns false when hp is 0", () => {
    assert.equal(finishable(mkTarget({ hp: 0, max: 100 })), false);
  });

  it("returns false when max is negative", () => {
    // max <= 0 → guarded by m.max > 0
    assert.equal(finishable(mkTarget({ hp: 1, max: -1 })), false);
  });

  // --- multiple disqualifying conditions at once ---

  it("returns false when several conditions fail simultaneously", () => {
    assert.equal(
      finishable(mkTarget({ alive: false, puppet: true, kind: "dragon", state: "idle", hp: 100, max: 100 })),
      false,
    );
  });
});

// ---------------------------------------------------------------------------
// finishDamage – monotonicity & invariants
// ---------------------------------------------------------------------------

describe("finishDamage", () => {
  it("returns at least the original damage", () => {
    assert.ok(finishDamage({ hp: 50 }, 30) >= 30);
  });

  it("returns at least ceil(hp) so the foe dies", () => {
    const result = finishDamage({ hp: 50 }, 30);
    assert.ok(result >= Math.ceil(50));
  });

  it("equals ceil(hp) when hp > dmg", () => {
    assert.equal(finishDamage({ hp: 50 }, 10), Math.ceil(50));
  });

  it("equals dmg when dmg >= hp", () => {
    assert.equal(finishDamage({ hp: 10 }, 100), 100);
  });

  it("equals dmg when dmg === hp (exact match)", () => {
    assert.equal(finishDamage({ hp: 40 }, 40), 40);
  });

  it("ceils fractional hp", () => {
    // hp = 5.2 → ceil = 6, dmg = 3 → max(3, 6) = 6
    assert.equal(finishDamage({ hp: 5.2 }, 3), 6);
  });

  it("handles hp = 0 gracefully", () => {
    // ceil(0) = 0, max(10, 0) = 10
    assert.equal(finishDamage({ hp: 0 }, 10), 10);
  });

  it("handles dmg = 0", () => {
    // max(0, ceil(5)) = 5
    assert.equal(finishDamage({ hp: 5 }, 0), 5);
  });

  it("handles both zero", () => {
    assert.equal(finishDamage({ hp: 0 }, 0), 0);
  });

  it("is monotonically non-decreasing in dmg for fixed hp", () => {
    const hp = 20;
    let prev = finishDamage({ hp }, 0);
    for (let d = 1; d <= 50; d++) {
      const cur = finishDamage({ hp }, d);
      assert.ok(cur >= prev, `finishDamage({hp:${hp}}, ${d}) < finishDamage({hp:${hp}}, ${d - 1})`);
      prev = cur;
    }
  });

  it("is monotonically non-decreasing in hp for fixed dmg", () => {
    const dmg = 10;
    let prev = finishDamage({ hp: 0 }, dmg);
    for (let h = 1; h <= 50; h++) {
      const cur = finishDamage({ hp: h }, dmg);
      assert.ok(cur >= prev, `finishDamage({hp:${h}}, ${dmg}) < finishDamage({hp:${h - 1}}, ${dmg})`);
      prev = cur;
    }
  });

  it("always returns an integer (ceil guarantees this when hp dominates)", () => {
    // When hp dominates, result = ceil(hp) which is integer.
    // When dmg dominates and dmg is integer, result is integer.
    for (const hp of [0.1, 1.5, 3.9, 10]) {
      const r = finishDamage({ hp }, 1);
      assert.equal(r, Math.ceil(hp));
      assert.ok(Number.isInteger(r));
    }
  });
});

// ---------------------------------------------------------------------------
// finishIframe – monotonicity & documented invariant
// ---------------------------------------------------------------------------

describe("finishIframe", () => {
  it("returns FINISH_IFRAME when current is 0", () => {
    assert.equal(finishIframe(0), FINISH_IFRAME);
  });

  it("returns FINISH_IFRAME when current < FINISH_IFRAME", () => {
    assert.equal(finishIframe(0.5), FINISH_IFRAME);
  });

  it("returns current when current > FINISH_IFRAME (never shortens)", () => {
    assert.equal(finishIframe(2.0), 2.0);
  });

  it("returns FINISH_IFRAME when current === FINISH_IFRAME", () => {
    assert.equal(finishIframe(FINISH_IFRAME), FINISH_IFRAME);
  });

  it("never returns less than FINISH_IFRAME", () => {
    for (const v of [0, 0.1, 0.5, 0.89, 0.9, 0.91, 1, 5, 100]) {
      assert.ok(finishIframe(v) >= FINISH_IFRAME, `finishIframe(${v}) < FINISH_IFRAME`);
    }
  });

  it("is monotonically non-decreasing", () => {
    let prev = finishIframe(0);
    for (let c = 0.1; c <= 3; c += 0.1) {
      const cur = finishIframe(c);
      assert.ok(cur >= prev, `finishIframe(${c}) < finishIframe(${(c - 0.1).toFixed(1)})`);
      prev = cur;
    }
  });

  it("handles negative current (treats as shorter than FINISH_IFRAME)", () => {
    assert.equal(finishIframe(-1), FINISH_IFRAME);
  });
});
