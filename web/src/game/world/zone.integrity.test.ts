// Integrity tests for web/src/game/world/zone.ts
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ZONE_BUILDERS, registerZone } from "./zone.ts";
import type { ZoneBuilder } from "./zone.ts";
import type { ZoneId } from "../data/zones.ts";

/**
 * Helper: create a fake loader that returns a dummy ZoneBuilder.
 * Tracks whether it was ever called via `called` flag.
 */
function fakeLoader(): (() => Promise<ZoneBuilder>) & { called: boolean } {
  const fn = (async () => {
    fn.called = true;
    return (() => ({})) as unknown as ZoneBuilder;
  }) as (() => Promise<ZoneBuilder>) & { called: boolean };
  fn.called = false;
  return fn;
}

/** Wipe every key we may have added so tests are isolated. */
function clearBuilders() {
  for (const k of Object.keys(ZONE_BUILDERS)) {
    delete (ZONE_BUILDERS as Record<string, unknown>)[k];
  }
}

describe("ZONE_BUILDERS initial state", () => {
  beforeEach(() => clearBuilders());

  it("is a plain object", () => {
    assert.equal(typeof ZONE_BUILDERS, "object");
    assert.notEqual(ZONE_BUILDERS, null);
  });

  it("starts with zero own keys after clearing", () => {
    assert.equal(Object.keys(ZONE_BUILDERS).length, 0);
  });

  it("is not frozen (mutable record)", () => {
    assert.equal(Object.isFrozen(ZONE_BUILDERS), false);
  });

  it("is not an array", () => {
    assert.equal(Array.isArray(ZONE_BUILDERS), false);
  });
});

describe("registerZone stores loaders", () => {
  beforeEach(() => clearBuilders());

  it("adds a loader under the given id", () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    assert.equal(ZONE_BUILDERS["enchanted_forest" as ZoneId], loader);
  });

  it("stored loader is a function", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(typeof ZONE_BUILDERS["enchanted_forest" as ZoneId], "function");
  });

  it("returns undefined (void function)", () => {
    const result = registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(result, undefined);
  });

  it("key appears in Object.keys after registration", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.ok(Object.keys(ZONE_BUILDERS).includes("enchanted_forest"));
  });

  it("does not add unrelated keys", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(Object.keys(ZONE_BUILDERS).length, 1);
  });
});

describe("registerZone overwrites loaders", () => {
  beforeEach(() => clearBuilders());

  it("second registration replaces the first loader", () => {
    const first = fakeLoader();
    const second = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, first);
    registerZone("enchanted_forest" as ZoneId, second);
    assert.equal(ZONE_BUILDERS["enchanted_forest" as ZoneId], second);
  });

  it("overwritten key count stays at one", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(Object.keys(ZONE_BUILDERS).length, 1);
  });

  it("first loader is no longer referenced", () => {
    const first = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, first);
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.notEqual(ZONE_BUILDERS["enchanted_forest" as ZoneId], first);
  });
});

describe("loader identity and non-invocation", () => {
  beforeEach(() => clearBuilders());

  it("does not invoke the loader on registration", () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    assert.equal(loader.called, false);
  });

  it("loader is callable and returns a promise", () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    const stored = ZONE_BUILDERS["enchanted_forest" as ZoneId]!;
    const result = stored();
    assert.ok(result instanceof Promise);
  });

  it("calling the stored loader resolves to a function (ZoneBuilder)", async () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    const builder = await ZONE_BUILDERS["enchanted_forest" as ZoneId]!();
    assert.equal(typeof builder, "function");
  });

  it("calling the stored loader marks it as called", async () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    await ZONE_BUILDERS["enchanted_forest" as ZoneId]!();
    assert.equal(loader.called, true);
  });

  it("strict identity: stored reference === original reference", () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    assert.equal(ZONE_BUILDERS["enchanted_forest" as ZoneId] === loader, true);
  });
});

describe("multiple zone keys", () => {
  beforeEach(() => clearBuilders());

  it("can register two different zone ids", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    registerZone("crystal_caves" as ZoneId, fakeLoader());
    assert.equal(Object.keys(ZONE_BUILDERS).length, 2);
  });

  it("each id maps to its own loader", () => {
    const a = fakeLoader();
    const b = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, a);
    registerZone("crystal_caves" as ZoneId, b);
    assert.equal(ZONE_BUILDERS["enchanted_forest" as ZoneId], a);
    assert.equal(ZONE_BUILDERS["crystal_caves" as ZoneId], b);
  });

  it("loaders for different ids are not the same object", () => {
    const a = fakeLoader();
    const b = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, a);
    registerZone("crystal_caves" as ZoneId, b);
    assert.notEqual(
      ZONE_BUILDERS["enchanted_forest" as ZoneId],
      ZONE_BUILDERS["crystal_caves" as ZoneId],
    );
  });

  it("unregistered id returns undefined", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(ZONE_BUILDERS["crystal_caves" as ZoneId], undefined);
  });

  it("deleting one key does not affect the other", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    registerZone("crystal_caves" as ZoneId, fakeLoader());
    delete (ZONE_BUILDERS as Record<string, unknown>)["enchanted_forest"];
    assert.equal(ZONE_BUILDERS["enchanted_forest" as ZoneId], undefined);
    assert.notEqual(ZONE_BUILDERS["crystal_caves" as ZoneId], undefined);
  });

  it("three registrations yield three keys", () => {
    registerZone("a" as ZoneId, fakeLoader());
    registerZone("b" as ZoneId, fakeLoader());
    registerZone("c" as ZoneId, fakeLoader());
    assert.equal(Object.keys(ZONE_BUILDERS).length, 3);
  });
});

describe("key handling edge cases", () => {
  beforeEach(() => clearBuilders());

  it("'in' operator detects registered key", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal("enchanted_forest" in ZONE_BUILDERS, true);
  });

  it("'in' operator returns false for missing key", () => {
    assert.equal("nonexistent" in ZONE_BUILDERS, false);
  });

  it("hasOwnProperty returns true for registered key", () => {
    registerZone("enchanted_forest" as ZoneId, fakeLoader());
    assert.equal(
      Object.prototype.hasOwnProperty.call(ZONE_BUILDERS, "enchanted_forest"),
      true,
    );
  });

  it("Object.values contains the registered loader", () => {
    const loader = fakeLoader();
    registerZone("enchanted_forest" as ZoneId, loader);
    assert.ok(Object.values(ZONE_BUILDERS).includes(loader));
  });
});
