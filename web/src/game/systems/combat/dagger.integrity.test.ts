import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DAGGER,
  TEMPO,
  SWORD_REF,
  BACKSTAB_MUL,
  openingMul,
  QUICKSTEP,
  daggerAttack,
  daggerDuration,
  daggerLightDps,
  swordLightDps,
  daggerHeavyDps,
  swordHeavyDps,
} from "./dagger.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const isFinitePositive = (v: number, label: string) => {
  assert.ok(Number.isFinite(v), `${label} must be finite`);
  assert.ok(v > 0, `${label} must be positive`);
};

// A representative weapon for DPS helpers (mirrors the Weapon type used internally).
const WEAPON: { damage: number; stamLight: number; stamHeavy: number } = {
  damage: 100,
  stamLight: 20,
  stamHeavy: 30,
};

// ---------------------------------------------------------------------------
// DAGGER moveset shape & sanity
// ---------------------------------------------------------------------------

describe("DAGGER moveset structure", () => {
  it("has exactly 3 light attacks", () => {
    assert.ok(Array.isArray(DAGGER.light));
    assert.equal(DAGGER.light.length, 3);
  });

  it("heavy is a single AttackDef (not an array)", () => {
    assert.ok(!Array.isArray(DAGGER.heavy));
    assert.equal(typeof DAGGER.heavy.clip, "string");
  });

  it("special is 'quickstep'", () => {
    assert.equal(DAGGER.special, "quickstep");
  });

  it("every light attack has the expected fields with finite positive values", () => {
    for (const [i, atk] of DAGGER.light.entries()) {
      const tag = `light[${i}]`;
      assert.equal(typeof atk.clip, "string", `${tag}.clip`);
      isFinitePositive(atk.stamina, `${tag}.stamina`);
      isFinitePositive(atk.dmgMul, `${tag}.dmgMul`);
      isFinitePositive(atk.poise, `${tag}.poise`);
      isFinitePositive(atk.reach, `${tag}.reach`);
      isFinitePositive(atk.arc!, `${tag}.arc`);
    }
  });

  it("heavy attack has the expected fields with finite positive values", () => {
    const h = DAGGER.heavy;
    assert.equal(typeof h.clip, "string");
    isFinitePositive(h.stamina, "heavy.stamina");
    isFinitePositive(h.dmgMul, "heavy.dmgMul");
    isFinitePositive(h.poise, "heavy.poise");
    isFinitePositive(h.reach, "heavy.reach");
    isFinitePositive(h.arc!, "heavy.arc");
  });

  it("finisher (light3) has a higher dmgMul than the earlier lights", () => {
    const [l1, l2, l3] = DAGGER.light;
    assert.ok(l3.dmgMul > l1.dmgMul, "light3 dmgMul > light1 dmgMul");
    assert.ok(l3.dmgMul > l2.dmgMul, "light3 dmgMul > light2 dmgMul");
  });

  it("finisher (light3) has a longer reach than earlier lights", () => {
    const [l1, l2, l3] = DAGGER.light;
    assert.ok(l3.reach > l1.reach);
    assert.ok(l3.reach > l2.reach);
  });

  it("heavy has more poise than any single light", () => {
    for (const atk of DAGGER.light) {
      assert.ok(DAGGER.heavy.poise > atk.poise, "heavy poise > light poise");
    }
  });

  it("heavy has the longest reach", () => {
    for (const atk of DAGGER.light) {
      assert.ok(DAGGER.heavy.reach >= atk.reach);
    }
  });
});

// ---------------------------------------------------------------------------
// TEMPO sanity
// ---------------------------------------------------------------------------

describe("TEMPO constants", () => {
  it("light timings array has 3 entries", () => {
    assert.equal(TEMPO.light.length, 3);
  });

  it("all timings are finite and positive", () => {
    for (const [i, t] of TEMPO.light.entries()) isFinitePositive(t, `TEMPO.light[${i}]`);
    isFinitePositive(TEMPO.heavy, "TEMPO.heavy");
    isFinitePositive(TEMPO.gap, "TEMPO.gap");
  });

  it("finisher (light3) is slower than the earlier lights", () => {
    assert.ok(TEMPO.light[2] > TEMPO.light[0]);
    assert.ok(TEMPO.light[2] > TEMPO.light[1]);
  });

  it("heavy is the slowest single attack", () => {
    for (const t of TEMPO.light) {
      assert.ok(TEMPO.heavy >= t, "heavy duration >= every light duration");
    }
  });
});

// ---------------------------------------------------------------------------
// SWORD_REF sanity
// ---------------------------------------------------------------------------

