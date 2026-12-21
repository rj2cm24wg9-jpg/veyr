import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  MEDIUM_FROM,
  HEAVY_FROM,
  BODY_SLOTS,
  ROLL,
  equipLoad,
  loadBand,
  rollFor,
  rollSpeedMul,
} from "./equip-load.ts";

// ---------------------------------------------------------------------------
// Exported constants – sanity
// ---------------------------------------------------------------------------

describe("MEDIUM_FROM / HEAVY_FROM", () => {
  it("are finite positive integers", () => {
    for (const v of [MEDIUM_FROM, HEAVY_FROM]) {
      assert.ok(Number.isFinite(v));
      assert.ok(v > 0);
      assert.ok(Number.isInteger(v));
    }
  });

  it("MEDIUM_FROM < HEAVY_FROM (ordered thresholds)", () => {
    assert.ok(MEDIUM_FROM < HEAVY_FROM);
  });
});

describe("BODY_SLOTS", () => {
  it("is a non-empty array of strings", () => {
    assert.ok(Array.isArray(BODY_SLOTS));
    assert.ok(BODY_SLOTS.length > 0);
    for (const s of BODY_SLOTS) assert.equal(typeof s, "string");
  });

  it("contains the five expected body slots", () => {
    for (const s of ["head", "chest", "hands", "legs", "feet"]) {
      assert.ok(BODY_SLOTS.includes(s), `missing slot "${s}"`);
    }
  });

  it("has no duplicates", () => {
    assert.equal(new Set(BODY_SLOTS).size, BODY_SLOTS.length);
  });
});

// ---------------------------------------------------------------------------
// ROLL table – shape & value sanity
// ---------------------------------------------------------------------------

describe("ROLL", () => {
  const bands = ["light", "medium", "heavy"] as const;

  it("has exactly the three expected bands", () => {
    assert.deepEqual(Object.keys(ROLL).sort(), [...bands].sort());
  });

  for (const band of bands) {
    it(`${band}: dur and iframe are finite and positive`, () => {
      const r = ROLL[band];
      assert.ok(Number.isFinite(r.dur) && r.dur > 0);
      assert.ok(Number.isFinite(r.iframe) && r.iframe > 0);
    });

    it(`${band}: iframe <= dur`, () => {
      assert.ok(ROLL[band].iframe <= ROLL[band].dur);
    });
  }

  it("dur increases monotonically light → medium → heavy", () => {
    assert.ok(ROLL.light.dur < ROLL.medium.dur);
    assert.ok(ROLL.medium.dur < ROLL.heavy.dur);
  });

  it("iframe decreases monotonically light → medium → heavy", () => {
    assert.ok(ROLL.light.iframe > ROLL.medium.iframe);
    assert.ok(ROLL.medium.iframe > ROLL.heavy.iframe);
  });
});

// ---------------------------------------------------------------------------
// equipLoad – pure function behaviour
// ---------------------------------------------------------------------------

describe("equipLoad", () => {
  it("returns 0 for an empty array", () => {
    assert.equal(equipLoad([]), 0);
  });

  it("sums defence of body-armour items only", () => {
    const worn = [
      { kind: "armour", slot: "chest", defence: 20 },
      { kind: "armour", slot: "legs", defence: 10 },
    ];
    assert.equal(equipLoad(worn), 30);
  });

  it("ignores non-armour kinds (shield, trinket, weapon)", () => {
    const worn = [
      { kind: "shield", slot: "chest", defence: 50 },
      { kind: "trinket", slot: "hands", defence: 5 },
      { kind: "weapon", slot: "head", defence: 99 },
    ];
    assert.equal(equipLoad(worn), 0);
  });

  it("ignores armour in non-body slots", () => {
    const worn = [
      { kind: "armour", slot: "ring", defence: 10 },
      { kind: "armour", slot: "amulet", defence: 15 },
    ];
    assert.equal(equipLoad(worn), 0);
  });

  it("treats negative defence as 0 (clamped via Math.max)", () => {
    const worn = [{ kind: "armour", slot: "chest", defence: -5 }];
    assert.equal(equipLoad(worn), 0);
  });

  it("treats defence of 0 correctly", () => {
    const worn = [{ kind: "armour", slot: "feet", defence: 0 }];
    assert.equal(equipLoad(worn), 0);
  });

  it("sums across all five body slots", () => {
    const worn = BODY_SLOTS.map((slot) => ({ kind: "armour", slot, defence: 3 }));
    assert.equal(equipLoad(worn), 3 * BODY_SLOTS.length);
  });
});

