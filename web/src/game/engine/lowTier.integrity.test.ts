import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  LOW_TIER_MODELS,
  setLowTierModels,
  lowTier,
  tierModelUrl,
} from "./lowTier.ts";

/**
 * Reset to default state after every test so tests are independent.
 * The default internal getter returns false.
 */
afterEach(() => {
  setLowTierModels(() => false);
});

// ---------------------------------------------------------------------------
// LOW_TIER_MODELS – static map invariants
// ---------------------------------------------------------------------------
describe("LOW_TIER_MODELS", () => {
  it("is a plain object", () => {
    assert.equal(typeof LOW_TIER_MODELS, "object");
    assert.ok(LOW_TIER_MODELS !== null);
  });

  it("has at least one entry", () => {
    assert.ok(Object.keys(LOW_TIER_MODELS).length > 0);
  });

  it("every key is a non-empty string", () => {
    for (const key of Object.keys(LOW_TIER_MODELS)) {
      assert.equal(typeof key, "string");
      assert.ok(key.length > 0);
    }
  });

  it("every value is a non-empty string", () => {
    for (const val of Object.values(LOW_TIER_MODELS)) {
      assert.equal(typeof val, "string");
      assert.ok(val.length > 0);
    }
  });

  it("keys and values are different (LOD is not the same file)", () => {
    for (const [key, val] of Object.entries(LOW_TIER_MODELS)) {
      assert.notEqual(key, val);
    }
  });

  it("every key ends with .glb", () => {
    for (const key of Object.keys(LOW_TIER_MODELS)) {
      assert.ok(key.endsWith(".glb"), `key does not end with .glb: ${key}`);
    }
  });

  it("every value ends with .glb", () => {
    for (const val of Object.values(LOW_TIER_MODELS)) {
      assert.ok(val.endsWith(".glb"), `value does not end with .glb: ${val}`);
    }
  });

  it("is a plain record (Readonly is type-level only, not frozen)", () => {
    assert.equal(Object.isFrozen(LOW_TIER_MODELS), false);
  });

  it("no duplicate values", () => {
    const vals = Object.values(LOW_TIER_MODELS);
    assert.equal(vals.length, new Set(vals).size);
  });

  it("contains the wolf LOD entry", () => {
    const keys = Object.keys(LOW_TIER_MODELS);
    const wolfKey = keys.find((k) => k.includes("wolf"));
    assert.ok(wolfKey, "expected a wolf entry in LOW_TIER_MODELS");
    assert.ok(LOW_TIER_MODELS[wolfKey].includes("wolf"));
  });
});

// ---------------------------------------------------------------------------
// lowTier() – default behaviour
// ---------------------------------------------------------------------------
describe("lowTier – defaults", () => {
  it("returns false by default", () => {
    assert.equal(lowTier(), false);
  });

  it("returns a boolean", () => {
    assert.equal(typeof lowTier(), "boolean");
  });
});

// ---------------------------------------------------------------------------
// setLowTierModels / lowTier – dynamic switching
// ---------------------------------------------------------------------------
describe("setLowTierModels + lowTier", () => {
  it("setting to () => true makes lowTier() true", () => {
    setLowTierModels(() => true);
    assert.equal(lowTier(), true);
  });

  it("setting back to () => false makes lowTier() false again", () => {
    setLowTierModels(() => true);
    assert.equal(lowTier(), true);
    setLowTierModels(() => false);
    assert.equal(lowTier(), false);
  });

  it("reads the getter lazily (toggling external state is reflected)", () => {
    let flag = false;
    setLowTierModels(() => flag);
    assert.equal(lowTier(), false);
    flag = true;
    assert.equal(lowTier(), true);
    flag = false;
    assert.equal(lowTier(), false);
  });

  it("multiple rapid toggles are consistent", () => {
    for (let i = 0; i < 20; i++) {
      const expected = i % 2 === 0;
      setLowTierModels(() => expected);
      assert.equal(lowTier(), expected);
    }
  });

  it("last setter wins when called multiple times", () => {
    setLowTierModels(() => true);
    setLowTierModels(() => false);
    setLowTierModels(() => true);
    assert.equal(lowTier(), true);
  });

  it("getter is invoked each call (not cached)", () => {
    let count = 0;
    setLowTierModels(() => { count++; return false; });
    lowTier();
    lowTier();
    lowTier();
    assert.equal(count, 3);
  });
});

// ---------------------------------------------------------------------------
// tierModelUrl – high tier (default / false)
// ---------------------------------------------------------------------------
describe("tierModelUrl – high tier", () => {
  it("returns the original URL for a mapped model when not low tier", () => {
    const url = Object.keys(LOW_TIER_MODELS)[0];
    assert.equal(tierModelUrl(url), url);
  });

  it("returns the original URL for an unmapped model when not low tier", () => {
    assert.equal(tierModelUrl("some/random/model.glb"), "some/random/model.glb");
  });

  it("returns empty string unchanged when not low tier", () => {
    assert.equal(tierModelUrl(""), "");
  });
});