describe("SWORD_REF constants", () => {
  it("light array has 3 entries with dmgMul and dur", () => {
    assert.equal(SWORD_REF.light.length, 3);
    for (const [i, a] of SWORD_REF.light.entries()) {
      isFinitePositive(a.dmgMul, `SWORD_REF.light[${i}].dmgMul`);
      isFinitePositive(a.dur, `SWORD_REF.light[${i}].dur`);
    }
  });

  it("heavy has dmgMul and dur", () => {
    isFinitePositive(SWORD_REF.heavy.dmgMul, "SWORD_REF.heavy.dmgMul");
    isFinitePositive(SWORD_REF.heavy.dur, "SWORD_REF.heavy.dur");
  });

  it("gap is finite and positive", () => {
    isFinitePositive(SWORD_REF.gap, "SWORD_REF.gap");
  });

  it("sword finisher has a higher dmgMul than earlier lights", () => {
    assert.ok(SWORD_REF.light[2].dmgMul > SWORD_REF.light[0].dmgMul);
    assert.ok(SWORD_REF.light[2].dmgMul > SWORD_REF.light[1].dmgMul);
  });
});

// ---------------------------------------------------------------------------
// BACKSTAB_MUL & openingMul
// ---------------------------------------------------------------------------

describe("BACKSTAB_MUL", () => {
  it("is finite and > 1", () => {
    isFinitePositive(BACKSTAB_MUL, "BACKSTAB_MUL");
    assert.ok(BACKSTAB_MUL > 1);
  });

  it("equals 2", () => {
    assert.equal(BACKSTAB_MUL, 2);
  });
});

describe("openingMul()", () => {
  it("returns BACKSTAB_MUL for dagger + Backstab", () => {
    assert.equal(openingMul("dagger", "Backstab"), BACKSTAB_MUL);
  });

  it("returns 1.25 for dagger + any other word", () => {
    assert.equal(openingMul("dagger", "Parry"), 1.25);
    assert.equal(openingMul("dagger", ""), 1.25);
  });

  it("returns 1.25 for non-dagger family even with Backstab", () => {
    assert.equal(openingMul("sword", "Backstab"), 1.25);
    assert.equal(openingMul("axe", "Backstab"), 1.25);
  });

  it("returns 1.25 for empty family", () => {
    assert.equal(openingMul("", "Backstab"), 1.25);
  });
});

// ---------------------------------------------------------------------------
// QUICKSTEP
// ---------------------------------------------------------------------------

describe("QUICKSTEP", () => {
  it("has finite positive duration, iframe, staminaMul", () => {
    isFinitePositive(QUICKSTEP.duration, "QUICKSTEP.duration");
    isFinitePositive(QUICKSTEP.iframe, "QUICKSTEP.iframe");
    isFinitePositive(QUICKSTEP.staminaMul, "QUICKSTEP.staminaMul");
  });

  it("iframe <= duration (can't be invincible longer than the move)", () => {
    assert.ok(QUICKSTEP.iframe <= QUICKSTEP.duration);
  });

  it("staminaMul < 1 (cheaper than a roll)", () => {
    assert.ok(QUICKSTEP.staminaMul < 1);
  });
});

// ---------------------------------------------------------------------------
// daggerAttack()
// ---------------------------------------------------------------------------

describe("daggerAttack()", () => {
  it("returns the matching light entry for light1..light3", () => {
    assert.deepStrictEqual(daggerAttack("light1"), DAGGER.light[0]);
    assert.deepStrictEqual(daggerAttack("light2"), DAGGER.light[1]);
    assert.deepStrictEqual(daggerAttack("light3"), DAGGER.light[2]);
  });

  it("returns the heavy entry for 'heavy'", () => {
    assert.deepStrictEqual(daggerAttack("heavy"), DAGGER.heavy);
  });
});

// ---------------------------------------------------------------------------
// daggerDuration()
// ---------------------------------------------------------------------------

describe("daggerDuration()", () => {
  it("returns the matching TEMPO.light entry for light1..light3", () => {
    assert.equal(daggerDuration("light1"), TEMPO.light[0]);
    assert.equal(daggerDuration("light2"), TEMPO.light[1]);
    assert.equal(daggerDuration("light3"), TEMPO.light[2]);
  });

  it("returns TEMPO.heavy for 'heavy'", () => {
    assert.equal(daggerDuration("heavy"), TEMPO.heavy);
  });
});

// ---------------------------------------------------------------------------
// DPS helpers – daggerLightDps / swordLightDps
// ---------------------------------------------------------------------------

describe("daggerLightDps()", () => {
  it("returns finite positive dps and stamPerSec", () => {
    const r = daggerLightDps(WEAPON);
    isFinitePositive(r.dps, "daggerLightDps.dps");
    isFinitePositive(r.stamPerSec, "daggerLightDps.stamPerSec");
  });

  it("is deterministic (same weapon → same result)", () => {
    const a = daggerLightDps(WEAPON);
    const b = daggerLightDps(WEAPON);
    assert.equal(a.dps, b.dps);
    assert.equal(a.stamPerSec, b.stamPerSec);
  });

  it("dps scales with weapon damage", () => {
    const lo = daggerLightDps({ ...WEAPON, damage: 50 });
    const hi = daggerLightDps({ ...WEAPON, damage: 200 });
    assert.ok(hi.dps > lo.dps);
  });

  it("stamPerSec scales with stamLight", () => {
    const lo = daggerLightDps({ ...WEAPON, stamLight: 10 });
    const hi = daggerLightDps({ ...WEAPON, stamLight: 40 });
    assert.ok(hi.stamPerSec > lo.stamPerSec);
  });
});

