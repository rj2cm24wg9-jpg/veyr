import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { BASE_STATIONS, BASE_STATION_REACH } from "../data/base-stations.ts";
import {
  BASE_SOLO_ONLY,
  baseCraftLock,
  baseStationNeed,
  storedCount,
} from "./base-craft.ts";
import type { Homestead } from "./homestead.ts";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Minimal recipe stub that satisfies BaseRecipe for our purposes. */
function fakeRecipe(station: string, stationTier: number, level = 1) {
  return { station, stationTier, level } as any;
}

/** Empty homestead with no pieces and no chests. */
function emptyPlot(): Homestead {
  return { pieces: [], chests: {} } as any;
}

/** Actor positioned in the overworld. */
function actor(level = 99, x = 0, z = 0, zone = "over") {
  return { level, x, z, zone };
}

/* ------------------------------------------------------------------ */
/*  BASE_SOLO_ONLY constant                                            */
/* ------------------------------------------------------------------ */

describe("BASE_SOLO_ONLY", () => {
  it("is a non-empty string", () => {
    assert.equal(typeof BASE_SOLO_ONLY, "string");
    assert.ok(BASE_SOLO_ONLY.length > 0);
  });
});

/* ------------------------------------------------------------------ */
/*  BASE_STATIONS referential integrity                                */
/* ------------------------------------------------------------------ */

describe("BASE_STATIONS integrity", () => {
  const keys = Object.keys(BASE_STATIONS) as (keyof typeof BASE_STATIONS)[];

  it("has at least one station defined", () => {
    assert.ok(keys.length > 0);
  });

  it("every station has a non-empty name", () => {
    for (const key of keys) {
      assert.equal(typeof BASE_STATIONS[key].name, "string");
      assert.ok(BASE_STATIONS[key].name.length > 0, `station "${key}" name is empty`);
    }
  });

  it("every station has a non-empty kind", () => {
    for (const key of keys) {
      assert.equal(typeof BASE_STATIONS[key].kind, "string");
      assert.ok(BASE_STATIONS[key].kind.length > 0, `station "${key}" kind is empty`);
    }
  });

  it("station keys are unique (no duplicates by construction)", () => {
    const set = new Set(keys);
    assert.equal(set.size, keys.length);
  });
});

describe("BASE_STATION_REACH", () => {
  it("is a finite positive number", () => {
    assert.equal(typeof BASE_STATION_REACH, "number");
    assert.ok(Number.isFinite(BASE_STATION_REACH));
    assert.ok(BASE_STATION_REACH > 0);
  });
});

/* ------------------------------------------------------------------ */
/*  baseStationNeed                                                    */
/* ------------------------------------------------------------------ */

describe("baseStationNeed", () => {
  const firstKey = Object.keys(BASE_STATIONS)[0] as keyof typeof BASE_STATIONS;

  it("returns a string containing the station name", () => {
    const recipe = fakeRecipe(firstKey, 1);
    const result = baseStationNeed(recipe);
    assert.ok(result.includes(BASE_STATIONS[firstKey].name));
  });

  it("returns a string containing the required tier", () => {
    const recipe = fakeRecipe(firstKey, 3);
    const result = baseStationNeed(recipe);
    assert.ok(result.includes("3"));
  });

  it("includes 'Tier' label", () => {
    const recipe = fakeRecipe(firstKey, 2);
    assert.ok(baseStationNeed(recipe).includes("Tier"));
  });

  it("varies with stationTier", () => {
    const a = baseStationNeed(fakeRecipe(firstKey, 1));
    const b = baseStationNeed(fakeRecipe(firstKey, 5));
    assert.notEqual(a, b);
  });
});

/* ------------------------------------------------------------------ */
/*  baseCraftLock                                                      */
/* ------------------------------------------------------------------ */

describe("baseCraftLock", () => {
  const firstKey = Object.keys(BASE_STATIONS)[0] as keyof typeof BASE_STATIONS;

  it("returns solo-only message when solo is false", () => {
    const result = baseCraftLock(fakeRecipe(firstKey, 1), emptyPlot(), actor(), false);
    assert.equal(result, BASE_SOLO_ONLY);
  });

  it("returns level lock when actor level is too low", () => {
    // Use a very high-level recipe so the actor (level 1) can't craft it
    const recipe = fakeRecipe(firstKey, 1, 999);
    const result = baseCraftLock(recipe, emptyPlot(), actor(1), true);
    assert.equal(typeof result, "string");
    assert.ok(result!.toLowerCase().includes("level"));
  });

  it("returns station requirement when no matching piece is nearby", () => {
    const recipe = fakeRecipe(firstKey, 1);
    const result = baseCraftLock(recipe, emptyPlot(), actor(99), true);
    assert.equal(typeof result, "string");
    assert.ok(result!.includes(BASE_STATIONS[firstKey].name));
  });

  it("solo check takes priority over level check", () => {
    const recipe = fakeRecipe(firstKey, 1, 999);
    const result = baseCraftLock(recipe, emptyPlot(), actor(1), false);
    assert.equal(result, BASE_SOLO_ONLY);
  });

  it("returns station requirement when actor zone is not 'over'", () => {
    // Even with high level, wrong zone means no pieces found
    const recipe = fakeRecipe(firstKey, 1);
    const result = baseCraftLock(recipe, emptyPlot(), actor(99, 0, 0, "under"), true);
    assert.equal(typeof result, "string");
    assert.ok(result!.includes(BASE_STATIONS[firstKey].name));
  });
});

/* ------------------------------------------------------------------ */
/*  storedCount                                                        */
/* ------------------------------------------------------------------ */

describe("storedCount", () => {
  it("returns 0 for empty chests", () => {
    assert.equal(storedCount(emptyPlot(), "wood"), 0);
  });

  it("returns 0 when item is not present", () => {
    const plot = { chests: { a: [{ id: "stone", n: 5 }] } } as any;
    assert.equal(storedCount(plot, "wood"), 0);
  });

  it("sums a single stack", () => {
    const plot = { chests: { a: [{ id: "wood", n: 10 }] } } as any;
    assert.equal(storedCount(plot, "wood"), 10);
  });

  it("sums multiple stacks in one chest", () => {
    const plot = {
      chests: { a: [{ id: "wood", n: 3 }, { id: "wood", n: 7 }] },
    } as any;
    assert.equal(storedCount(plot, "wood"), 10);
  });

  it("sums stacks across multiple chests", () => {
    const plot = {
      chests: {
        a: [{ id: "wood", n: 4 }],
        b: [{ id: "wood", n: 6 }],
      },
    } as any;
    assert.equal(storedCount(plot, "wood"), 10);
  });

  it("ignores stacks of other items", () => {
    const plot = {
      chests: {
        a: [{ id: "wood", n: 2 }, { id: "stone", n: 50 }],
        b: [{ id: "iron", n: 99 }, { id: "wood", n: 3 }],
      },
    } as any;
    assert.equal(storedCount(plot, "wood"), 5);
  });

  it("returns a non-negative integer", () => {
    const plot = {
      chests: { a: [{ id: "x", n: 1 }] },
    } as any;
    const result = storedCount(plot, "x");
    assert.ok(Number.isInteger(result));
    assert.ok(result >= 0);
  });
});
