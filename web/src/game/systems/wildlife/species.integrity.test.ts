import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SPECIES,
  isWild,
  PROFILES,
  HARVEST,
  HABITATS,
  SERVER_CLAIM_SECONDS,
  WILD_LIMITS,
  cadence,
  type Species,
  type Profile,
} from "./species.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Every numeric own-property value of an object (shallow). */
function nums(obj: Record<string, unknown>): [string, number][] {
  return Object.entries(obj).filter((e): e is [string, number] => typeof e[1] === "number");
}

/** Assert a two-element tuple is [finite low, finite high] with low <= high and both > 0. */
function assertRange(pair: [number, number], label: string) {
  assert.ok(Number.isFinite(pair[0]) && pair[0] > 0, `${label}[0] must be finite & positive`);
  assert.ok(Number.isFinite(pair[1]) && pair[1] > 0, `${label}[1] must be finite & positive`);
  assert.ok(pair[0] <= pair[1], `${label} min (${pair[0]}) must be <= max (${pair[1]})`);
}

// ---------------------------------------------------------------------------
// SPECIES list
// ---------------------------------------------------------------------------

describe("SPECIES list", () => {
  it("is non-empty", () => {
    assert.ok(SPECIES.length > 0);
  });

  it("contains only unique entries", () => {
    assert.equal(new Set(SPECIES).size, SPECIES.length);
  });
});

// ---------------------------------------------------------------------------
// isWild()
// ---------------------------------------------------------------------------

describe("isWild()", () => {
  it("returns true for every listed species", () => {
    for (const s of SPECIES) assert.ok(isWild(s));
  });

  it("returns false for arbitrary strings", () => {
    for (const s of ["goblin", "", "Deer", "WOLF", "player"]) {
      assert.equal(isWild(s), false);
    }
  });
});

// ---------------------------------------------------------------------------
// PROFILES
// ---------------------------------------------------------------------------