// ---------------------------------------------------------------------------
// tierModelUrl – low tier
// ---------------------------------------------------------------------------
describe("tierModelUrl – low tier", () => {
  it("returns the LOD URL for a mapped model on low tier", () => {
    setLowTierModels(() => true);
    for (const [key, lod] of Object.entries(LOW_TIER_MODELS)) {
      assert.equal(tierModelUrl(key), lod);
    }
  });

  it("returns the original URL for an unmapped model on low tier", () => {
    setLowTierModels(() => true);
    const unmapped = "totally/unknown/model.glb";
    assert.equal(tierModelUrl(unmapped), unmapped);
  });

  it("returns empty string unchanged on low tier (falsy passthrough)", () => {
    setLowTierModels(() => true);
    // "" is falsy so (true && undefined) || "" → ""
    assert.equal(tierModelUrl(""), "");
  });

  it("LOD URL differs from the original URL", () => {
    setLowTierModels(() => true);
    for (const key of Object.keys(LOW_TIER_MODELS)) {
      assert.notEqual(tierModelUrl(key), key);
    }
  });
});

// ---------------------------------------------------------------------------
// tierModelUrl – switching mid-flight
// ---------------------------------------------------------------------------
describe("tierModelUrl – tier switching", () => {
  it("same URL returns original then LOD after switching to low", () => {
    const url = Object.keys(LOW_TIER_MODELS)[0];
    assert.equal(tierModelUrl(url), url);
    setLowTierModels(() => true);
    assert.equal(tierModelUrl(url), LOW_TIER_MODELS[url]);
  });

  it("same URL returns LOD then original after switching to high", () => {
    setLowTierModels(() => true);
    const url = Object.keys(LOW_TIER_MODELS)[0];
    assert.equal(tierModelUrl(url), LOW_TIER_MODELS[url]);
    setLowTierModels(() => false);
    assert.equal(tierModelUrl(url), url);
  });

  it("unmapped URL is unaffected by tier switches", () => {
    const url = "path/to/unique_model.glb";
    assert.equal(tierModelUrl(url), url);
    setLowTierModels(() => true);
    assert.equal(tierModelUrl(url), url);
    setLowTierModels(() => false);
    assert.equal(tierModelUrl(url), url);
  });
});

// ---------------------------------------------------------------------------
// tierModelUrl – edge-case inputs
// ---------------------------------------------------------------------------
describe("tierModelUrl – edge cases", () => {
  it("handles URL with query string (unmapped) on low tier", () => {
    setLowTierModels(() => true);
    const url = "model.glb?v=2";
    assert.equal(tierModelUrl(url), url);
  });

  it("handles URL with hash fragment (unmapped) on low tier", () => {
    setLowTierModels(() => true);
    const url = "model.glb#section";
    assert.equal(tierModelUrl(url), url);
  });

  it("is case-sensitive – wrong case does not match", () => {
    setLowTierModels(() => true);
    const url = Object.keys(LOW_TIER_MODELS)[0];
    const upper = url.toUpperCase();
    // Unless the upper-cased version happens to also be a key, it should pass through.
    if (!(upper in LOW_TIER_MODELS)) {
      assert.equal(tierModelUrl(upper), upper);
    }
  });

  it("does not partially match substrings of a key", () => {
    setLowTierModels(() => true);
    const key = Object.keys(LOW_TIER_MODELS)[0];
    const partial = key.slice(0, Math.max(1, key.length - 2));
    if (!(partial in LOW_TIER_MODELS)) {
      assert.equal(tierModelUrl(partial), partial);
    }
  });

  it("handles a very long unmapped URL gracefully", () => {
    setLowTierModels(() => true);
    const long = "a/".repeat(500) + "model.glb";
    assert.equal(tierModelUrl(long), long);
  });
});

// ---------------------------------------------------------------------------
// Return-type guarantees
// ---------------------------------------------------------------------------
describe("return types", () => {
  it("lowTier always returns a boolean", () => {
    assert.equal(typeof lowTier(), "boolean");
    setLowTierModels(() => true);
    assert.equal(typeof lowTier(), "boolean");
  });

  it("tierModelUrl always returns a string", () => {
    assert.equal(typeof tierModelUrl("x"), "string");
    setLowTierModels(() => true);
    assert.equal(typeof tierModelUrl("x"), "string");
  });

  it("setLowTierModels returns undefined", () => {
    const result = setLowTierModels(() => false);
    assert.equal(result, undefined);
  });
});
