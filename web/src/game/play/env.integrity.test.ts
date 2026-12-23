import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SILENT } from "./env.ts";

describe("env module exports", () => {
  it("exports SILENT", () => {
    assert.ok(SILENT !== null && SILENT !== undefined);
  });

  it("SILENT is an object", () => {
    assert.equal(typeof SILENT, "object");
  });

  it("SILENT is not null", () => {
    assert.notEqual(SILENT, null);
  });
});

describe("SILENT proxy behaviour", () => {
  it("accessing an arbitrary property returns a function", () => {
    const val = (SILENT as any).play;
    assert.equal(typeof val, "function");
  });

  it("accessing another arbitrary property returns a function", () => {
    assert.equal(typeof (SILENT as any).stop, "function");
  });

  it("accessing a numeric property returns a function", () => {
    assert.equal(typeof (SILENT as any)[0], "function");
  });

  it("accessing a symbol property returns a function", () => {
    const sym = Symbol("test");
    assert.equal(typeof (SILENT as any)[sym], "function");
  });

  it("calling a proxied method returns undefined", () => {
    const result = (SILENT as any).play();
    assert.equal(result, undefined);
  });

  it("calling a proxied method with arguments returns undefined", () => {
    const result = (SILENT as any).play("sound.mp3", 1.0, true);
    assert.equal(result, undefined);
  });

  it("calling stop() returns undefined", () => {
    assert.equal((SILENT as any).stop(), undefined);
  });

  it("calling pause() returns undefined", () => {
    assert.equal((SILENT as any).pause(), undefined);
  });

  it("calling resume() returns undefined", () => {
    assert.equal((SILENT as any).resume(), undefined);
  });

  it("different property accesses each return a function", () => {
    const a = (SILENT as any).foo;
    const b = (SILENT as any).bar;
    assert.equal(typeof a, "function");
    assert.equal(typeof b, "function");
  });

  it("returned functions are identical (same trap result)", () => {
    // The proxy get trap is `() => () => undefined`, so each access creates a new arrow fn
    // We just verify both are callable and return undefined
    const a = (SILENT as any).x;
    const b = (SILENT as any).y;
    assert.equal(a(), undefined);
    assert.equal(b(), undefined);
  });

  it("nested property access returns a function (not chainable object)", () => {
    // (SILENT as any).a is a function; (SILENT as any).a.b would be undefined on that function
    // unless it has that prop — just verify first level works
    const fn = (SILENT as any).nested;
    assert.equal(typeof fn, "function");
    assert.equal(fn(), undefined);
  });

  it("calling with no arguments returns undefined", () => {
    assert.equal((SILENT as any).noArgs(), undefined);
  });

  it("calling with many arguments returns undefined", () => {
    assert.equal((SILENT as any).manyArgs(1, 2, 3, 4, 5), undefined);
  });

  it("property access is repeatable and stable", () => {
    const first = typeof (SILENT as any).stable;
    const second = typeof (SILENT as any).stable;
    assert.equal(first, second);
    assert.equal(first, "function");
  });

  it("SILENT does not throw on any property access", () => {
    assert.doesNotThrow(() => {
      void (SILENT as any).anything;
    });
  });

  it("SILENT method calls do not throw", () => {
    assert.doesNotThrow(() => {
      (SILENT as any).whatever("arg");
    });
  });

  it("SILENT toString access returns a function", () => {
    assert.equal(typeof (SILENT as any).toString, "function");
  });

  it("SILENT valueOf access returns a function", () => {
    assert.equal(typeof (SILENT as any).valueOf, "function");
  });

  it("SILENT constructor access returns a function", () => {
    assert.equal(typeof (SILENT as any).constructor, "function");
  });

  it("returned function has no meaningful return value", () => {
    const ret = (SILENT as any).test("a", "b");
    assert.equal(ret, undefined);
  });

  it("SILENT is not a function itself", () => {
    assert.notEqual(typeof SILENT, "function");
  });

  it("SILENT is not an array", () => {
    assert.equal(Array.isArray(SILENT), false);
  });
});

describe("SILENT identity", () => {
  it("re-importing yields the same reference", async () => {
    const mod = await import("./env.ts");
    assert.equal(mod.SILENT, SILENT);
  });

  it("SILENT strictly equals itself", () => {
    assert.equal(SILENT, SILENT);
  });
});