describe("PROFILES", () => {
  it("has an entry for every species and no extras", () => {
    const keys = Object.keys(PROFILES).sort();
    assert.deepEqual(keys, [...SPECIES].sort());
  });

  it("all scalar numeric fields are finite and positive", () => {
    const scalars: (keyof Profile)[] = ["sight", "wary", "panic", "flee", "safe", "roam", "kin", "walk"];
    for (const s of SPECIES) {
      const p = PROFILES[s];
      for (const k of scalars) {
        const v = p[k] as number;
        // panic and flee may be 0 for predators
        if (k === "panic" || k === "flee") {
          assert.ok(Number.isFinite(v) && v >= 0, `${s}.${k} must be finite & >= 0 (got ${v})`);
        } else {
          assert.ok(Number.isFinite(v) && v > 0, `${s}.${k} must be finite & positive (got ${v})`);
        }
      }
    }
  });

  it("range tuples are ordered [min, max] with positive values", () => {
    const rangeTuples: (keyof Profile)[] = ["graze", "wander", "idle", "rest", "alert", "run"];
    for (const s of SPECIES) {
      const p = PROFILES[s];
      for (const k of rangeTuples) {
        assertRange(p[k] as [number, number], `${s}.${k}`);
      }
      if (p.bursts) { assert.ok(p.bursts[0] > 0 && p.bursts[1] > 0, `${s}.bursts [burst, pause] must both be positive`); }
      if (p.hunger) assertRange(p.hunger, `${s}.hunger`);
      if (p.feed) assertRange(p.feed, `${s}.feed`);
    }
  });

  it("flee <= safe for prey species (animal can actually escape)", () => {
    for (const s of SPECIES) {
      const p = PROFILES[s];
      if (p.flee > 0) {
        assert.ok(p.flee <= p.safe, `${s}: flee (${p.flee}) must be <= safe (${p.safe})`);
      }
    }
  });

  it("panic <= flee <= sight for prey species", () => {
    for (const s of SPECIES) {
      const p = PROFILES[s];
      if (p.flee > 0) {
        assert.ok(p.panic <= p.flee, `${s}: panic (${p.panic}) must be <= flee (${p.flee})`);
        assert.ok(p.flee <= p.sight, `${s}: flee (${p.flee}) must be <= sight (${p.sight})`);
      }
    }
  });

  it("walk speed is in (0, 1] (share of foe walk speed)", () => {
    for (const s of SPECIES) {
      const w = PROFILES[s].walk;
      assert.ok(w > 0 && w <= 1, `${s}.walk must be in (0,1] (got ${w})`);
    }
  });

  it("predator-only fields present only on predators", () => {
    for (const s of SPECIES) {
      const p = PROFILES[s];
      const isPredator = p.territory !== undefined;
      if (isPredator) {
        assert.ok(p.shadow !== undefined, `${s}: predator should have shadow`);
        assert.ok(p.hunger !== undefined, `${s}: predator should have hunger`);
        assert.ok(p.feed !== undefined, `${s}: predator should have feed`);
        assert.ok(p.territory! > 0, `${s}: territory must be positive`);
        assert.ok(p.shadow! > 0, `${s}: shadow must be positive`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// HARVEST
// ---------------------------------------------------------------------------

describe("HARVEST", () => {
  it("has an entry for every species and no extras", () => {
    const keys = Object.keys(HARVEST).sort();
    assert.deepEqual(keys, [...SPECIES].sort());
  });

  it("keeps is finite and positive for every species", () => {
    for (const s of SPECIES) {
      const h = HARVEST[s];
      assert.ok(Number.isFinite(h.keeps) && h.keeps > 0, `${s}.keeps`);
    }
  });

  it("verb is a non-empty string", () => {
    for (const s of SPECIES) {
      assert.ok(typeof HARVEST[s].verb === "string" && HARVEST[s].verb.length > 0);
    }
  });
});

// ---------------------------------------------------------------------------
// HABITATS
// ---------------------------------------------------------------------------

describe("HABITATS", () => {
  it("has an entry for every species and no extras", () => {
    const keys = Object.keys(HABITATS).sort();
    assert.deepEqual(keys, [...SPECIES].sort());
  });

  it("cap, unseen, scatter are finite and positive", () => {
    for (const s of SPECIES) {
      const h = HABITATS[s];
      for (const k of ["cap", "unseen", "scatter"] as const) {
        assert.ok(Number.isFinite(h[k]) && h[k] > 0, `${s}.${k}`);
      }
    }
  });

  it("cap is an integer", () => {
    for (const s of SPECIES) {
      assert.ok(Number.isInteger(HABITATS[s].cap), `${s}.cap must be integer`);
    }
  });

  it("zones is a non-empty array of non-empty strings", () => {
    for (const s of SPECIES) {
      const z = HABITATS[s].zones;
      assert.ok(Array.isArray(z) && z.length > 0, `${s}.zones must be non-empty`);
      for (const zone of z) {
        assert.ok(typeof zone === "string" && zone.length > 0);
      }
    }
  });

  it("respawn is never below SERVER_CLAIM_SECONDS", () => {
    for (const s of SPECIES) {
      assert.ok(
        HABITATS[s].respawn >= SERVER_CLAIM_SECONDS,
        `${s}.respawn (${HABITATS[s].respawn}) must be >= SERVER_CLAIM_SECONDS (${SERVER_CLAIM_SECONDS})`,
      );
    }
  });

  it("unseen > scatter (animal must not pop in on top of a player)", () => {
    for (const s of SPECIES) {
      const h = HABITATS[s];
      assert.ok(h.unseen > h.scatter, `${s}: unseen (${h.unseen}) must be > scatter (${h.scatter})`);
    }
  });
});

// ---------------------------------------------------------------------------
// WILD_LIMITS
// ---------------------------------------------------------------------------

describe("WILD_LIMITS", () => {
  it("all fields are finite and positive", () => {
    for (const [k, v] of nums(WILD_LIMITS as unknown as Record<string, unknown>)) {
      assert.ok(Number.isFinite(v) && v > 0, `WILD_LIMITS.${k} must be finite & positive`);
    }
  });

  it("near < far", () => {
    assert.ok(WILD_LIMITS.near < WILD_LIMITS.far);
  });

  it("mid < distant", () => {
    assert.ok(WILD_LIMITS.mid < WILD_LIMITS.distant);
  });

  it("population is in (0, 1]", () => {
    assert.ok(WILD_LIMITS.population > 0 && WILD_LIMITS.population <= 1);
  });
});

// ---------------------------------------------------------------------------
// cadence()
// ---------------------------------------------------------------------------

describe("cadence()", () => {
  it("returns 0 for any non-calm animal regardless of distance", () => {
    assert.equal(cadence(0, false), 0);
    assert.equal(cadence(999, false), 0);
  });

  it("returns 0 for a calm animal inside the near range", () => {
    assert.equal(cadence(0, true), 0);
    assert.equal(cadence(WILD_LIMITS.near, true), 0);
  });

  it("returns mid rate between near and far", () => {
    const d = (WILD_LIMITS.near + WILD_LIMITS.far) / 2;
    assert.equal(cadence(d, true), WILD_LIMITS.mid);
  });

  it("returns mid rate at exactly the far boundary", () => {
    assert.equal(cadence(WILD_LIMITS.far, true), WILD_LIMITS.mid);
  });

  it("returns distant rate beyond far", () => {
    assert.equal(cadence(WILD_LIMITS.far + 1, true), WILD_LIMITS.distant);
  });

  it("accepts a custom limits object", () => {
    const custom = { ...WILD_LIMITS, near: 10, far: 20, mid: 0.5, distant: 1 };
    assert.equal(cadence(15, true, custom), 0.5);
    assert.equal(cadence(25, true, custom), 1);
    assert.equal(cadence(5, true, custom), 0);
  });
});
