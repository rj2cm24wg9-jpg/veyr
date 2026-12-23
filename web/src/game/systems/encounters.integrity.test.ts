/**
 * Integrity tests for web/src/game/systems/encounters.ts
 * Pins exported constants, data invariants, and pure-function behaviour.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  isNightHour,
  dayRoll,
  encounterVisible,
  encounterLabel,
  tollOutcome,
  travellerOutcome,
  unmetEncounters,
  type EncounterCtx,
} from "./encounters.ts";
import {
  ENCOUNTERS,
  ENCOUNTERS_BY_ID,
  type EncounterDef,
  type EncounterKind,
  type EncounterWhen,
} from "../data/encounters.ts";

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */

function mkCtx(partial: Partial<EncounterCtx> = {}): EncounterCtx {
  return {
    hour: 12,
    day: "2026-01-01",
    crowns: 100,
    count: () => 0,
    done: () => false,
    ...partial,
  };
}

/* ------------------------------------------------------------------ */
/*  ENCOUNTERS data invariants                                         */
/* ------------------------------------------------------------------ */

describe("ENCOUNTERS data invariants", () => {
  it("has exactly 6 encounter definitions", () => {
    assert.equal(ENCOUNTERS.length, 6);
  });

  it("all ids are unique", () => {
    const ids = ENCOUNTERS.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("all ids start with 'e_'", () => {
    for (const e of ENCOUNTERS) {
      assert.ok(e.id.startsWith("e_"), `${e.id} should start with e_`);
    }
  });

  it("ENCOUNTERS_BY_ID has the same keys as ENCOUNTERS ids", () => {
    const ids = ENCOUNTERS.map((e) => e.id).sort();
    const keys = Object.keys(ENCOUNTERS_BY_ID).sort();
    assert.deepEqual(keys, ids);
  });

  it("ENCOUNTERS_BY_ID values reference the same objects", () => {
    for (const e of ENCOUNTERS) {
      assert.equal(ENCOUNTERS_BY_ID[e.id], e);
    }
  });

  it("every encounter has a non-empty label and at least one line", () => {
    for (const e of ENCOUNTERS) {
      assert.ok(e.label.length > 0, `${e.id} label`);
      assert.ok(e.lines.length >= 1, `${e.id} lines`);
    }
  });

  it("kind values are within the EncounterKind union", () => {
    const valid: EncounterKind[] = ["cart", "traveller", "toll", "pedlar", "pilgrim", "messenger"];
    for (const e of ENCOUNTERS) {
      assert.ok(valid.includes(e.kind), `${e.id} kind=${e.kind}`);
    }
  });

  it("when values are within the EncounterWhen union or undefined", () => {
    const valid: EncounterWhen[] = ["any", "night", "day"];
    for (const e of ENCOUNTERS) {
      if (e.when !== undefined) {
        assert.ok(valid.includes(e.when), `${e.id} when=${e.when}`);
      }
    }
  });

  it("only e_pilgrim has when='night'", () => {
    const nightOnes = ENCOUNTERS.filter((e) => e.when === "night");
    assert.equal(nightOnes.length, 1);
    assert.equal(nightOnes[0].id, "e_pilgrim");
  });

  it("only e_pedlar has chanceDays (set to 3)", () => {
    const withChance = ENCOUNTERS.filter((e) => e.chanceDays !== undefined);
    assert.equal(withChance.length, 1);
    assert.equal(withChance[0].id, "e_pedlar");
    assert.equal(withChance[0].chanceDays, 3);
  });

  it("only e_toll has a toll (set to 25)", () => {
    const withToll = ENCOUNTERS.filter((e) => e.toll !== undefined);
    assert.equal(withToll.length, 1);
    assert.equal(withToll[0].id, "e_toll");
    assert.equal(withToll[0].toll, 25);
  });

  it("only e_traveller has a need (cons_bandage) and needLines", () => {
    const withNeed = ENCOUNTERS.filter((e) => e.need !== undefined);
    assert.equal(withNeed.length, 1);
    assert.equal(withNeed[0].id, "e_traveller");
    assert.equal(withNeed[0].need, "cons_bandage");
    assert.ok(withNeed[0].needLines && withNeed[0].needLines.length >= 1);
  });

  it("every reward entry is a [string, number] pair with positive count", () => {
    for (const e of ENCOUNTERS) {
      if (e.reward) {
        for (const [item, qty] of e.reward) {
          assert.equal(typeof item, "string");
          assert.equal(typeof qty, "number");
          assert.ok(qty > 0, `${e.id} reward ${item} qty=${qty}`);
        }
      }
    }
  });

  it("e_toll has an empty reward array", () => {
    assert.deepEqual(ENCOUNTERS_BY_ID["e_toll"].reward, []);
  });
});

/* ------------------------------------------------------------------ */
/*  isNightHour                                                        */
/* ------------------------------------------------------------------ */

describe("isNightHour", () => {
  it("returns true at hour 0 (midnight)", () => {
    assert.equal(isNightHour(0), true);
  });

  it("returns true at hour 5 (before 5.5)", () => {
    assert.equal(isNightHour(5), true);
  });

  it("returns false at hour 5.5 (boundary, day starts)", () => {
    assert.equal(isNightHour(5.5), false);
  });

  it("returns false at noon", () => {
    assert.equal(isNightHour(12), false);
  });

  it("returns false at hour 20 (before 20.5)", () => {
    assert.equal(isNightHour(20), false);
  });

  it("returns true at hour 20.5 (boundary, night starts)", () => {
    assert.equal(isNightHour(20.5), true);
  });

  it("returns true at hour 23", () => {
    assert.equal(isNightHour(23), true);
  });
});

/* ------------------------------------------------------------------ */
/*  dayRoll                                                            */
/* ------------------------------------------------------------------ */

describe("dayRoll", () => {
  it("returns a non-negative integer", () => {
    const r = dayRoll("2026-01-01", "e_pedlar");
    assert.equal(typeof r, "number");
    assert.ok(r >= 0);
    assert.equal(r, Math.floor(r));
  });

  it("is deterministic: same inputs → same output", () => {
    const a = dayRoll("2026-06-15", "e_pedlar");
    const b = dayRoll("2026-06-15", "e_pedlar");
    assert.equal(a, b);
  });

  it("differs for different days", () => {
    const a = dayRoll("2026-01-01", "e_pedlar");
    const b = dayRoll("2026-01-02", "e_pedlar");
    assert.notEqual(a, b);
  });

  it("differs for different ids", () => {
    const a = dayRoll("2026-01-01", "e_pedlar");
    const b = dayRoll("2026-01-01", "e_toll");
    assert.notEqual(a, b);
  });
});

/* ------------------------------------------------------------------ */
/*  encounterVisible                                                   */
/* ------------------------------------------------------------------ */

describe("encounterVisible", () => {
  const cart = ENCOUNTERS_BY_ID["e_cart"];
  const pilgrim = ENCOUNTERS_BY_ID["e_pilgrim"];
  const pedlar = ENCOUNTERS_BY_ID["e_pedlar"];

  it("returns true for a simple encounter during the day when not done", () => {
    assert.equal(encounterVisible(cart, mkCtx()), true);
  });

  it("returns false when already done", () => {
    assert.equal(encounterVisible(cart, mkCtx({ done: () => true })), false);
  });

  it("hides night-only encounter during the day", () => {
    assert.equal(encounterVisible(pilgrim, mkCtx({ hour: 12 })), false);
  });

  it("shows night-only encounter at night", () => {
    assert.equal(encounterVisible(pilgrim, mkCtx({ hour: 22 })), true);
  });

  it("respects chanceDays: pedlar hidden on non-matching day", () => {
    // Find a day where dayRoll % 3 !== 0
    let hiddenDay: string | undefined;
    for (let d = 1; d <= 10; d++) {
      const day = `2026-01-${String(d).padStart(2, "0")}`;
      if (dayRoll(day, pedlar.id) % 3 !== 0) { hiddenDay = day; break; }
    }
    assert.ok(hiddenDay, "should find a non-matching day in first 10");
    assert.equal(encounterVisible(pedlar, mkCtx({ day: hiddenDay })), false);
  });

  it("respects chanceDays: pedlar visible on matching day", () => {
    let visibleDay: string | undefined;
    for (let d = 1; d <= 10; d++) {
      const day = `2026-01-${String(d).padStart(2, "0")}`;
      if (dayRoll(day, pedlar.id) % 3 === 0) { visibleDay = day; break; }
    }
    assert.ok(visibleDay, "should find a matching day in first 10");
    assert.equal(encounterVisible(pedlar, mkCtx({ day: visibleDay })), true);
  });
});

/* ------------------------------------------------------------------ */
/*  encounterLabel                                                     */
/* ------------------------------------------------------------------ */

describe("encounterLabel", () => {
  const cart = ENCOUNTERS_BY_ID["e_cart"];

  it("returns the label string when visible", () => {
    assert.equal(encounterLabel(cart, mkCtx()), cart.label);
  });

  it("returns null when not visible (done)", () => {
    assert.equal(encounterLabel(cart, mkCtx({ done: () => true })), null);
  });
});

/* ------------------------------------------------------------------ */
/*  tollOutcome                                                        */
/* ------------------------------------------------------------------ */

describe("tollOutcome", () => {
  it("returns 'pay' when crowns equal the toll", () => {
    assert.equal(tollOutcome(25, 25), "pay");
  });

  it("returns 'pay' when crowns exceed the toll", () => {
    assert.equal(tollOutcome(100, 25), "pay");
  });

  it("returns 'fight' when crowns are below the toll", () => {
    assert.equal(tollOutcome(24, 25), "fight");
  });

  it("returns 'fight' with zero crowns", () => {
    assert.equal(tollOutcome(0, 25), "fight");
  });
});

/* ------------------------------------------------------------------ */
/*  travellerOutcome                                                   */
/* ------------------------------------------------------------------ */

describe("travellerOutcome", () => {
  it("returns 'give' when the player has a bandage", () => {
    assert.equal(travellerOutcome(true), "give");
  });

  it("returns 'ask' when the player has no bandage", () => {
    assert.equal(travellerOutcome(false), "ask");
  });
});

/* ------------------------------------------------------------------ */
/*  unmetEncounters                                                    */
/* ------------------------------------------------------------------ */

describe("unmetEncounters", () => {
  it("returns all non-night, non-chance encounters during the day when none done", () => {
    // At noon, pilgrim (night-only) is hidden; pedlar depends on day roll.
    const ctx = mkCtx({ hour: 12 });
    const result = unmetEncounters(ctx);
    // cart, traveller, toll, messenger are always visible during day
    const ids = result.map((e) => e.id);
    for (const id of ["e_cart", "e_traveller", "e_toll", "e_messenger"]) {
      assert.ok(ids.includes(id), `${id} should be present`);
    }
    assert.ok(!ids.includes("e_pilgrim"), "pilgrim should be hidden during day");
  });

  it("returns an empty array when all encounters are done", () => {
    const ctx = mkCtx({ done: () => true });
    assert.deepEqual(unmetEncounters(ctx), []);
  });

  it("preserves definition order", () => {
    const ctx = mkCtx({ hour: 22 }); // night: pilgrim visible too
    const result = unmetEncounters(ctx);
    const defOrder = ENCOUNTERS.map((e) => e.id);
    let lastIdx = -1;
    for (const e of result) {
      const idx = defOrder.indexOf(e.id);
      assert.ok(idx > lastIdx, `${e.id} should come after previous in definition order`);
      lastIdx = idx;
    }
  });
});
