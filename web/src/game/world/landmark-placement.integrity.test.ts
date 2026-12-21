import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LANDMARK_PLACEMENTS,
  LANDMARK_SKIP,
  INTERIOR_PLACEMENTS,
  wiredLandmarkPlacements,
  type LandmarkPlacement,
} from "./landmark-placement.ts";

/* ------------------------------------------------------------------ */
/*  Allowed value sets (mirrors the union types in the source)        */
/* ------------------------------------------------------------------ */

const VALID_REGIONS = new Set(["hearthfen", "citadel", "hunt", "keep", "waste", "mire"]);
const VALID_KINDS = new Set([
  "standing-stones",
  "ruined-tower",
  "roadside-shrine",
  "bell-posts",
  "waystones",
  "grave-king-arena",
]);

/* ================================================================== */
/*  LANDMARK_PLACEMENTS basic structure                               */
/* ================================================================== */

describe("LANDMARK_PLACEMENTS — basic structure", () => {
  it("is a non-empty array (readonly is type-level only)", () => {
    assert.ok(Array.isArray(LANDMARK_PLACEMENTS));
    assert.ok(LANDMARK_PLACEMENTS.length > 0);
    assert.equal(Object.isFrozen(LANDMARK_PLACEMENTS), false);
  });

  it("every entry has all required keys", () => {
    const requiredKeys: (keyof LandmarkPlacement)[] = [
      "region",
      "kind",
      "seed",
      "x",
      "z",
      "rot",
      "scale",
    ];
    for (const p of LANDMARK_PLACEMENTS) {
      for (const k of requiredKeys) {
        assert.ok(k in p, `missing key "${k}" in seed ${p.seed}`);
      }
    }
  });

  it("every entry has no extra keys", () => {
    const allowedKeys = new Set(["region", "kind", "seed", "x", "z", "rot", "scale"]);
    for (const p of LANDMARK_PLACEMENTS) {
      for (const k of Object.keys(p)) {
        assert.ok(allowedKeys.has(k), `unexpected key "${k}" in seed ${p.seed}`);
      }
    }
  });
});

/* ================================================================== */
/*  Field value validity                                              */
/* ================================================================== */

describe("LANDMARK_PLACEMENTS — field values", () => {
  it("every region is one of the valid regions", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(VALID_REGIONS.has(p.region), `invalid region "${p.region}" at seed ${p.seed}`);
    }
  });

  it("every kind is one of the valid kinds", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(VALID_KINDS.has(p.kind), `invalid kind "${p.kind}" at seed ${p.seed}`);
    }
  });

  it("seed is a positive integer for every entry", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.equal(typeof p.seed, "number");
      assert.ok(Number.isInteger(p.seed), `seed ${p.seed} is not an integer`);
      assert.ok(p.seed > 0, `seed ${p.seed} is not positive`);
    }
  });

  it("x is a finite number for every entry", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.equal(typeof p.x, "number");
      assert.ok(Number.isFinite(p.x), `x is not finite at seed ${p.seed}`);
    }
  });

  it("z is a finite number for every entry", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.equal(typeof p.z, "number");
      assert.ok(Number.isFinite(p.z), `z is not finite at seed ${p.seed}`);
    }
  });

  it("rot is a finite number for every entry", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.equal(typeof p.rot, "number");
      assert.ok(Number.isFinite(p.rot), `rot is not finite at seed ${p.seed}`);
    }
  });

  it("scale is a positive finite number for every entry", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.equal(typeof p.scale, "number");
      assert.ok(Number.isFinite(p.scale), `scale is not finite at seed ${p.seed}`);
      assert.ok(p.scale > 0, `scale ${p.scale} is not positive at seed ${p.seed}`);
    }
  });
});

/* ================================================================== */
/*  Uniqueness constraints                                            */
/* ================================================================== */

describe("LANDMARK_PLACEMENTS — uniqueness", () => {
  it("all seeds are unique", () => {
    const seeds = LANDMARK_PLACEMENTS.map((p) => p.seed);
    assert.equal(new Set(seeds).size, seeds.length, "duplicate seeds found");
  });

  it("all (x, z) positions are unique", () => {
    const positions = LANDMARK_PLACEMENTS.map((p) => `${p.x},${p.z}`);
    assert.equal(new Set(positions).size, positions.length, "duplicate positions found");
  });

  it("seeds are in ascending order", () => {
    for (let i = 1; i < LANDMARK_PLACEMENTS.length; i++) {
      assert.ok(
        LANDMARK_PLACEMENTS[i].seed > LANDMARK_PLACEMENTS[i - 1].seed,
        `seed order violated at index ${i}: ${LANDMARK_PLACEMENTS[i - 1].seed} >= ${LANDMARK_PLACEMENTS[i].seed}`,
      );
    }
  });
});

/* ================================================================== */
/*  LANDMARK_SKIP                                                     */
/* ================================================================== */

