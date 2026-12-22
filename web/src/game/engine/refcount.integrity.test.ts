import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { acquireRef, releaseRef, zeroAfterUse } from "./refcount.ts";

// ---------------------------------------------------------------------------
// acquireRef
// ---------------------------------------------------------------------------
describe("acquireRef", () => {
  it("sets count to 1 on first acquire", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    assert.equal(m.get("a"), 1);
  });

  it("increments count on repeated acquires", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "a");
    acquireRef(m, "a");
    assert.equal(m.get("a"), 3);
  });

  it("tracks independent keys separately", () => {
    const m = new Map<string, number>();
    acquireRef(m, "x");
    acquireRef(m, "x");
    acquireRef(m, "y");
    assert.equal(m.get("x"), 2);
    assert.equal(m.get("y"), 1);
  });

  it("works with numeric keys", () => {
    const m = new Map<number, number>();
    acquireRef(m, 42);
    assert.equal(m.get(42), 1);
  });

  it("works with object-reference keys", () => {
    const m = new Map<object, number>();
    const key = { id: 1 };
    acquireRef(m, key);
    acquireRef(m, key);
    assert.equal(m.get(key), 2);
  });

  it("does not affect other keys when acquiring", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "b");
    acquireRef(m, "a");
    assert.equal(m.get("b"), 1);
  });

  it("correctly resumes from an existing count of 0", () => {
    const m = new Map<string, number>();
    m.set("a", 0);
    acquireRef(m, "a");
    assert.equal(m.get("a"), 1);
  });

  it("map size grows only for new keys", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "a");
    assert.equal(m.size, 1);
    acquireRef(m, "b");
    assert.equal(m.size, 2);
  });
});

// ---------------------------------------------------------------------------
// releaseRef
// ---------------------------------------------------------------------------
describe("releaseRef", () => {
  it("decrements count from 1 to 0", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(m.get("a"), 0);
  });

  it("decrements count from higher values", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "a");
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(m.get("a"), 2);
  });

  it("does not go below 0 (clamped)", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    releaseRef(m, "a");
    releaseRef(m, "a");
    assert.equal(m.get("a"), 0);
  });

  it("is a no-op for a key that was never acquired", () => {
    const m = new Map<string, number>();
    releaseRef(m, "missing");
    assert.equal(m.has("missing"), false);
  });

  it("does not remove the key from the map", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(m.has("a"), true);
  });

  it("does not affect other keys", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "b");
    releaseRef(m, "a");
    assert.equal(m.get("b"), 1);
  });

  it("works with numeric keys", () => {
    const m = new Map<number, number>();
    acquireRef(m, 7);
    acquireRef(m, 7);
    releaseRef(m, 7);
    assert.equal(m.get(7), 1);
  });

  it("works with object-reference keys", () => {
    const m = new Map<object, number>();
    const key = {};
    acquireRef(m, key);
    releaseRef(m, key);
    assert.equal(m.get(key), 0);
  });

  it("clamps when map is manually set to 0 before release", () => {
    const m = new Map<string, number>();
    m.set("a", 0);
    releaseRef(m, "a");
    assert.equal(m.get("a"), 0);
  });
});

// ---------------------------------------------------------------------------
// zeroAfterUse
// ---------------------------------------------------------------------------
describe("zeroAfterUse", () => {
  it("returns false for a key not in the map", () => {
    const m = new Map<string, number>();
    assert.equal(zeroAfterUse(m, "nope"), false);
  });

  it("returns true when count is exactly 0", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), true);
  });

  it("returns false when count is positive", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), false);
  });

  it("returns false when count is greater than 1", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), false);
  });

  it("returns true for manually inserted 0", () => {
    const m = new Map<string, number>();
    m.set("x", 0);
    assert.equal(zeroAfterUse(m, "x"), true);
  });

  it("transitions from false to true after full release", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), false);
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), false);
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), true);
  });

  it("transitions back to false after re-acquire", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), true);
    acquireRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), false);
  });

  it("works with numeric keys", () => {
    const m = new Map<number, number>();
    acquireRef(m, 0);
    releaseRef(m, 0);
    assert.equal(zeroAfterUse(m, 0), true);
  });

  it("works with object-reference keys", () => {
    const m = new Map<object, number>();
    const k = { v: 1 };
    acquireRef(m, k);
    releaseRef(m, k);
    assert.equal(zeroAfterUse(m, k), true);
  });

  it("returns false for a different object with same shape", () => {
    const m = new Map<object, number>();
    const k1 = { v: 1 };
    const k2 = { v: 1 };
    acquireRef(m, k1);
    releaseRef(m, k1);
    assert.equal(zeroAfterUse(m, k2), false);
  });
});

