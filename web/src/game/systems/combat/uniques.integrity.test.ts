import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  LULLABY,
  ROOTBOUND,
  SOUL_HARVEST,
  uniqueOnHit,
  uniqueKillHeal,
  type UniqueProc,
} from "./uniques.ts";

// ---------------------------------------------------------------------------
// Exported constants – sanity & range checks
// ---------------------------------------------------------------------------

describe("LULLABY constant", () => {
  it("has a unique weapon id string", () => {
    assert.equal(typeof LULLABY.id, "string");
    assert.ok(LULLABY.id.length > 0);
  });

  it("chance is in (0, 1)", () => {
    assert.ok(LULLABY.chance > 0 && LULLABY.chance < 1);
  });

  it("hold is positive", () => {
    assert.ok(LULLABY.hold > 0);
  });

  it("word is 'Dizzy'", () => {
    assert.equal(LULLABY.word, "Dizzy");
  });
});

describe("ROOTBOUND constant", () => {
  it("has a unique weapon id string", () => {
    assert.equal(typeof ROOTBOUND.id, "string");
    assert.ok(ROOTBOUND.id.length > 0);
  });

  it("chance is in (0, 1)", () => {
    assert.ok(ROOTBOUND.chance > 0 && ROOTBOUND.chance < 1);
  });

  it("hold is positive", () => {
    assert.ok(ROOTBOUND.hold > 0);
  });

  it("word is 'Rooted'", () => {
    assert.equal(ROOTBOUND.word, "Rooted");
  });
});

describe("SOUL_HARVEST constant", () => {
  it("has a unique weapon id string", () => {
    assert.equal(typeof SOUL_HARVEST.id, "string");
    assert.ok(SOUL_HARVEST.id.length > 0);
  });

  it("heal is a positive integer", () => {
    assert.ok(Number.isInteger(SOUL_HARVEST.heal));
    assert.ok(SOUL_HARVEST.heal > 0);
  });

  it("heal equals 12 as documented", () => {
    assert.equal(SOUL_HARVEST.heal, 12);
  });
});

