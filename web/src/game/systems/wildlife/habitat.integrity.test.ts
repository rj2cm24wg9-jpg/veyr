import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HABITATS,
  SERVER_CLAIM_SECONDS,
  SPECIES,
  WILD_LIMITS,
  isWild,
  type Species,
} from "./species.ts";
import { admit, fits, place, respawnDelay, unseen, type Ground } from "./habitat.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A flat, open outdoor ground at y = 0. */
function flatGround(overrides: Partial<Ground> = {}): Ground {
  return {
    indoor: false,
    groundAt: () => 0,
    blocked: () => false,
    solid: () => false,
    ...overrides,
  };
}

function seededRand(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---------------------------------------------------------------------------
// HABITATS data integrity
// ---------------------------------------------------------------------------

describe("HABITATS data integrity", () => {
  it("every SPECIES entry has a matching HABITATS record", () => {
    for (const sp of SPECIES) {
      assert.ok(HABITATS[sp], `missing habitat for ${sp}`);
    }
  });

  it("HABITATS keys exactly match SPECIES", () => {
    const keys = Object.keys(HABITATS).sort();
    const species = [...SPECIES].sort();
    assert.deepStrictEqual(keys, species);
  });

  for (const sp of SPECIES) {
    it(`${sp}: cap is a positive finite integer`, () => {
      const h = HABITATS[sp];
      assert.ok(Number.isFinite(h.cap) && h.cap > 0 && Number.isInteger(h.cap));
    });

    it(`${sp}: respawn is finite, positive and ≥ SERVER_CLAIM_SECONDS (${SERVER_CLAIM_SECONDS})`, () => {
      const h = HABITATS[sp];
      assert.ok(Number.isFinite(h.respawn) && h.respawn >= SERVER_CLAIM_SECONDS);
    });

    it(`${sp}: unseen distance is finite and positive`, () => {
      const h = HABITATS[sp];
      assert.ok(Number.isFinite(h.unseen) && h.unseen > 0);
    });

    it(`${sp}: scatter is finite and positive`, () => {
      const h = HABITATS[sp];
      assert.ok(Number.isFinite(h.scatter) && h.scatter > 0);
    });

    it(`${sp}: zones is a non-empty array of non-empty strings`, () => {
      const h = HABITATS[sp];
      assert.ok(Array.isArray(h.zones) && h.zones.length > 0);
      for (const z of h.zones) {
        assert.ok(typeof z === "string" && z.length > 0);
      }
    });
  }
});

// ---------------------------------------------------------------------------
// fits()
// ---------------------------------------------------------------------------

describe("fits()", () => {
  it("returns false for indoor ground", () => {
    assert.equal(fits(flatGround({ indoor: true }), 0, 0, 0.4), false);
  });

  it("returns false when groundAt yields non-finite", () => {
    assert.equal(fits(flatGround({ groundAt: () => NaN }), 0, 0, 0.4), false);
    assert.equal(fits(flatGround({ groundAt: () => Infinity }), 0, 0, 0.4), false);
  });

  it("returns false when blocked", () => {
    assert.equal(fits(flatGround({ blocked: () => true }), 0, 0, 0.4), false);
  });

  it("returns false when solid", () => {
    assert.equal(fits(flatGround({ solid: () => true }), 0, 0, 0.4), false);
  });

  it("returns false when sheltered", () => {
    assert.equal(fits(flatGround({ sheltered: () => true }), 0, 0, 0.4), false);
  });

  it("returns false on steep slope", () => {
    // slope of 2.0 over 2 metres → |dx| = 2.0 which is ≥ STEEP (1.6)
    const g = flatGround({ groundAt: (x: number) => x * 1.0 }); // rise 1 per metre → dx over 2m = 2
    assert.equal(fits(g, 0, 0, 0.4), false);
  });

  it("returns true on valid flat open ground", () => {
    assert.equal(fits(flatGround(), 5, 5, 0.4), true);
  });
});

// ---------------------------------------------------------------------------
// place()
// ---------------------------------------------------------------------------

describe("place()", () => {
  it("returns null for indoor ground", () => {
    const g = flatGround({ indoor: true });
    assert.equal(place("deer", 0, 0, g, 0.5, seededRand()), null);
  });

  it("returns the origin when it fits and first=true (default)", () => {
    const g = flatGround();
    const p = place("deer", 3, 7, g, 0.5, seededRand());
    assert.deepStrictEqual(p, { x: 3, z: 7 });
  });

  it("returns a point within scatter distance when origin is blocked", () => {
    let calls = 0;
    const g = flatGround({
      blocked: (x: number, z: number) => {
        // block only the exact origin
        return x === 5 && z === 5;
      },
    });
    const p = place("deer", 5, 5, g, 0.5, seededRand());
    assert.ok(p !== null);
    const dist = Math.hypot(p!.x - 5, p!.z - 5);
    // scatter * (1 + i/tries) is the max; generous upper bound
    assert.ok(dist <= HABITATS.deer.scatter * 2 + 1);
  });

  it("returns null when nothing fits within tries", () => {
    const g = flatGround({ blocked: () => true });
    assert.equal(place("rabbit", 0, 0, g, 0.3, seededRand(), false), null);
  });
});

// ---------------------------------------------------------------------------
// admit()
// ---------------------------------------------------------------------------

describe("admit()", () => {
  it("admits non-wild spawns unconditionally", () => {
    const spawns = [["k1", "goblin", 0, 0, "over"]] as const;
    const set = admit(spawns);
    assert.ok(set.has("k1"));
  });

  it("admits wild spawns whose zone matches their habitat", () => {
    const spawns = [["k1", "deer", 0, 0, "over"]] as const;
    const set = admit(spawns);
    assert.ok(set.has("k1"));
  });

  it("rejects wild spawns whose zone is not in their habitat", () => {
    const spawns = [["k1", "wolf", 0, 0, "kingdom"]] as const;
    // wolf zones are ["over"] only
    const set = admit(spawns);
    assert.ok(!set.has("k1"));
  });

  it("enforces per-zone cap", () => {
    const cap = HABITATS.rabbit.cap; // 8
    const spawns = Array.from({ length: cap + 3 }, (_, i) => [
      `r${i}`, "rabbit", 0, 0, "over",
    ] as const);
    const set = admit(spawns);
    const admitted = spawns.filter(([k]) => set.has(k));
    assert.equal(admitted.length, cap);
  });

  it("respects population scaling in WildLimits", () => {
    const cap = HABITATS.deer.cap; // 6
    const spawns = Array.from({ length: cap }, (_, i) => [
      `d${i}`, "deer", 0, 0, "hunt",
    ] as const);
    const half = admit(spawns, { ...WILD_LIMITS, population: 0.5 });
    const admitted = spawns.filter(([k]) => half.has(k));
    // floor(6 * 0.5) = 3, but at least 1
    assert.equal(admitted.length, Math.max(1, Math.floor(cap * 0.5)));
  });
});

// ---------------------------------------------------------------------------
// respawnDelay()
// ---------------------------------------------------------------------------

describe("respawnDelay()", () => {
  for (const sp of SPECIES) {
    it(`${sp}: delay ≥ SERVER_CLAIM_SECONDS (${SERVER_CLAIM_SECONDS})`, () => {
      assert.ok(respawnDelay(sp) >= SERVER_CLAIM_SECONDS);
    });
  }

  it("returns the habitat respawn value when it exceeds SERVER_CLAIM_SECONDS", () => {
    // wolf respawn is 210 which is > 150
    assert.equal(respawnDelay("wolf"), HABITATS.wolf.respawn);
  });
});

// ---------------------------------------------------------------------------
// unseen()
// ---------------------------------------------------------------------------

describe("unseen()", () => {
  it("returns true when no player is in the same zone", () => {
    const at = { x: 0, z: 0, zone: "over" };
    const players = [{ x: 0, z: 0, zone: "kingdom" }];
    assert.equal(unseen("deer", at, players), true);
  });

  it("returns true when same-zone player is beyond unseen range", () => {
    const r = HABITATS.deer.unseen;
    const at = { x: 0, z: 0, zone: "over" };
    const players = [{ x: r + 1, z: 0, zone: "over" }];
    assert.equal(unseen("deer", at, players), true);
  });

  it("returns false when same-zone player is within unseen range", () => {
    const at = { x: 0, z: 0, zone: "over" };
    const players = [{ x: 1, z: 1, zone: "over" }];
    assert.equal(unseen("deer", at, players), false);
  });

  it("returns true with an empty player list", () => {
    assert.equal(unseen("wolf", { x: 5, z: 5, zone: "over" }, []), true);
  });
});
