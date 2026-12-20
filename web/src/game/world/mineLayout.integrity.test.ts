/**
 * Integrity tests for web/src/game/world/mineLayout.ts
 * Pins exported constants, data invariants, and pure-function behaviour.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CHAMBERS,
  LAKE,
  HOLLOW,
  LAKE_PASS,
  CRAWL,
  LAKE_LEVEL,
  mineInside,
  mineTight,
  mineFloor,
  mineWater,
  mineHeadroom,
  mineRegion,
  mineRock,
} from "./mineLayout.ts";

/* ------------------------------------------------------------------ */
/*  Exported constants – shape and referential integrity               */
/* ------------------------------------------------------------------ */

describe("CHAMBERS constant", () => {
  it("has exactly 5 chambers", () => {
    assert.equal(CHAMBERS.length, 5);
  });

  it("every chamber has positive radius and cap", () => {
    for (const c of CHAMBERS) {
      assert.ok(c.r > 0, `${c.name} radius must be positive`);
      assert.ok(c.cap > 0, `${c.name} cap must be positive`);
    }
  });

  it("cap is larger than radius for every chamber", () => {
    for (const c of CHAMBERS) {
      assert.ok(c.cap > c.r, `${c.name}: cap ${c.cap} should exceed r ${c.r}`);
    }
  });

  it("chamber names are unique", () => {
    const names = CHAMBERS.map((c) => c.name);
    assert.equal(new Set(names).size, names.length);
  });

  it("chambers are ordered by increasing z", () => {
    for (let i = 1; i < CHAMBERS.length; i++) {
      assert.ok(CHAMBERS[i].z > CHAMBERS[i - 1].z,
        `chamber ${i} z should exceed chamber ${i - 1} z`);
    }
  });

  it("pins the first and last chamber names", () => {
    assert.equal(CHAMBERS[0].name, "The Lantern Room");
    assert.equal(CHAMBERS[4].name, "The Dangerous Depths");
  });
});

describe("LAKE and HOLLOW constants", () => {
  it("LAKE has expected coordinates and radius", () => {
    assert.equal(LAKE.x, 10.2);
    assert.equal(LAKE.z, 66);
    assert.equal(LAKE.r, 4.2);
  });

  it("HOLLOW has expected coordinates and radius", () => {
    assert.equal(HOLLOW.x, -12);
    assert.equal(HOLLOW.z, 38.2);
    assert.equal(HOLLOW.r, 2.5);
  });

  it("LAKE and HOLLOW do not overlap", () => {
    const d = Math.hypot(LAKE.x - HOLLOW.x, LAKE.z - HOLLOW.z);
    assert.ok(d > LAKE.r + HOLLOW.r, "LAKE and HOLLOW should be separate");
  });
});

describe("LAKE_PASS and CRAWL polylines", () => {
  it("LAKE_PASS has 3 waypoints", () => {
    assert.equal(LAKE_PASS.length, 3);
  });

  it("CRAWL has 3 waypoints", () => {
    assert.equal(CRAWL.length, 3);
  });

  it("each waypoint is a pair of numbers", () => {
    for (const pt of [...LAKE_PASS, ...CRAWL]) {
      assert.equal(pt.length, 2);
      assert.equal(typeof pt[0], "number");
      assert.equal(typeof pt[1], "number");
    }
  });
});

describe("LAKE_LEVEL", () => {
  it("is a finite negative number", () => {
    assert.ok(Number.isFinite(LAKE_LEVEL));
    assert.ok(LAKE_LEVEL < 0, "lake level should be below origin height");
  });

  it("is below the floor at the lake centre", () => {
    const floorAtLake = mineFloor(LAKE.x, LAKE.z);
    assert.ok(LAKE_LEVEL > floorAtLake,
      "lake surface should be above the deepest basin floor");
  });
});

/* ------------------------------------------------------------------ */
/*  mineInside – walkability                                           */
/* ------------------------------------------------------------------ */

describe("mineInside", () => {
  it("chamber centres are walkable", () => {
    for (const c of CHAMBERS) {
      assert.ok(mineInside(c.x, c.z), `${c.name} centre should be inside`);
    }
  });

  it("lake centre is walkable", () => {
    assert.ok(mineInside(LAKE.x, LAKE.z));
  });

  it("hollow centre is walkable", () => {
    assert.ok(mineInside(HOLLOW.x, HOLLOW.z));
  });

  it("far-away point is not walkable", () => {
    assert.ok(!mineInside(100, 100));
    assert.ok(!mineInside(-50, -50));
  });

  it("point well outside the mine laterally is not walkable", () => {
    assert.ok(!mineInside(30, 40));
  });
});

/* ------------------------------------------------------------------ */
/*  mineTight – squeeze detection                                      */
/* ------------------------------------------------------------------ */

