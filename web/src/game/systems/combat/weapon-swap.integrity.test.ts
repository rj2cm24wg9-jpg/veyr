import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SWAP_TIME,
  SWAP_CANCEL_AT,
  mainStack,
  altValid,
  swapPlan,
  altAfterEquip,
  rollAllowed,
  swapping,
  type SwapStack,
} from "./weapon-swap.ts";

// ---------------------------------------------------------------------------
// Helpers – stacks with unknown defs (not in ITEMS) so isMain → false
// ---------------------------------------------------------------------------
const unknownStack = (uid: string, equipped: boolean): SwapStack => ({
  uid,
  def: "__test_unknown_def__",
  equipped,
});

// ---------------------------------------------------------------------------
// Constants: ranges & ordering
// ---------------------------------------------------------------------------
describe("exported constants", () => {
  it("SWAP_TIME is a positive finite number", () => {
    assert.equal(typeof SWAP_TIME, "number");
    assert.ok(SWAP_TIME > 0);
    assert.ok(Number.isFinite(SWAP_TIME));
  });

  it("SWAP_CANCEL_AT is a positive finite number", () => {
    assert.equal(typeof SWAP_CANCEL_AT, "number");
    assert.ok(SWAP_CANCEL_AT > 0);
    assert.ok(Number.isFinite(SWAP_CANCEL_AT));
  });

  it("SWAP_CANCEL_AT < SWAP_TIME (cancel window opens before swap ends)", () => {
    assert.ok(SWAP_CANCEL_AT < SWAP_TIME);
  });

  it("SWAP_TIME equals 0.3 as documented", () => {
    assert.equal(SWAP_TIME, 0.3);
  });

  it("SWAP_CANCEL_AT equals 0.15 as documented", () => {
    assert.equal(SWAP_CANCEL_AT, 0.15);
  });
});

// ---------------------------------------------------------------------------
// rollAllowed – pure numeric predicate
// ---------------------------------------------------------------------------
describe("rollAllowed", () => {
  it("returns false before SWAP_CANCEL_AT", () => {
    assert.equal(rollAllowed(0), false);
    assert.equal(rollAllowed(SWAP_CANCEL_AT - 0.01), false);
    assert.equal(rollAllowed(SWAP_CANCEL_AT / 2), false);
  });

  it("returns true at exactly SWAP_CANCEL_AT", () => {
    assert.equal(rollAllowed(SWAP_CANCEL_AT), true);
  });

  it("returns true after SWAP_CANCEL_AT", () => {
    assert.equal(rollAllowed(SWAP_CANCEL_AT + 0.01), true);
    assert.equal(rollAllowed(SWAP_TIME), true);
    assert.equal(rollAllowed(1000), true);
  });

  it("returns true for Infinity (no swap under way)", () => {
    assert.equal(rollAllowed(Infinity), true);
  });

  it("returns false for negative elapsed", () => {
    assert.equal(rollAllowed(-1), false);
    assert.equal(rollAllowed(-0.01), false);
  });

  it("monotonicity: once true it stays true for larger values", () => {
    const samples = [-1, 0, 0.05, 0.1, 0.14, 0.15, 0.16, 0.2, 0.3, 0.5, 1, 100, Infinity];
    let seenTrue = false;
    for (const t of samples) {
      const r = rollAllowed(t);
      if (seenTrue) assert.equal(r, true, `expected true at ${t} after earlier true`);
      if (r) seenTrue = true;
    }
  });
});

// ---------------------------------------------------------------------------
// swapping – pure numeric predicate
// ---------------------------------------------------------------------------
describe("swapping", () => {
  it("returns true at elapsed = 0 (swap just started)", () => {
    assert.equal(swapping(0), true);
  });

  it("returns true between 0 and SWAP_TIME", () => {
    assert.equal(swapping(SWAP_CANCEL_AT), true);
    assert.equal(swapping(SWAP_TIME - 0.001), true);
    assert.equal(swapping(0.01), true);
  });

  it("returns false at exactly SWAP_TIME (swap finished)", () => {
    assert.equal(swapping(SWAP_TIME), false);
  });

  it("returns false after SWAP_TIME", () => {
    assert.equal(swapping(SWAP_TIME + 0.01), false);
    assert.equal(swapping(1), false);
    assert.equal(swapping(1000), false);
  });

  it("returns false for Infinity (no swap under way)", () => {
    assert.equal(swapping(Infinity), false);
  });

  it("returns false for negative elapsed", () => {
    assert.equal(swapping(-1), false);
    assert.equal(swapping(-0.001), false);
  });

  it("during a swap, roll is disallowed at start and allowed partway through", () => {
    // At t=0 swapping is true, roll is not allowed
    assert.equal(swapping(0), true);
    assert.equal(rollAllowed(0), false);
    // At SWAP_CANCEL_AT swapping is still true but roll becomes allowed
    assert.equal(swapping(SWAP_CANCEL_AT), true);
    assert.equal(rollAllowed(SWAP_CANCEL_AT), true);
  });

  it("after swap ends, swapping is false and roll is allowed", () => {
    assert.equal(swapping(SWAP_TIME), false);
    assert.equal(rollAllowed(SWAP_TIME), true);
  });
});

// ---------------------------------------------------------------------------
// mainStack – with unknown defs (isMain → false)
// ---------------------------------------------------------------------------
describe("mainStack", () => {
  it("returns undefined for an empty inventory", () => {
    assert.equal(mainStack([]), undefined);
  });

  it("returns undefined when no stack has a recognised weapon def", () => {
    const items: SwapStack[] = [unknownStack("a", true), unknownStack("b", false)];
    assert.equal(mainStack(items), undefined);
  });

  it("returns undefined when all stacks are unequipped (even if def were valid)", () => {
    const items: SwapStack[] = [unknownStack("a", false)];
    assert.equal(mainStack(items), undefined);
  });
});