describe("LANDMARK_SKIP", () => {
  it("is a plain object", () => {
    assert.equal(typeof LANDMARK_SKIP, "object");
    assert.ok(LANDMARK_SKIP !== null);
  });

  it("has at least one entry", () => {
    assert.ok(Object.keys(LANDMARK_SKIP).length > 0);
  });

  it("every key is a numeric string that parses to a positive integer", () => {
    for (const key of Object.keys(LANDMARK_SKIP)) {
      const n = Number(key);
      assert.ok(Number.isInteger(n) && n > 0, `skip key "${key}" is not a positive integer`);
    }
  });

  it("every skip seed exists in LANDMARK_PLACEMENTS", () => {
    const allSeeds = new Set(LANDMARK_PLACEMENTS.map((p) => p.seed));
    for (const key of Object.keys(LANDMARK_SKIP)) {
      assert.ok(allSeeds.has(Number(key)), `skip seed ${key} not found in LANDMARK_PLACEMENTS`);
    }
  });

  it("every value is a non-empty string (reason)", () => {
    for (const [key, reason] of Object.entries(LANDMARK_SKIP)) {
      assert.equal(typeof reason, "string", `reason for seed ${key} is not a string`);
      assert.ok(reason.length > 0, `reason for seed ${key} is empty`);
    }
  });

  it("skip reasons are unique", () => {
    const reasons = Object.values(LANDMARK_SKIP);
    assert.equal(new Set(reasons).size, reasons.length, "duplicate skip reasons found");
  });

  it("contains seed 703 (ruined-tower in citadel)", () => {
    assert.ok(703 in LANDMARK_SKIP);
  });

  it("contains seed 706 (standing-stones in keep)", () => {
    assert.ok(706 in LANDMARK_SKIP);
  });

  it("contains seed 707 (roadside-shrine in waste)", () => {
    assert.ok(707 in LANDMARK_SKIP);
  });

  it("contains seed 709 (grave-king-arena)", () => {
    assert.ok(709 in LANDMARK_SKIP);
  });
});

/* ================================================================== */
/*  wiredLandmarkPlacements()                                         */
/* ================================================================== */

describe("wiredLandmarkPlacements()", () => {
  const wired = wiredLandmarkPlacements();

  it("returns an array", () => {
    assert.ok(Array.isArray(wired));
  });

  it("returns a new array each call (no shared reference)", () => {
    const a = wiredLandmarkPlacements();
    const b = wiredLandmarkPlacements();
    assert.notEqual(a, b);
  });

  it("returns fewer entries than LANDMARK_PLACEMENTS", () => {
    assert.ok(wired.length < LANDMARK_PLACEMENTS.length);
  });

  it("returns at least one entry", () => {
    assert.ok(wired.length > 0);
  });

  it("never includes grave-king-arena entries", () => {
    for (const p of wired) {
      assert.notEqual(p.kind, "grave-king-arena", `grave-king-arena found in wired (seed ${p.seed})`);
    }
  });

  it("never includes any seed listed in LANDMARK_SKIP", () => {
    const skipSeeds = new Set(Object.keys(LANDMARK_SKIP).map(Number));
    for (const p of wired) {
      assert.ok(!skipSeeds.has(p.seed), `skipped seed ${p.seed} found in wired placements`);
    }
  });

  it("includes every placement that is neither grave-king-arena nor skipped", () => {
    const skipSeeds = new Set(Object.keys(LANDMARK_SKIP).map(Number));
    const expected = LANDMARK_PLACEMENTS.filter(
      (p) => p.kind !== "grave-king-arena" && !skipSeeds.has(p.seed),
    );
    assert.equal(wired.length, expected.length);
    for (const e of expected) {
      assert.ok(
        wired.some((w) => w.seed === e.seed),
        `expected seed ${e.seed} missing from wired`,
      );
    }
  });

  it("preserves original ordering from LANDMARK_PLACEMENTS", () => {
    for (let i = 1; i < wired.length; i++) {
      assert.ok(
        wired[i].seed > wired[i - 1].seed,
        `wired ordering broken at index ${i}: ${wired[i - 1].seed} >= ${wired[i].seed}`,
      );
    }
  });

  it("each wired entry is reference-identical to its LANDMARK_PLACEMENTS counterpart", () => {
    const byIndex = new Map(LANDMARK_PLACEMENTS.map((p) => [p.seed, p]));
    for (const w of wired) {
      assert.equal(w, byIndex.get(w.seed), `wired seed ${w.seed} is not the same object`);
    }
  });

  it("wired count equals total minus skipped minus grave-king-arena-only", () => {
    const skipSeeds = new Set(Object.keys(LANDMARK_SKIP).map(Number));
    // grave-king-arena entries that are NOT already in skip still get excluded
    const graveNotSkipped = LANDMARK_PLACEMENTS.filter(
      (p) => p.kind === "grave-king-arena" && !skipSeeds.has(p.seed),
    ).length;
    const expectedCount = LANDMARK_PLACEMENTS.length - skipSeeds.size - graveNotSkipped;
    assert.equal(wired.length, expectedCount);
  });
});

