/**
 * E01 – Equipment ID integrity tests.
 *
 * Validates referential integrity across every exported data structure in
 * items.ts: ITEMS, BASE_ITEMS, PLAY_ITEMS, RECIPES, BASE_RECIPES,
 * DESCRIPTIONS, MODIFIERS, SET_BONUS.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ITEMS,
  BASE_ITEMS,
  PLAY_ITEMS,
  RECIPES,
  BASE_RECIPES,
  DESCRIPTIONS,
  MODIFIERS,
  SET_BONUS,
} from "./items.ts";

// ---------------------------------------------------------------------------
// 1. ITEMS / BASE_ITEMS / PLAY_ITEMS key-id consistency & uniqueness
// ---------------------------------------------------------------------------

describe("ITEMS key-id consistency", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(ITEMS)) {
      assert.equal(key, def.id, `ITEMS key "${key}" !== def.id "${def.id}"`);
    }
  });
});

describe("BASE_ITEMS uniqueness", () => {
  it("ids are unique across the BASE_ITEMS array", () => {
    const seen = new Set<string>();
    for (const def of BASE_ITEMS) {
      assert.ok(!seen.has(def.id), `duplicate BASE_ITEMS id "${def.id}"`);
      seen.add(def.id);
    }
  });
});

describe("PLAY_ITEMS key-id consistency", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(PLAY_ITEMS)) {
      assert.equal(key, def.id, `PLAY_ITEMS key "${key}" !== def.id "${def.id}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. RECIPES & BASE_RECIPES referential integrity and uniqueness
// ---------------------------------------------------------------------------

describe("RECIPES integrity", () => {
  it("every recipe out exists in PLAY_ITEMS", () => {
    for (const r of RECIPES) {
      assert.ok(r.out in PLAY_ITEMS, `RECIPES "${r.id}" out "${r.out}" not in PLAY_ITEMS`);
    }
  });

  it("every recipe input id exists in PLAY_ITEMS with positive count", () => {
    for (const r of RECIPES) {
      for (const inp of r.inputs) {
        assert.ok(inp.id in PLAY_ITEMS, `RECIPES "${r.id}" input "${inp.id}" not in PLAY_ITEMS`);
        assert.ok(inp.n > 0, `RECIPES "${r.id}" input "${inp.id}" has non-positive count ${inp.n}`);
      }
    }
  });
});

describe("BASE_RECIPES integrity", () => {
  it("every recipe out exists in PLAY_ITEMS", () => {
    for (const r of BASE_RECIPES) {
      assert.ok(r.out in PLAY_ITEMS, `BASE_RECIPES "${r.id}" out "${r.out}" not in PLAY_ITEMS`);
    }
  });

  it("every recipe input id exists in PLAY_ITEMS with positive count", () => {
    for (const r of BASE_RECIPES) {
      for (const inp of r.inputs) {
        assert.ok(inp.id in PLAY_ITEMS, `BASE_RECIPES "${r.id}" input "${inp.id}" not in PLAY_ITEMS`);
        assert.ok(inp.n > 0, `BASE_RECIPES "${r.id}" input "${inp.id}" has non-positive count ${inp.n}`);
      }
    }
  });
});

describe("recipe id uniqueness across RECIPES and BASE_RECIPES", () => {
  it("no duplicate ids", () => {
    const seen = new Set<string>();
    for (const r of RECIPES) {
      assert.ok(!seen.has(r.id), `duplicate recipe id "${r.id}" in RECIPES`);
      seen.add(r.id);
    }
    for (const r of BASE_RECIPES) {
      assert.ok(!seen.has(r.id), `duplicate recipe id "${r.id}" across RECIPES/BASE_RECIPES`);
      seen.add(r.id);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. DESCRIPTIONS keys exist in PLAY_ITEMS
// ---------------------------------------------------------------------------

describe("DESCRIPTIONS integrity", () => {
  it("every key exists in PLAY_ITEMS", () => {
    for (const key of Object.keys(DESCRIPTIONS)) {
      assert.ok(key in PLAY_ITEMS, `DESCRIPTIONS key "${key}" not in PLAY_ITEMS`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. MODIFIERS key-id consistency & cost item ids
// ---------------------------------------------------------------------------

describe("MODIFIERS integrity", () => {
  it("every key equals its def.id", () => {
    for (const [key, def] of Object.entries(MODIFIERS)) {
      assert.equal(key, def.id, `MODIFIERS key "${key}" !== def.id "${def.id}"`);
    }
  });

  it("every cost item id exists in PLAY_ITEMS", () => {
    for (const [key, def] of Object.entries(MODIFIERS)) {
      for (const [itemId] of def.cost) {
        assert.ok(itemId in PLAY_ITEMS, `MODIFIERS "${key}" cost item "${itemId}" not in PLAY_ITEMS`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 5. Item set fields reference SET_BONUS
// ---------------------------------------------------------------------------

describe("item set references", () => {
  it("every item with a set field references a key in SET_BONUS", () => {
    for (const [id, def] of Object.entries(PLAY_ITEMS)) {
      if (def.set) {
        assert.ok(def.set in SET_BONUS, `item "${id}" set "${def.set}" not in SET_BONUS`);
      }
    }
  });
});
