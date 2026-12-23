import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  EMBER_BASE,
  STAFF_TIERS,
  staffTier,
  emberCast,
  emberDamage,
} from "./staff.ts";

/* ------------------------------------------------------------------ */
/*  EMBER_BASE constant sanity                                        */
/* ------------------------------------------------------------------ */

describe("EMBER_BASE", () => {
  it("has finite positive power", () => {
    assert.ok(Number.isFinite(EMBER_BASE.power));
    assert.ok(EMBER_BASE.power > 0);
  });

  it("has finite positive cost", () => {
    assert.ok(Number.isFinite(EMBER_BASE.cost));
    assert.ok(EMBER_BASE.cost > 0);
  });

  it("has finite positive cd", () => {
    assert.ok(Number.isFinite(EMBER_BASE.cd));
    assert.ok(EMBER_BASE.cd > 0);
  });

  it("has exactly the documented baseline values", () => {
    assert.equal(EMBER_BASE.power, 1);
    assert.equal(EMBER_BASE.cost, 8);
    assert.equal(EMBER_BASE.cd, 0.6);
  });

  it("has only the three expected keys", () => {
    const keys = Object.keys(EMBER_BASE).sort();
    assert.deepEqual(keys, ["cd", "cost", "power"]);
  });
});

/* ------------------------------------------------------------------ */
/*  STAFF_TIERS constant sanity                                       */
/* ------------------------------------------------------------------ */

