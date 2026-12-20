import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HUNGER_MAX,
  HUNGER_START,
  HUNGER_DRAIN,
  HUNGER_COMBAT,
  HUNGER_RESPAWN,
  STARVE_BLEED,
  STARVE_FLOOR,
  HUNGER_STATES,
  clampHunger,
  hungerState,
  hungerName,
  drainHunger,
  hungerEffects,
  starveHp,
  FOODS,
  foodOf,
  isRawFood,
  planEat,
  readHunger,
  type HungerState,
  type Food,
} from "./hunger.ts";

// ──────────────────────────────────────────────────────────────── constants

describe("hunger constants – sane ranges", () => {
  it("HUNGER_MAX is a positive finite number", () => {
    assert.equal(typeof HUNGER_MAX, "number");
    assert.ok(HUNGER_MAX > 0 && Number.isFinite(HUNGER_MAX));
  });

  it("HUNGER_START is within [0, HUNGER_MAX]", () => {
    assert.ok(HUNGER_START >= 0 && HUNGER_START <= HUNGER_MAX);
  });

  it("HUNGER_DRAIN is positive (meter actually drains)", () => {
    assert.ok(HUNGER_DRAIN > 0);
  });

  it("HUNGER_COMBAT multiplier is > 1 (combat drains faster)", () => {
    assert.ok(HUNGER_COMBAT > 1);
  });

  it("HUNGER_RESPAWN is within (0, HUNGER_MAX]", () => {
    assert.ok(HUNGER_RESPAWN > 0 && HUNGER_RESPAWN <= HUNGER_MAX);
  });

  it("STARVE_BLEED is positive and STARVE_FLOOR is in (0, 1)", () => {
    assert.ok(STARVE_BLEED > 0);
    assert.ok(STARVE_FLOOR > 0 && STARVE_FLOOR < 1);
  });
});

// ──────────────────────────────────────────────────────── HUNGER_STATES ordering