// ---------------------------------------------------------------------------
// altValid – with unknown defs
// ---------------------------------------------------------------------------
describe("altValid", () => {
  it("returns false when altUid is null", () => {
    assert.equal(altValid([], null), false);
  });

  it("returns false when altUid is undefined", () => {
    assert.equal(altValid([], undefined), false);
  });

  it("returns false when altUid is empty string", () => {
    assert.equal(altValid([], ""), false);
  });

  it("returns false when altUid is not found in items", () => {
    const items: SwapStack[] = [unknownStack("a", false)];
    assert.equal(altValid(items, "nonexistent"), false);
  });

  it("returns false when the matching stack has an unknown def (isMain false)", () => {
    const items: SwapStack[] = [unknownStack("x", false)];
    assert.equal(altValid(items, "x"), false);
  });

  it("returns false for an empty items array regardless of altUid", () => {
    assert.equal(altValid([], "anything"), false);
  });
});

// ---------------------------------------------------------------------------
// swapPlan – with unknown defs (altValid always false → null)
// ---------------------------------------------------------------------------
describe("swapPlan", () => {
  it("returns null when altUid is null", () => {
    assert.equal(swapPlan([], null), null);
  });

  it("returns null when altUid is undefined", () => {
    assert.equal(swapPlan([], undefined), null);
  });

  it("returns null when alt is not valid (unknown def)", () => {
    const items: SwapStack[] = [unknownStack("a", false), unknownStack("b", true)];
    assert.equal(swapPlan(items, "a"), null);
  });

  it("returns null for empty inventory", () => {
    assert.equal(swapPlan([], "any"), null);
  });
});

// ---------------------------------------------------------------------------
// altAfterEquip – with unknown defs
// ---------------------------------------------------------------------------
describe("altAfterEquip", () => {
  it("returns null when target uid is not found", () => {
    const items: SwapStack[] = [unknownStack("a", true)];
    assert.equal(altAfterEquip(items, "missing", null), null);
  });

  it("returns null when target has unknown def (isMain false) and no prior alt", () => {
    const items: SwapStack[] = [unknownStack("x", false)];
    assert.equal(altAfterEquip(items, "x", null), null);
  });

  it("returns null when target has unknown def and altUid is also invalid", () => {
    const items: SwapStack[] = [unknownStack("x", false), unknownStack("y", false)];
    assert.equal(altAfterEquip(items, "x", "y"), null);
  });

  it("returns null when target is already equipped (unknown def)", () => {
    const items: SwapStack[] = [unknownStack("x", true)];
    // target.equipped is true → early return branch; altValid("y") is false → null
    assert.equal(altAfterEquip(items, "x", null), null);
  });

  it("returns null for empty inventory", () => {
    assert.equal(altAfterEquip([], "any", null), null);
  });
});

// ---------------------------------------------------------------------------
// Invariant: swapPlan result shape when non-null
// ---------------------------------------------------------------------------
describe("swapPlan result shape invariant", () => {
  it("if swapPlan ever returns non-null it has equipUid string and newAlt string|null", () => {
    // We can't easily produce a non-null result without real ITEMS entries,
    // but we verify the null path is consistent.
    const result = swapPlan([unknownStack("a", false)], "a");
    // With unknown defs altValid is false → null
    assert.equal(result, null);
  });
});

// ---------------------------------------------------------------------------
// Cross-function invariants with unknown defs
// ---------------------------------------------------------------------------
describe("cross-function invariants (unknown defs)", () => {
  it("if altValid is false then swapPlan is null", () => {
    const cases: Array<[SwapStack[], string | null]> = [
      [[], null],
      [[], "x"],
      [[unknownStack("a", false)], "a"],
      [[unknownStack("a", true)], "a"],
      [[unknownStack("a", false), unknownStack("b", true)], "a"],
    ];
    for (const [items, alt] of cases) {
      assert.equal(altValid(items, alt), false);
      assert.equal(swapPlan(items, alt), null);
    }
  });

  it("mainStack returns undefined when no recognised weapon is equipped", () => {
    const items: SwapStack[] = [
      unknownStack("a", true),
      unknownStack("b", false),
      unknownStack("c", true),
    ];
    assert.equal(mainStack(items), undefined);
  });
});

// ---------------------------------------------------------------------------
// Timing boundary: the exact transition points
// ---------------------------------------------------------------------------
describe("timing boundary transitions", () => {
  it("at t just below SWAP_CANCEL_AT: swapping true, rollAllowed false", () => {
    const t = SWAP_CANCEL_AT - Number.EPSILON * 1000;
    if (t < SWAP_CANCEL_AT) {
      assert.equal(swapping(t), true);
      assert.equal(rollAllowed(t), false);
    }
  });

  it("at t just below SWAP_TIME: swapping true", () => {
    const t = SWAP_TIME - Number.EPSILON * 1000;
    if (t < SWAP_TIME) {
      assert.equal(swapping(t), true);
    }
  });

  it("at t = SWAP_TIME: swapping false, rollAllowed true", () => {
    assert.equal(swapping(SWAP_TIME), false);
    assert.equal(rollAllowed(SWAP_TIME), true);
  });

  it("NaN elapsed: swapping false, rollAllowed false", () => {
    // elapsed >= 0 is false for NaN, elapsed >= SWAP_CANCEL_AT is false for NaN
    assert.equal(swapping(NaN), false);
    assert.equal(rollAllowed(NaN), false);
  });
});