// ---------------------------------------------------------------------------
// Combined / integration invariants
// ---------------------------------------------------------------------------
describe("acquire-release invariants", () => {
  it("N acquires followed by N releases yields zeroAfterUse true", () => {
    const m = new Map<string, number>();
    const N = 50;
    for (let i = 0; i < N; i++) acquireRef(m, "k");
    for (let i = 0; i < N; i++) releaseRef(m, "k");
    assert.equal(m.get("k"), 0);
    assert.equal(zeroAfterUse(m, "k"), true);
  });

  it("N acquires followed by N-1 releases yields count 1", () => {
    const m = new Map<string, number>();
    const N = 10;
    for (let i = 0; i < N; i++) acquireRef(m, "k");
    for (let i = 0; i < N - 1; i++) releaseRef(m, "k");
    assert.equal(m.get("k"), 1);
    assert.equal(zeroAfterUse(m, "k"), false);
  });

  it("extra releases beyond zero stay at zero", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    for (let i = 0; i < 10; i++) releaseRef(m, "a");
    assert.equal(m.get("a"), 0);
    assert.equal(zeroAfterUse(m, "a"), true);
  });

  it("interleaved acquire/release on multiple keys", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    acquireRef(m, "b");
    acquireRef(m, "a");
    releaseRef(m, "b");
    releaseRef(m, "a");
    assert.equal(m.get("a"), 1);
    assert.equal(m.get("b"), 0);
    assert.equal(zeroAfterUse(m, "a"), false);
    assert.equal(zeroAfterUse(m, "b"), true);
  });

  it("acquire after zero revives the ref count", () => {
    const m = new Map<string, number>();
    acquireRef(m, "a");
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), true);
    acquireRef(m, "a");
    assert.equal(m.get("a"), 1);
    assert.equal(zeroAfterUse(m, "a"), false);
    releaseRef(m, "a");
    assert.equal(zeroAfterUse(m, "a"), true);
  });

  it("shared map with many keys stays consistent", () => {
    const m = new Map<number, number>();
    const keys = [1, 2, 3, 4, 5];
    for (const k of keys) {
      acquireRef(m, k);
      acquireRef(m, k);
    }
    assert.equal(m.size, 5);
    for (const k of keys) {
      assert.equal(m.get(k), 2);
    }
    for (const k of keys) releaseRef(m, k);
    for (const k of keys) {
      assert.equal(m.get(k), 1);
      assert.equal(zeroAfterUse(m, k), false);
    }
    for (const k of keys) releaseRef(m, k);
    for (const k of keys) {
      assert.equal(m.get(k), 0);
      assert.equal(zeroAfterUse(m, k), true);
    }
  });

  it("count is always a non-negative integer after any sequence", () => {
    const m = new Map<string, number>();
    acquireRef(m, "x");
    releaseRef(m, "x");
    releaseRef(m, "x");
    releaseRef(m, "x");
    acquireRef(m, "x");
    releaseRef(m, "x");
    const val = m.get("x")!;
    assert.equal(val >= 0, true);
    assert.equal(Number.isInteger(val), true);
  });

  it("boolean-like keys (true/false) work correctly", () => {
    const m = new Map<boolean, number>();
    acquireRef(m, true);
    acquireRef(m, false);
    acquireRef(m, true);
    releaseRef(m, true);
    assert.equal(m.get(true), 1);
    assert.equal(m.get(false), 1);
  });

  it("null and undefined as keys work correctly", () => {
    const m = new Map<null | undefined, number>();
    acquireRef(m, null);
    acquireRef(m, undefined);
    assert.equal(m.get(null), 1);
    assert.equal(m.get(undefined), 1);
    releaseRef(m, null);
    assert.equal(zeroAfterUse(m, null), true);
    assert.equal(zeroAfterUse(m, undefined), false);
  });

  it("empty string key works correctly", () => {
    const m = new Map<string, number>();
    acquireRef(m, "");
    assert.equal(m.get(""), 1);
    releaseRef(m, "");
    assert.equal(zeroAfterUse(m, ""), true);
  });
});
