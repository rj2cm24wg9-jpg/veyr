import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  BOW,
  bowAttack,
  bowReach,
  ARROW_SPEED,
  arrowPierce,
  arrowTargets,
  arrowFlight,
} from "./bow.ts";
import type { BowSlot } from "./bow.ts";

// ---------------------------------------------------------------------------
// Moveset structure
// ---------------------------------------------------------------------------
describe("BOW moveset structure", () => {
  it("light chain has exactly 3 entries", () => {
    assert.equal(BOW.light.length, 3);
  });

  it("heavy is a single AttackDef (not an array)", () => {
    assert.ok(!Array.isArray(BOW.heavy));
    assert.equal(typeof BOW.heavy.clip, "string");
  });

  it("light clip names are unique", () => {
    const clips = BOW.light.map((a) => a.clip);
    assert.equal(new Set(clips).size, clips.length);
  });

  it("all light clips follow the 'lightN' naming pattern", () => {
    for (const atk of BOW.light) {
      assert.match(atk.clip, /^light\d+$/);
    }
  });

  it("heavy clip is 'heavy'", () => {
    assert.equal(BOW.heavy.clip, "heavy");
  });
});

// ---------------------------------------------------------------------------
// Numeric sanity on every AttackDef
// ---------------------------------------------------------------------------
const allAttacks = [...BOW.light, BOW.heavy];

describe("BOW attack numeric fields", () => {
  for (const atk of allAttacks) {
    it(`${atk.clip}: stamina is finite and positive`, () => {
      assert.ok(Number.isFinite(atk.stamina) && atk.stamina > 0);
    });

    it(`${atk.clip}: dmgMul is finite and positive`, () => {
      assert.ok(Number.isFinite(atk.dmgMul) && atk.dmgMul > 0);
    });

    it(`${atk.clip}: poise is finite and non-negative`, () => {
      assert.ok(Number.isFinite(atk.poise) && atk.poise >= 0);
    });

    it(`${atk.clip}: reach is finite and non-negative`, () => {
      assert.ok(Number.isFinite(atk.reach) && atk.reach >= 0);
    });

    it(`${atk.clip}: arc is finite and positive`, () => {
      assert.ok(Number.isFinite(atk.arc) && atk.arc! > 0);
    });
  }
});

// ---------------------------------------------------------------------------
// Heavy vs light design invariants
// ---------------------------------------------------------------------------
describe("heavy vs light design invariants", () => {
  it("heavy has greater reach than every light attack", () => {
    for (const l of BOW.light) {
      assert.ok(BOW.heavy.reach > l.reach);
    }
  });

  it("heavy has a tighter (smaller) arc than every light attack", () => {
    for (const l of BOW.light) {
      assert.ok(BOW.heavy.arc! < l.arc!);
    }
  });

  it("heavy has higher poise than every light attack", () => {
    for (const l of BOW.light) {
      assert.ok(BOW.heavy.poise > l.poise);
    }
  });
});

// ---------------------------------------------------------------------------
// bowAttack()
// ---------------------------------------------------------------------------
describe("bowAttack()", () => {
  it("returns the heavy def for 'heavy'", () => {
    assert.deepStrictEqual(bowAttack("heavy"), BOW.heavy);
  });

  it("returns the correct light def for each light slot", () => {
    assert.deepStrictEqual(bowAttack("light1"), BOW.light[0]);
    assert.deepStrictEqual(bowAttack("light2"), BOW.light[1]);
    assert.deepStrictEqual(bowAttack("light3"), BOW.light[2]);
  });
});

// ---------------------------------------------------------------------------
// bowReach()
// ---------------------------------------------------------------------------
describe("bowReach()", () => {
  const fakeWeapon = { range: 10 };

  it("adds weapon range to the shot's reach for a light slot", () => {
    assert.equal(bowReach(fakeWeapon, "light1"), fakeWeapon.range + BOW.light[0].reach);
  });

  it("adds weapon range to the shot's reach for heavy", () => {
    assert.equal(bowReach(fakeWeapon, "heavy"), fakeWeapon.range + BOW.heavy.reach);
  });
});

// ---------------------------------------------------------------------------
// ARROW_SPEED
// ---------------------------------------------------------------------------
describe("ARROW_SPEED", () => {
  it("is finite and positive", () => {
    assert.ok(Number.isFinite(ARROW_SPEED) && ARROW_SPEED > 0);
  });
});

// ---------------------------------------------------------------------------
// arrowPierce()
// ---------------------------------------------------------------------------
describe("arrowPierce()", () => {
  it("heavy pierces 2 foes", () => {
    assert.equal(arrowPierce("heavy"), 2);
  });

  it("each light slot pierces exactly 1 foe", () => {
    const lightSlots: BowSlot[] = ["light1", "light2", "light3"];
    for (const s of lightSlots) {
      assert.equal(arrowPierce(s), 1);
    }
  });
});

// ---------------------------------------------------------------------------
// arrowTargets()
// ---------------------------------------------------------------------------
describe("arrowTargets()", () => {
  const mkT = (d: number, id: string) => ({ d, id });

  it("returns nearest foe only for a light shot", () => {
    const foes = [mkT(5, "a"), mkT(2, "b"), mkT(8, "c")];
    const result = arrowTargets(foes, "light1");
    assert.equal(result.length, 1);
    assert.equal(result[0].id, "b");
  });

  it("returns two nearest foes for a heavy shot, nearest first", () => {
    const foes = [mkT(5, "a"), mkT(2, "b"), mkT(8, "c")];
    const result = arrowTargets(foes, "heavy");
    assert.equal(result.length, 2);
    assert.equal(result[0].id, "b");
    assert.equal(result[1].id, "a");
  });

  it("preserves insertion order for ties in distance", () => {
    const foes = [mkT(3, "first"), mkT(3, "second"), mkT(3, "third")];
    const result = arrowTargets(foes, "heavy");
    assert.equal(result[0].id, "first");
    assert.equal(result[1].id, "second");
  });

  it("returns empty array when given no foes", () => {
    assert.deepStrictEqual(arrowTargets([], "heavy"), []);
  });

  it("returns single foe when only one is in line (heavy)", () => {
    const foes = [mkT(4, "only")];
    const result = arrowTargets(foes, "heavy");
    assert.equal(result.length, 1);
    assert.equal(result[0].id, "only");
  });

  it("does not mutate the input array", () => {
    const foes = Object.freeze([mkT(5, "a"), mkT(2, "b")]);
    arrowTargets(foes, "light1");
    // no throw means the original was not mutated
  });
});

// ---------------------------------------------------------------------------
// arrowFlight()
// ---------------------------------------------------------------------------
describe("arrowFlight()", () => {
  it("returns d / ARROW_SPEED for a positive distance", () => {
    const d = 21;
    assert.equal(arrowFlight(d), d / ARROW_SPEED);
  });

  it("never returns less than one frame at 60 Hz", () => {
    assert.ok(arrowFlight(0) >= 1 / 60);
    assert.ok(arrowFlight(0.001) >= 1 / 60);
  });

  it("clamps negative distances to zero before dividing", () => {
    assert.equal(arrowFlight(-10), 1 / 60);
  });
});