/* ================================================================== */
/*  grave-king-arena specific invariants                              */
/* ================================================================== */

describe("grave-king-arena entries", () => {
  const arenas = LANDMARK_PLACEMENTS.filter((p) => p.kind === "grave-king-arena");

  it("at least one grave-king-arena entry exists", () => {
    assert.ok(arenas.length > 0);
  });

  it("every grave-king-arena entry is in LANDMARK_SKIP", () => {
    for (const a of arenas) {
      assert.ok(a.seed in LANDMARK_SKIP, `grave-king-arena seed ${a.seed} not in LANDMARK_SKIP`);
    }
  });

  it("grave-king-arena at seed 709 is in the citadel region", () => {
    const entry = arenas.find((a) => a.seed === 709);
    assert.ok(entry);
    assert.equal(entry.region, "citadel");
  });

  it("grave-king-arena at seed 709 has neutral transform (rot 0, scale 1)", () => {
    const entry = arenas.find((a) => a.seed === 709)!;
    assert.equal(entry.rot, 0);
    assert.equal(entry.scale, 1);
  });
});

/* ================================================================== */
/*  INTERIOR_PLACEMENTS                                               */
/* ================================================================== */

describe("INTERIOR_PLACEMENTS", () => {
  it("is a non-empty array (readonly is type-level only)", () => {
    assert.ok(Array.isArray(INTERIOR_PLACEMENTS));
    assert.ok(INTERIOR_PLACEMENTS.length > 0);
    assert.equal(Object.isFrozen(INTERIOR_PLACEMENTS), false);
  });

  it("every entry has region, kind, seed, x, z, rot", () => {
    for (const p of INTERIOR_PLACEMENTS) {
      assert.equal(typeof p.region, "string");
      assert.equal(typeof p.kind, "string");
      assert.equal(typeof p.seed, "number");
      assert.equal(typeof p.x, "number");
      assert.equal(typeof p.z, "number");
      assert.equal(typeof p.rot, "number");
    }
  });

  it("all interior seeds are unique", () => {
    const seeds = INTERIOR_PLACEMENTS.map((p) => p.seed);
    assert.equal(new Set(seeds).size, seeds.length);
  });

  it("interior seeds do not collide with LANDMARK_PLACEMENTS seeds", () => {
    const landmarkSeeds = new Set(LANDMARK_PLACEMENTS.map((p) => p.seed));
    for (const p of INTERIOR_PLACEMENTS) {
      assert.ok(!landmarkSeeds.has(p.seed), `interior seed ${p.seed} collides with landmark seed`);
    }
  });

  it("interior kinds are distinct from landmark kinds", () => {
    for (const p of INTERIOR_PLACEMENTS) {
      assert.ok(!VALID_KINDS.has(p.kind), `interior kind "${p.kind}" overlaps with landmark kinds`);
    }
  });

  it("contains a castle-interior in citadel", () => {
    const found = INTERIOR_PLACEMENTS.find(
      (p) => p.kind === "castle-interior" && p.region === "citadel",
    );
    assert.ok(found);
  });

  it("contains a dungeon-interior in keep", () => {
    const found = INTERIOR_PLACEMENTS.find(
      (p) => p.kind === "dungeon-interior" && p.region === "keep",
    );
    assert.ok(found);
  });
});

/* ================================================================== */
/*  Cross-cutting edge cases                                          */
/* ================================================================== */

describe("cross-cutting invariants", () => {
  it("no placement has NaN in any numeric field", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(!Number.isNaN(p.seed));
      assert.ok(!Number.isNaN(p.x));
      assert.ok(!Number.isNaN(p.z));
      assert.ok(!Number.isNaN(p.rot));
      assert.ok(!Number.isNaN(p.scale));
    }
  });

  it("every region that appears in placements has at least one wired entry or a documented skip", () => {
    const skipSeeds = new Set(Object.keys(LANDMARK_SKIP).map(Number));
    const wired = wiredLandmarkPlacements();
    const wiredRegions = new Set(wired.map((p) => p.region));
    const skippedRegions = new Set(
      LANDMARK_PLACEMENTS.filter((p) => skipSeeds.has(p.seed) || p.kind === "grave-king-arena").map(
        (p) => p.region,
      ),
    );
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(
        wiredRegions.has(p.region) || skippedRegions.has(p.region),
        `region "${p.region}" has neither wired entries nor documented skips`,
      );
    }
  });

  it("scale values are within a reasonable range (0.5 – 2.0)", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(p.scale >= 0.5 && p.scale <= 2.0, `scale ${p.scale} out of range at seed ${p.seed}`);
    }
  });

  it("rot values are within a full-circle range (-π … π)", () => {
    for (const p of LANDMARK_PLACEMENTS) {
      assert.ok(
        p.rot >= -Math.PI && p.rot <= Math.PI,
        `rot ${p.rot} out of [-π, π] at seed ${p.seed}`,
      );
    }
  });
});