describe("HUNGER_STATES registry", () => {
  it("has at least two states", () => {
    assert.ok(HUNGER_STATES.length >= 2);
  });

  it("is sorted descending by `from` (best state first)", () => {
    for (let i = 1; i < HUNGER_STATES.length; i++) {
      assert.ok(
        HUNGER_STATES[i - 1].from > HUNGER_STATES[i].from,
        `HUNGER_STATES[${i - 1}].from (${HUNGER_STATES[i - 1].from}) should be > HUNGER_STATES[${i}].from (${HUNGER_STATES[i].from})`,
      );
    }
  });

  it("last state starts at 0 (covers the whole range)", () => {
    assert.equal(HUNGER_STATES[HUNGER_STATES.length - 1].from, 0);
  });

  it("first state boundary is below HUNGER_MAX (reachable)", () => {
    assert.ok(HUNGER_STATES[0].from < HUNGER_MAX);
  });

  it("all ids are unique", () => {
    const ids = HUNGER_STATES.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("every id has a matching hungerEffects entry", () => {
    for (const s of HUNGER_STATES) {
      // hungerEffects works via hungerState → EFFECTS lookup; verify no crash
      const eff = hungerEffects(s.from);
      assert.equal(typeof eff.hpRegen, "number");
      assert.equal(typeof eff.stamRegen, "number");
      assert.equal(typeof eff.bleed, "number");
    }
  });
});

// ──────────────────────────────────────────────────────────── clampHunger

describe("clampHunger", () => {
  it("clamps values above HUNGER_MAX", () => {
    assert.equal(clampHunger(HUNGER_MAX + 50), HUNGER_MAX);
  });

  it("clamps negative values to 0", () => {
    assert.equal(clampHunger(-10), 0);
  });

  it("returns HUNGER_START for non-number inputs", () => {
    for (const bad of [undefined, null, NaN, Infinity, -Infinity, "42", {}, []]) {
      assert.equal(clampHunger(bad), HUNGER_START, `clampHunger(${String(bad)}) should be HUNGER_START`);
    }
  });

  it("passes through valid in-range values unchanged", () => {
    assert.equal(clampHunger(0), 0);
    assert.equal(clampHunger(50), 50);
    assert.equal(clampHunger(HUNGER_MAX), HUNGER_MAX);
  });
});

// ──────────────────────────────────────────────────────── hungerState / hungerName

describe("hungerState & hungerName", () => {
  it("HUNGER_MAX maps to the best state", () => {
    assert.equal(hungerState(HUNGER_MAX), HUNGER_STATES[0].id);
  });

  it("0 maps to the worst state", () => {
    assert.equal(hungerState(0), HUNGER_STATES[HUNGER_STATES.length - 1].id);
  });

  it("each boundary value maps to its own state", () => {
    for (const s of HUNGER_STATES) {
      assert.equal(hungerState(s.from), s.id, `hungerState(${s.from}) should be "${s.id}"`);
    }
  });

  it("hungerName returns a non-empty string for every state", () => {
    for (const s of HUNGER_STATES) {
      const name = hungerName(s.from);
      assert.equal(typeof name, "string");
      assert.ok(name.length > 0);
    }
  });
});

// ──────────────────────────────────────────────────────────── drainHunger

describe("drainHunger", () => {
  it("zero dt returns clamped input (no drain)", () => {
    assert.equal(drainHunger(80, 0), clampHunger(80));
  });

  it("negative dt returns clamped input (no drain)", () => {
    assert.equal(drainHunger(80, -5), clampHunger(80));
  });

  it("is monotonically non-increasing with positive dt", () => {
    const start = 60;
    let prev = drainHunger(start, 1);
    for (let t = 2; t <= 20; t++) {
      const cur = drainHunger(start, t);
      assert.ok(cur <= prev, `drainHunger(${start}, ${t}) should be <= drainHunger(${start}, ${t - 1})`);
      prev = cur;
    }
  });

  it("combat drains faster than peaceful for the same dt", () => {
    const peaceful = drainHunger(80, 60, false);
    const combat = drainHunger(80, 60, true);
    assert.ok(combat < peaceful);
  });

  it("never goes below 0 even with huge dt", () => {
    assert.ok(drainHunger(HUNGER_MAX, 1e9, true) >= 0);
  });

  it("never exceeds HUNGER_MAX", () => {
    // even if input is above max
    assert.ok(drainHunger(HUNGER_MAX + 100, 0) <= HUNGER_MAX);
  });
});

// ──────────────────────────────────────────────────────────── hungerEffects

describe("hungerEffects", () => {
  it("well_fed gives hpRegen > 1 (bonus)", () => {
    const eff = hungerEffects(HUNGER_MAX);
    assert.ok(eff.hpRegen > 1);
  });

  it("starving has zero hpRegen and positive bleed", () => {
    const eff = hungerEffects(0);
    assert.equal(eff.hpRegen, 0);
    assert.ok(eff.bleed > 0);
  });

  it("non-starving states have zero bleed", () => {
    for (const s of HUNGER_STATES) {
      if (s.id === "starving") continue;
      assert.equal(hungerEffects(s.from).bleed, 0, `${s.id} should have 0 bleed`);
    }
  });
});

// ──────────────────────────────────────────────────────────── starveHp

describe("starveHp", () => {
  const maxHp = 100;

  it("does nothing when not starving", () => {
    assert.equal(starveHp(80, maxHp, 50, 10), 80);
  });

  it("bleeds health when starving", () => {
    const after = starveHp(80, maxHp, 0, 10);
    assert.ok(after < 80);
  });

  it("never drops below the floor", () => {
    const floor = Math.ceil(maxHp * STARVE_FLOOR);
    const after = starveHp(floor + 1, maxHp, 0, 1e9);
    assert.ok(after >= floor);
  });

  it("does not raise hp that is already at or below the floor", () => {
    const floor = Math.ceil(maxHp * STARVE_FLOOR);
    assert.equal(starveHp(floor, maxHp, 0, 10), floor);
    assert.equal(starveHp(floor - 5, maxHp, 0, 10), floor - 5);
  });

  it("does nothing with zero or negative dt", () => {
    assert.equal(starveHp(50, maxHp, 0, 0), 50);
    assert.equal(starveHp(50, maxHp, 0, -5), 50);
  });

  it("does nothing when hp is already 0 (dead)", () => {
    assert.equal(starveHp(0, maxHp, 0, 100), 0);
  });
});

// ──────────────────────────────────────────────────────────── FOODS registry

describe("FOODS registry", () => {
  it("every entry has positive nourish and a valid kind", () => {
    const validKinds = new Set(["raw", "gathered", "cooked", "meal"]);
    for (const [id, f] of Object.entries(FOODS)) {
      assert.ok(f.nourish > 0, `${id} nourish should be > 0`);
      assert.ok(validKinds.has(f.kind), `${id} kind "${f.kind}" is not valid`);
    }
  });

  it("foodOf returns the entry for known ids and null for unknown", () => {
    for (const id of Object.keys(FOODS)) {
      assert.deepStrictEqual(foodOf(id), FOODS[id]);
    }
    assert.equal(foodOf("nonexistent_item_xyz"), null);
    assert.equal(foodOf(""), null);
  });

  it("isRawFood is true only for raw/gathered kinds", () => {
    for (const [id, f] of Object.entries(FOODS)) {
      const expected = f.kind === "raw" || f.kind === "gathered";
      assert.equal(isRawFood(id), expected, `isRawFood("${id}") mismatch`);
    }
    assert.equal(isRawFood("nonexistent"), false);
  });
});

// ──────────────────────────────────────────────────────────── planEat

describe("planEat", () => {
  it("rejects unknown items as not_food", () => {
    const r = planEat("unknown_thing", 50, false, false);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "not_food");
  });

  it("rejects eating when already full and food does not heal", () => {
    const r = planEat("mat_meat", HUNGER_MAX, false, false);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "full");
  });

  it("allows eating a healing food when full and hurt", () => {
    // heals=true, hurt=true → should be allowed even at max
    const r = planEat("cons_stew", HUNGER_MAX, true, true);
    assert.equal(r.ok, true);
  });

  it("returns correct nourish delta and clamped hunger", () => {
    const r = planEat("mat_meat", 50, false, false);
    assert.equal(r.ok, true);
    if (r.ok) {
      const expected = clampHunger(50 + FOODS["mat_meat"].nourish);
      assert.equal(r.hunger, expected);
      assert.equal(r.nourish, expected - 50);
    }
  });

  it("hunger after eating never exceeds HUNGER_MAX", () => {
    const r = planEat("cons_home_hearth_feast", 90, false, false);
    assert.equal(r.ok, true);
    if (r.ok) assert.ok(r.hunger <= HUNGER_MAX);
  });
});

// ──────────────────────────────────────────────────────────── readHunger

describe("readHunger", () => {
  it("returns HUNGER_START for undefined/null/NaN", () => {
    assert.equal(readHunger(undefined), HUNGER_START);
    assert.equal(readHunger(null), HUNGER_START);
    assert.equal(readHunger(NaN), HUNGER_START);
  });

  it("clamps out-of-range saved values", () => {
    assert.equal(readHunger(-20), 0);
    assert.equal(readHunger(HUNGER_MAX + 50), HUNGER_MAX);
  });

  it("round-trips a valid value", () => {
    assert.equal(readHunger(42), 42);
  });
});