describe("constant ids are all distinct", () => {
  it("no two boss weapons share an id", () => {
    const ids = [LULLABY.id, ROOTBOUND.id, SOUL_HARVEST.id];
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe("ordering invariants between constants", () => {
  it("ROOTBOUND hold > LULLABY hold (root lasts longer than dizzy)", () => {
    assert.ok(ROOTBOUND.hold > LULLABY.hold);
  });

  it("ROOTBOUND chance > LULLABY chance", () => {
    assert.ok(ROOTBOUND.chance > LULLABY.chance);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – Lullaby (any blow, chance-gated)
// ---------------------------------------------------------------------------

describe("uniqueOnHit – Lullaby", () => {
  it("procs on a light hit when roll < chance", () => {
    const result = uniqueOnHit(LULLABY.id, false, LULLABY.chance - 0.01);
    assert.notEqual(result, null);
    assert.equal(result!.hold, LULLABY.hold);
    assert.equal(result!.word, LULLABY.word);
  });

  it("procs on a heavy hit when roll < chance", () => {
    const result = uniqueOnHit(LULLABY.id, true, 0);
    assert.notEqual(result, null);
    assert.equal(result!.word, "Dizzy");
  });

  it("does NOT proc when roll === chance (boundary)", () => {
    const result = uniqueOnHit(LULLABY.id, false, LULLABY.chance);
    assert.equal(result, null);
  });

  it("does NOT proc when roll > chance", () => {
    assert.equal(uniqueOnHit(LULLABY.id, false, 0.99), null);
  });

  it("procs at roll = 0 (minimum)", () => {
    assert.notEqual(uniqueOnHit(LULLABY.id, false, 0), null);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – Rootbound (heavy only, chance-gated)
// ---------------------------------------------------------------------------

describe("uniqueOnHit – Rootbound", () => {
  it("procs on a heavy hit when roll < chance", () => {
    const result = uniqueOnHit(ROOTBOUND.id, true, ROOTBOUND.chance - 0.01);
    assert.notEqual(result, null);
    assert.equal(result!.hold, ROOTBOUND.hold);
    assert.equal(result!.word, ROOTBOUND.word);
  });

  it("does NOT proc on a light hit even when roll < chance", () => {
    assert.equal(uniqueOnHit(ROOTBOUND.id, false, 0), null);
  });

  it("does NOT proc when roll === chance (boundary)", () => {
    assert.equal(uniqueOnHit(ROOTBOUND.id, true, ROOTBOUND.chance), null);
  });

  it("does NOT proc when roll > chance", () => {
    assert.equal(uniqueOnHit(ROOTBOUND.id, true, 0.99), null);
  });

  it("procs at roll = 0 with heavy", () => {
    assert.notEqual(uniqueOnHit(ROOTBOUND.id, true, 0), null);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – Soul Harvest weapon (no proc, damage-only unique)
// ---------------------------------------------------------------------------

describe("uniqueOnHit – Soul Harvest weapon", () => {
  it("never procs regardless of heavy and roll", () => {
    assert.equal(uniqueOnHit(SOUL_HARVEST.id, false, 0), null);
    assert.equal(uniqueOnHit(SOUL_HARVEST.id, true, 0), null);
    assert.equal(uniqueOnHit(SOUL_HARVEST.id, true, 0.5), null);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – unknown / non-unique weapons
// ---------------------------------------------------------------------------

describe("uniqueOnHit – unknown weapon ids", () => {
  it("returns null for an empty string", () => {
    assert.equal(uniqueOnHit("", false, 0), null);
  });

  it("returns null for an arbitrary non-unique id", () => {
    assert.equal(uniqueOnHit("wpn_basic_sword", true, 0), null);
  });

  it("returns null for a near-miss id", () => {
    assert.equal(uniqueOnHit(LULLABY.id + "_x", false, 0), null);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – return shape
// ---------------------------------------------------------------------------

describe("uniqueOnHit – return shape", () => {
  it("successful proc has exactly { hold, word } keys", () => {
    const result = uniqueOnHit(LULLABY.id, false, 0) as UniqueProc;
    const keys = Object.keys(result).sort();
    assert.deepEqual(keys, ["hold", "word"]);
  });

  it("hold is a finite positive number", () => {
    const result = uniqueOnHit(LULLABY.id, false, 0) as UniqueProc;
    assert.equal(typeof result.hold, "number");
    assert.ok(Number.isFinite(result.hold));
    assert.ok(result.hold > 0);
  });

  it("word is a non-empty string", () => {
    const result = uniqueOnHit(LULLABY.id, false, 0) as UniqueProc;
    assert.equal(typeof result.word, "string");
    assert.ok(result.word.length > 0);
  });
});

// ---------------------------------------------------------------------------
// uniqueOnHit – monotonicity: lower roll never fails when higher roll procs
// ---------------------------------------------------------------------------

describe("uniqueOnHit – monotonicity over roll", () => {
  it("Lullaby: if roll=r procs, every roll < r also procs", () => {
    const threshold = LULLABY.chance;
    // Just below threshold should proc
    const atEdge = uniqueOnHit(LULLABY.id, false, threshold - 1e-9);
    assert.notEqual(atEdge, null);
    // Even lower should also proc
    const lower = uniqueOnHit(LULLABY.id, false, 0);
    assert.notEqual(lower, null);
  });

  it("Rootbound: if roll=r procs (heavy), every roll < r also procs", () => {
    const threshold = ROOTBOUND.chance;
    const atEdge = uniqueOnHit(ROOTBOUND.id, true, threshold - 1e-9);
    assert.notEqual(atEdge, null);
    const lower = uniqueOnHit(ROOTBOUND.id, true, 0);
    assert.notEqual(lower, null);
  });

  it("sampling many rolls shows monotonic proc/no-proc boundary", () => {
    const steps = 100;
    let lastProc = -1;
    for (let i = 0; i <= steps; i++) {
      const roll = i / steps;
      const result = uniqueOnHit(LULLABY.id, false, roll);
      if (result !== null) lastProc = i;
    }
    // Every step up to lastProc should also have procced
    for (let i = 0; i <= lastProc; i++) {
      const roll = i / steps;
      assert.notEqual(
        uniqueOnHit(LULLABY.id, false, roll),
        null,
        `Expected proc at roll=${roll} since roll=${lastProc / steps} procced`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// uniqueKillHeal
// ---------------------------------------------------------------------------

describe("uniqueKillHeal", () => {
  it("returns SOUL_HARVEST.heal for the Grave King's Blade", () => {
    assert.equal(uniqueKillHeal(SOUL_HARVEST.id), SOUL_HARVEST.heal);
  });

  it("returns 12 as documented", () => {
    assert.equal(uniqueKillHeal(SOUL_HARVEST.id), 12);
  });

  it("returns 0 for Lullaby weapon", () => {
    assert.equal(uniqueKillHeal(LULLABY.id), 0);
  });

  it("returns 0 for Rootbound weapon", () => {
    assert.equal(uniqueKillHeal(ROOTBOUND.id), 0);
  });

  it("returns 0 for an unknown weapon", () => {
    assert.equal(uniqueKillHeal("wpn_basic_sword"), 0);
  });

  it("returns 0 for an empty string", () => {
    assert.equal(uniqueKillHeal(""), 0);
  });

  it("return type is always number", () => {
    assert.equal(typeof uniqueKillHeal(SOUL_HARVEST.id), "number");
    assert.equal(typeof uniqueKillHeal("anything"), "number");
  });
});

// ---------------------------------------------------------------------------
// Cross-function invariants
// ---------------------------------------------------------------------------

describe("cross-function invariants", () => {
  it("Soul Harvest weapon never procs uniqueOnHit but always heals on kill", () => {
    // No proc on any combination
    for (const heavy of [true, false]) {
      for (const roll of [0, 0.5, 0.99]) {
        assert.equal(uniqueOnHit(SOUL_HARVEST.id, heavy, roll), null);
      }
    }
    // Always heals
    assert.ok(uniqueKillHeal(SOUL_HARVEST.id) > 0);
  });

  it("Lullaby and Rootbound weapons never heal on kill", () => {
    assert.equal(uniqueKillHeal(LULLABY.id), 0);
    assert.equal(uniqueKillHeal(ROOTBOUND.id), 0);
  });

  it("Lullaby and Rootbound can proc uniqueOnHit (with appropriate conditions)", () => {
    assert.notEqual(uniqueOnHit(LULLABY.id, false, 0), null);
    assert.notEqual(uniqueOnHit(ROOTBOUND.id, true, 0), null);
  });
});
