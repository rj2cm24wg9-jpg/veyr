import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectDisposable } from "./dispose.ts";
import { tagOf } from "./tag.ts";

// ---------------------------------------------------------------------------
// Helpers – minimal disposable-like objects that carry a tag so tagOf works.
// We stamp each object via tagOf() to set the owner field, mirroring how the
// engine marks resources.
// ---------------------------------------------------------------------------

function makeResource(owner: string = "local"): { dispose: () => void } {
  const res = { dispose() {}, userData: { owner } } as any;
  return res;
}

// ===========================================================================
// Tests
// ===========================================================================

describe("dispose module exports", () => {
  it("selectDisposable is exported as a function", () => {
    assert.equal(typeof selectDisposable, "function");
  });

  it("selectDisposable has length 2 (owned, inUse)", () => {
    assert.equal(selectDisposable.length, 2);
  });
});

describe("selectDisposable – basic behaviour", () => {
  it("returns an array", () => {
    const result = selectDisposable([], new Set<any>());
    assert.ok(Array.isArray(result));
  });

  it("returns empty array when owned is empty", () => {
    const result = selectDisposable([], new Set<any>());
    assert.equal(result.length, 0);
  });

  it("returns all owned resources when none are in use and none are shared", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const result = selectDisposable([a, b] as any, new Set<any>());
    assert.equal(result.length, 2);
    assert.ok(result.includes(a as any));
    assert.ok(result.includes(b as any));
  });

  it("excludes resources present in the inUse set", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const inUse = new Set([a]) as ReadonlySet<any>;
    const result = selectDisposable([a, b] as any, inUse);
    assert.equal(result.length, 1);
    assert.ok(result.includes(b as any));
    assert.ok(!result.includes(a as any));
  });

  it("excludes resources whose tag owner is 'shared'", () => {
    const a = makeResource("shared");
    const b = makeResource("local");
    const result = selectDisposable([a, b] as any, new Set<any>());
    assert.equal(result.length, 1);
    assert.ok(result.includes(b as any));
    assert.ok(!result.includes(a as any));
  });

  it("excludes resources that are both in-use AND shared", () => {
    const a = makeResource("shared");
    const inUse = new Set([a]) as ReadonlySet<any>;
    const result = selectDisposable([a] as any, inUse);
    assert.equal(result.length, 0);
  });
});

describe("selectDisposable – deduplication", () => {
  it("deduplicates identical references in owned", () => {
    const a = makeResource("local");
    const result = selectDisposable([a, a, a] as any, new Set<any>());
    assert.equal(result.length, 1);
  });

  it("deduplicates even when resource is not filtered out", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const result = selectDisposable([a, b, a, b] as any, new Set<any>());
    assert.equal(result.length, 2);
  });

  it("deduplicates before filtering by inUse", () => {
    const a = makeResource("local");
    const inUse = new Set([a]) as ReadonlySet<any>;
    const result = selectDisposable([a, a] as any, inUse);
    assert.equal(result.length, 0);
  });
});

describe("selectDisposable – edge cases", () => {
  it("handles a single owned resource not in use", () => {
    const a = makeResource("local");
    const result = selectDisposable([a] as any, new Set<any>());
    assert.equal(result.length, 1);
    assert.strictEqual(result[0], a);
  });

  it("handles a single owned resource that IS in use", () => {
    const a = makeResource("local");
    const result = selectDisposable([a] as any, new Set([a]) as ReadonlySet<any>);
    assert.equal(result.length, 0);
  });

  it("returns empty when all resources are shared", () => {
    const a = makeResource("shared");
    const b = makeResource("shared");
    const result = selectDisposable([a, b] as any, new Set<any>());
    assert.equal(result.length, 0);
  });

  it("returns empty when all resources are in use", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const inUse = new Set([a, b]) as ReadonlySet<any>;
    const result = selectDisposable([a, b] as any, inUse);
    assert.equal(result.length, 0);
  });

  it("preserves non-shared, non-in-use resources in a mixed list", () => {
    const shared1 = makeResource("shared");
    const inUse1 = makeResource("local");
    const free1 = makeResource("local");
    const free2 = makeResource("local");
    const inUse = new Set([inUse1]) as ReadonlySet<any>;
    const result = selectDisposable(
      [shared1, inUse1, free1, free2] as any,
      inUse,
    );
    assert.equal(result.length, 2);
    assert.ok(result.includes(free1 as any));
    assert.ok(result.includes(free2 as any));
  });

  it("works with an iterable (generator) as owned", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    function* gen() {
      yield a;
      yield b;
    }
    const result = selectDisposable(gen() as any, new Set<any>());
    assert.equal(result.length, 2);
  });

  it("works with an empty Set as inUse", () => {
    const a = makeResource("local");
    const result = selectDisposable([a] as any, new Set<any>() as ReadonlySet<any>);
    assert.equal(result.length, 1);
  });

  it("does not include resources with owner 'shared' even if not in inUse set", () => {
    const s = makeResource("shared");
    const result = selectDisposable([s] as any, new Set<any>());
    assert.equal(result.length, 0);
  });

  it("includes resources with non-'shared' owner strings", () => {
    const a = makeResource("player");
    const b = makeResource("enemy");
    const c = makeResource("");
    const result = selectDisposable([a, b, c] as any, new Set<any>());
    assert.equal(result.length, 3);
  });
});

describe("selectDisposable – return value invariants", () => {
  it("returned array contains only items from the owned input", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const extra = makeResource("local");
    const result = selectDisposable([a, b] as any, new Set<any>());
    for (const item of result) {
      assert.ok(item === a || item === b);
    }
    assert.ok(!result.includes(extra as any));
  });

  it("returned array has no duplicate entries", () => {
    const a = makeResource("local");
    const b = makeResource("local");
    const result = selectDisposable([a, b, a, b, a] as any, new Set<any>());
    const unique = new Set(result);
    assert.equal(result.length, unique.size);
  });

  it("result is a plain Array instance", () => {
    const result = selectDisposable([], new Set<any>());
    assert.ok(result instanceof Array);
  });

  it("result is mutable (not frozen)", () => {
    const result = selectDisposable([], new Set<any>());
    (result as any).push(makeResource("local") as any); // should not throw
    assert.equal(result.length, 1);
  });
});