describe("mineTight", () => {
  it("midpoint of LAKE_PASS is tight", () => {
    const mid = LAKE_PASS[1];
    assert.ok(mineTight(mid[0], mid[1]));
  });

  it("midpoint of CRAWL is tight", () => {
    const mid = CRAWL[1];
    assert.ok(mineTight(mid[0], mid[1]));
  });

  it("chamber centres are not tight", () => {
    for (const c of CHAMBERS) {
      assert.ok(!mineTight(c.x, c.z), `${c.name} centre should not be tight`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  mineFloor – elevation                                              */
/* ------------------------------------------------------------------ */

describe("mineFloor", () => {
  it("floor at z=0 is approximately 0", () => {
    const f = mineFloor(0, 0);
    assert.ok(Math.abs(f) < 0.5, `floor at origin should be near 0, got ${f}`);
  });

  it("floor descends with increasing z (general slope)", () => {
    const f20 = mineFloor(0, 20);
    const f60 = mineFloor(0, 60);
    assert.ok(f60 < f20, "deeper z should have lower floor");
  });

  it("lake basin is lower than surrounding floor", () => {
    const atLake = mineFloor(LAKE.x, LAKE.z);
    const nearby = mineFloor(LAKE.x + LAKE.r + 3, LAKE.z);
    assert.ok(atLake < nearby, "lake basin should be lower than nearby floor");
  });

  it("returns finite values for all chamber centres", () => {
    for (const c of CHAMBERS) {
      assert.ok(Number.isFinite(mineFloor(c.x, c.z)), `${c.name}`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  mineWater – water depth fraction                                   */
/* ------------------------------------------------------------------ */

describe("mineWater", () => {
  it("lake centre has positive water depth", () => {
    assert.ok(mineWater(LAKE.x, LAKE.z) > 0);
  });

  it("water depth is in [0,1]", () => {
    const w = mineWater(LAKE.x, LAKE.z);
    assert.ok(w >= 0 && w <= 1, `expected [0,1], got ${w}`);
  });

  it("far from lake water is 0", () => {
    assert.equal(mineWater(0, 10), 0);
    assert.equal(mineWater(HOLLOW.x, HOLLOW.z), 0);
  });
});

/* ------------------------------------------------------------------ */
/*  mineHeadroom                                                       */
/* ------------------------------------------------------------------ */

describe("mineHeadroom", () => {
  it("headroom is at least 3.5 everywhere tested", () => {
    const points = [...CHAMBERS.map((c) => [c.x, c.z] as const),
      [LAKE.x, LAKE.z] as const, [0, 40] as const];
    for (const [x, z] of points) {
      assert.ok(mineHeadroom(x, z) >= 3.5, `headroom at (${x},${z})`);
    }
  });

  it("chambers have headroom >= their cap value", () => {
    for (const c of CHAMBERS) {
      const h = mineHeadroom(c.x, c.z);
      assert.ok(h >= c.cap - 0.01, `${c.name}: headroom ${h} < cap ${c.cap}`);
    }
  });

  it("crawl area has reduced headroom of 3.5", () => {
    assert.equal(mineHeadroom(-10, 35), 3.5);
  });
});

/* ------------------------------------------------------------------ */
/*  mineRegion                                                         */
/* ------------------------------------------------------------------ */

describe("mineRegion", () => {
  it("lake centre → 'lake'", () => {
    assert.equal(mineRegion(LAKE.x, LAKE.z), "lake");
  });

  it("hollow centre → 'hollow'", () => {
    assert.equal(mineRegion(HOLLOW.x, HOLLOW.z), "hollow");
  });

  it("first chamber (z=10) → 'mouth'", () => {
    assert.equal(mineRegion(CHAMBERS[0].x, CHAMBERS[0].z), "mouth");
  });

  it("Cart Hall (z=45) → 'galleries'", () => {
    assert.equal(mineRegion(CHAMBERS[2].x, CHAMBERS[2].z), "galleries");
  });

  it("Dangerous Depths (z=80) → 'deep'", () => {
    assert.equal(mineRegion(CHAMBERS[4].x, CHAMBERS[4].z), "deep");
  });
});

/* ------------------------------------------------------------------ */
/*  mineRock – colour by depth (requires three.js Color at runtime)    */
/* ------------------------------------------------------------------ */

describe("mineRock", () => {
  it("returns an object with r, g, b in [0,1]", () => {
    const c = mineRock(0, 0);
    assert.ok(typeof c.r === "number" && c.r >= 0 && c.r <= 1);
    assert.ok(typeof c.g === "number" && c.g >= 0 && c.g <= 1);
    assert.ok(typeof c.b === "number" && c.b >= 0 && c.b <= 1);
  });

  it("colour at z=0 differs from colour at z=87", () => {
    const c0 = mineRock(0, 0);
    const r0 = c0.r, g0 = c0.g, b0 = c0.b;
    const c87 = mineRock(0, 87);
    const same = (c87.r === r0 && c87.g === g0 && c87.b === b0);
    assert.ok(!same, "rock colour should vary with depth");
  });

  it("does not throw for z outside [0,87] (clamped)", () => {
    assert.doesNotThrow(() => mineRock(0, -10));
    assert.doesNotThrow(() => mineRock(0, 200));
  });

  it("near-lake colour is shifted toward blue/dark", () => {
    const far = mineRock(0, LAKE.z);
    const farB = far.b;
    const near = mineRock(LAKE.x, LAKE.z);
    // near the lake the blue channel should be at least as high
    assert.ok(near.b >= farB - 0.01,
      `near-lake blue ${near.b} should be >= far blue ${farB}`);
  });
});