describe("STAFF_TIERS", () => {
  it("is a non-empty array", () => {
    assert.ok(Array.isArray(STAFF_TIERS));
    assert.ok(STAFF_TIERS.length > 0);
  });

  it("has exactly 5 tiers", () => {
    assert.equal(STAFF_TIERS.length, 5);
  });

  it("every entry has the expected shape (id, tier, level, power, cost, cd)", () => {
    for (const s of STAFF_TIERS) {
      assert.equal(typeof s.id, "string");
      assert.ok(s.id.length > 0);
      assert.equal(typeof s.tier, "number");
      assert.equal(typeof s.level, "number");
      assert.equal(typeof s.power, "number");
      assert.equal(typeof s.cost, "number");
      assert.equal(typeof s.cd, "number");
    }
  });

  it("all numeric fields are finite and positive", () => {
    for (const s of STAFF_TIERS) {
      for (const key of ["tier", "level", "power", "cost", "cd"] as const) {
        assert.ok(Number.isFinite(s[key]), `${s.id}.${key} is not finite`);
        assert.ok(s[key] > 0, `${s.id}.${key} is not positive`);
      }
    }
  });

  it("ids are unique", () => {
    const ids = STAFF_TIERS.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("tiers are sequential 1..N", () => {
    STAFF_TIERS.forEach((s, i) => {
      assert.equal(s.tier, i + 1);
    });
  });

  /* ---------- monotonicity / ordering relationships ---------- */

  it("level is strictly increasing across tiers", () => {
    for (let i = 1; i < STAFF_TIERS.length; i++) {
      assert.ok(
        STAFF_TIERS[i].level > STAFF_TIERS[i - 1].level,
        `level not increasing at tier ${STAFF_TIERS[i].tier}`,
      );
    }
  });

  it("power is strictly increasing across tiers", () => {
    for (let i = 1; i < STAFF_TIERS.length; i++) {
      assert.ok(
        STAFF_TIERS[i].power > STAFF_TIERS[i - 1].power,
        `power not increasing at tier ${STAFF_TIERS[i].tier}`,
      );
    }
  });

  it("cost is non-increasing across tiers (cheaper or equal)", () => {
    for (let i = 1; i < STAFF_TIERS.length; i++) {
      assert.ok(
        STAFF_TIERS[i].cost <= STAFF_TIERS[i - 1].cost,
        `cost not non-increasing at tier ${STAFF_TIERS[i].tier}`,
      );
    }
  });

  it("cd is non-increasing across tiers (faster or equal)", () => {
    for (let i = 1; i < STAFF_TIERS.length; i++) {
      assert.ok(
        STAFF_TIERS[i].cd <= STAFF_TIERS[i - 1].cd,
        `cd not non-increasing at tier ${STAFF_TIERS[i].tier}`,
      );
    }
  });

  it("every staff power exceeds EMBER_BASE power", () => {
    for (const s of STAFF_TIERS) {
      assert.ok(s.power > EMBER_BASE.power, `${s.id} power <= base`);
    }
  });

  it("every staff cost is at most EMBER_BASE cost", () => {
    for (const s of STAFF_TIERS) {
      assert.ok(s.cost <= EMBER_BASE.cost, `${s.id} cost > base`);
    }
  });

  it("every staff cd is at most EMBER_BASE cd", () => {
    for (const s of STAFF_TIERS) {
      assert.ok(s.cd <= EMBER_BASE.cd, `${s.id} cd > base`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  staffTier()                                                       */
/* ------------------------------------------------------------------ */

describe("staffTier()", () => {
  it("returns the correct StaffTier for every known id", () => {
    for (const s of STAFF_TIERS) {
      const result = staffTier(s.id);
      assert.ok(result !== null);
      assert.equal(result!.id, s.id);
      assert.equal(result!.tier, s.tier);
      assert.equal(result!.level, s.level);
      assert.equal(result!.power, s.power);
      assert.equal(result!.cost, s.cost);
      assert.equal(result!.cd, s.cd);
    }
  });

  it("returns null for an unknown weapon id", () => {
    assert.equal(staffTier("wpn_wooden_sword"), null);
  });

  it("returns null for null", () => {
    assert.equal(staffTier(null), null);
  });

  it("returns null for undefined", () => {
    assert.equal(staffTier(undefined), null);
  });

  it("returns null for empty string", () => {
    assert.equal(staffTier(""), null);
  });
});

/* ------------------------------------------------------------------ */
/*  emberCast()                                                       */
/* ------------------------------------------------------------------ */

describe("emberCast()", () => {
  it("returns EMBER_BASE values for null", () => {
    const c = emberCast(null);
    assert.equal(c.power, EMBER_BASE.power);
    assert.equal(c.cost, EMBER_BASE.cost);
    assert.equal(c.cd, EMBER_BASE.cd);
  });

  it("returns EMBER_BASE values for undefined", () => {
    const c = emberCast(undefined);
    assert.equal(c.power, EMBER_BASE.power);
    assert.equal(c.cost, EMBER_BASE.cost);
    assert.equal(c.cd, EMBER_BASE.cd);
  });

  it("returns EMBER_BASE values for a non-staff weapon id", () => {
    const c = emberCast("wpn_iron_sword");
    assert.equal(c.power, EMBER_BASE.power);
    assert.equal(c.cost, EMBER_BASE.cost);
    assert.equal(c.cd, EMBER_BASE.cd);
  });

  it("returns EMBER_BASE values for empty string", () => {
    const c = emberCast("");
    assert.equal(c.power, EMBER_BASE.power);
    assert.equal(c.cost, EMBER_BASE.cost);
    assert.equal(c.cd, EMBER_BASE.cd);
  });

  it("returns the staff's cast values for each known staff", () => {
    for (const s of STAFF_TIERS) {
      const c = emberCast(s.id);
      assert.equal(c.power, s.power, `${s.id} power mismatch`);
      assert.equal(c.cost, s.cost, `${s.id} cost mismatch`);
      assert.equal(c.cd, s.cd, `${s.id} cd mismatch`);
    }
  });

  it("returned object has only power, cost, cd keys", () => {
    const keys = Object.keys(emberCast(STAFF_TIERS[0].id)).sort();
    assert.deepEqual(keys, ["cd", "cost", "power"]);

    const baseKeys = Object.keys(emberCast(null)).sort();
    assert.deepEqual(baseKeys, ["cd", "cost", "power"]);
  });
});

/* ------------------------------------------------------------------ */
/*  emberDamage()                                                     */
/* ------------------------------------------------------------------ */

describe("emberDamage()", () => {
  it("returns a finite positive number for base talent mult and no staff", () => {
    const d = emberDamage(1, null);
    assert.ok(Number.isFinite(d));
    assert.ok(d > 0);
  });

  it("with talentMult=1 and no staff, equals Math.round(14 * 1 * 1) = 14", () => {
    assert.equal(emberDamage(1, null), 14);
  });

  it("with talentMult=1 and no staff (undefined), equals 14", () => {
    assert.equal(emberDamage(1, undefined), 14);
  });

  it("with talentMult=2 and no staff, equals Math.round(14 * 2 * 1) = 28", () => {
    assert.equal(emberDamage(2, null), 28);
  });

  it("computes correctly for each staff with talentMult=1", () => {
    for (const s of STAFF_TIERS) {
      const expected = Math.round(14 * 1 * s.power);
      assert.equal(
        emberDamage(1, s.id),
        expected,
        `${s.id}: expected ${expected}`,
      );
    }
  });

  it("computes correctly for each staff with talentMult=1.5", () => {
    const talentMult = 1.5;
    for (const s of STAFF_TIERS) {
      const expected = Math.round(14 * talentMult * s.power);
      assert.equal(
        emberDamage(talentMult, s.id),
        expected,
        `${s.id}: expected ${expected}`,
      );
    }
  });

  it("damage with any staff >= damage without staff (talentMult=1)", () => {
    const base = emberDamage(1, null);
    for (const s of STAFF_TIERS) {
      assert.ok(
        emberDamage(1, s.id) >= base,
        `${s.id} damage < base damage`,
      );
    }
  });

  it("damage is monotonically non-decreasing across tiers (talentMult=1)", () => {
    for (let i = 1; i < STAFF_TIERS.length; i++) {
      assert.ok(
        emberDamage(1, STAFF_TIERS[i].id) >= emberDamage(1, STAFF_TIERS[i - 1].id),
        `damage not non-decreasing at tier ${STAFF_TIERS[i].tier}`,
      );
    }
  });

  it("returns an integer (Math.round result)", () => {
    assert.ok(Number.isInteger(emberDamage(1, null)));
    assert.ok(Number.isInteger(emberDamage(1.33, null)));
    for (const s of STAFF_TIERS) {
      assert.ok(Number.isInteger(emberDamage(1, s.id)));
      assert.ok(Number.isInteger(emberDamage(1.77, s.id)));
    }
  });

  it("with talentMult=0 returns 0 regardless of staff", () => {
    assert.equal(emberDamage(0, null), 0);
    for (const s of STAFF_TIERS) {
      assert.equal(emberDamage(0, s.id), 0);
    }
  });

  it("scales linearly with talentMult for no-staff case", () => {
    // 14 * mult * 1 — check two different mults
    const d3 = emberDamage(3, null);
    assert.equal(d3, Math.round(14 * 3));
    const d10 = emberDamage(10, null);
    assert.equal(d10, Math.round(14 * 10));
  });
});