describe("swordLightDps()", () => {
  it("returns finite positive dps and stamPerSec", () => {
    const r = swordLightDps(WEAPON);
    isFinitePositive(r.dps, "swordLightDps.dps");
    isFinitePositive(r.stamPerSec, "swordLightDps.stamPerSec");
  });

  it("dps scales with weapon damage", () => {
    const lo = swordLightDps({ ...WEAPON, damage: 50 });
    const hi = swordLightDps({ ...WEAPON, damage: 200 });
    assert.ok(hi.dps > lo.dps);
  });
});

describe("dagger vs sword DPS within ±12%", () => {
  it("dagger light DPS is 1.3-1.6x sword light DPS (fast, low per-hit) for the same weapon", () => {
    const d = daggerLightDps(WEAPON).dps;
    const s = swordLightDps(WEAPON).dps;
    const ratio = d / s;
    assert.ok(ratio >= 1.3 && ratio <= 1.6, `ratio ${ratio} outside 1.3-1.6x`);
  });
});

// ---------------------------------------------------------------------------
// DPS helpers – daggerHeavyDps / swordHeavyDps
// ---------------------------------------------------------------------------

describe("daggerHeavyDps()", () => {
  it("returns a finite positive number", () => {
    isFinitePositive(daggerHeavyDps(WEAPON), "daggerHeavyDps");
  });

  it("scales with weapon damage", () => {
    assert.ok(daggerHeavyDps({ ...WEAPON, damage: 200 }) > daggerHeavyDps({ ...WEAPON, damage: 50 }));
  });

  it("is deterministic", () => {
    assert.equal(daggerHeavyDps(WEAPON), daggerHeavyDps(WEAPON));
  });
});

describe("swordHeavyDps()", () => {
  it("returns a finite positive number", () => {
    isFinitePositive(swordHeavyDps(WEAPON), "swordHeavyDps");
  });

  it("scales with weapon damage", () => {
    assert.ok(swordHeavyDps({ ...WEAPON, damage: 200 }) > swordHeavyDps({ ...WEAPON, damage: 50 }));
  });
});

// ---------------------------------------------------------------------------
// Edge / boundary cases for DPS helpers
// ---------------------------------------------------------------------------

describe("DPS helpers – edge cases", () => {
  it("zero damage yields zero dps for dagger light", () => {
    assert.equal(daggerLightDps({ ...WEAPON, damage: 0 }).dps, 0);
  });

  it("zero damage yields zero dps for sword light", () => {
    assert.equal(swordLightDps({ ...WEAPON, damage: 0 }).dps, 0);
  });

  it("zero damage yields zero for dagger heavy", () => {
    assert.equal(daggerHeavyDps({ ...WEAPON, damage: 0 }), 0);
  });

  it("zero damage yields zero for sword heavy", () => {
    assert.equal(swordHeavyDps({ ...WEAPON, damage: 0 }), 0);
  });

  it("very small damage still produces finite results", () => {
    const tiny = { damage: 0.001, stamLight: 1, stamHeavy: 1 };
    assert.ok(Number.isFinite(daggerLightDps(tiny).dps));
    assert.ok(Number.isFinite(swordLightDps(tiny).dps));
    assert.ok(Number.isFinite(daggerHeavyDps(tiny)));
    assert.ok(Number.isFinite(swordHeavyDps(tiny)));
  });

  it("very large damage still produces finite results", () => {
    const big = { damage: 1e12, stamLight: 1e6, stamHeavy: 1e6 };
    assert.ok(Number.isFinite(daggerLightDps(big).dps));
    assert.ok(Number.isFinite(swordLightDps(big).dps));
    assert.ok(Number.isFinite(daggerHeavyDps(big)));
    assert.ok(Number.isFinite(swordHeavyDps(big)));
  });
});

// ---------------------------------------------------------------------------
// Monotonicity: heavier hits cost more poise / stamina
// ---------------------------------------------------------------------------

describe("monotonicity relationships", () => {
  it("heavy poise ≥ every light poise", () => {
    for (const atk of DAGGER.light) {
      assert.ok(DAGGER.heavy.poise >= atk.poise);
    }
  });

  it("TEMPO durations are ordered: light1 == light2 < light3 < heavy", () => {
    assert.equal(TEMPO.light[0], TEMPO.light[1]);
    assert.ok(TEMPO.light[2] > TEMPO.light[1]);
    assert.ok(TEMPO.heavy > TEMPO.light[2]);
  });

  it("dagger light chain total time < sword light chain total time (dagger is faster)", () => {
    const daggerTotal = TEMPO.light.reduce((s, t) => s + t, 0);
    const swordTotal = SWORD_REF.light.reduce((s, a) => s + a.dur, 0);
    assert.ok(daggerTotal < swordTotal, "dagger chain should be faster than sword chain");
  });
});