// ---------------------------------------------------------------------------
// loadBand – boundary & edge cases
// ---------------------------------------------------------------------------

describe("loadBand", () => {
  it('returns "light" for 0', () => {
    assert.equal(loadBand(0), "light");
  });

  it('returns "light" just below MEDIUM_FROM', () => {
    assert.equal(loadBand(MEDIUM_FROM - 1), "light");
  });

  it('returns "medium" at exactly MEDIUM_FROM', () => {
    assert.equal(loadBand(MEDIUM_FROM), "medium");
  });

  it('returns "medium" just below HEAVY_FROM', () => {
    assert.equal(loadBand(HEAVY_FROM - 1), "medium");
  });

  it('returns "heavy" at exactly HEAVY_FROM', () => {
    assert.equal(loadBand(HEAVY_FROM), "heavy");
  });

  it('returns "heavy" well above HEAVY_FROM', () => {
    assert.equal(loadBand(HEAVY_FROM + 1000), "heavy");
  });
});

// ---------------------------------------------------------------------------
// rollFor – integration of equipLoad → loadBand → ROLL
// ---------------------------------------------------------------------------

describe("rollFor", () => {
  it("returns light roll for empty worn array", () => {
    assert.deepEqual(rollFor([]), ROLL.light);
  });

  it("returns the correct band for a medium-load set", () => {
    // defence exactly at MEDIUM_FROM → medium
    const worn = [{ kind: "armour", slot: "chest", defence: MEDIUM_FROM }];
    assert.deepEqual(rollFor(worn), ROLL.medium);
  });

  it("returns the correct band for a heavy-load set", () => {
    const worn = [{ kind: "armour", slot: "chest", defence: HEAVY_FROM }];
    assert.deepEqual(rollFor(worn), ROLL.heavy);
  });

  it("ignores non-body / non-armour items in band selection", () => {
    const worn = [
      { kind: "shield", slot: "chest", defence: 999 },
      { kind: "armour", slot: "ring", defence: 999 },
      { kind: "armour", slot: "head", defence: 5 },
    ];
    // Only the head piece counts (5 < MEDIUM_FROM) → light
    assert.deepEqual(rollFor(worn), ROLL.light);
  });
});

// ---------------------------------------------------------------------------
// rollSpeedMul – monotonicity & identity
// ---------------------------------------------------------------------------

describe("rollSpeedMul", () => {
  it("returns 1 for the light roll duration (identity)", () => {
    assert.equal(rollSpeedMul(ROLL.light.dur), 1);
  });

  it("returns a value < 1 for medium duration (slower roll → lower speed mul)", () => {
    assert.ok(rollSpeedMul(ROLL.medium.dur) < 1);
  });

  it("returns a value < 1 for heavy duration", () => {
    assert.ok(rollSpeedMul(ROLL.heavy.dur) < 1);
  });

  it("decreases monotonically as dur increases (light > medium > heavy)", () => {
    const mLight = rollSpeedMul(ROLL.light.dur);
    const mMedium = rollSpeedMul(ROLL.medium.dur);
    const mHeavy = rollSpeedMul(ROLL.heavy.dur);
    assert.ok(mLight > mMedium);
    assert.ok(mMedium > mHeavy);
  });

  it("is always positive for any positive dur", () => {
    assert.ok(rollSpeedMul(0.01) > 0);
    assert.ok(rollSpeedMul(100) > 0);
  });
});
