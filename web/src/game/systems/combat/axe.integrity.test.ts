import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  AXE,
  TEMPO,
  SWORD_REF,
  CLEAVE_PIERCE,
  guardFactor,
  axeAttack,
  axeDuration,
  axeLightDps,
  swordLightDps,
  axeHeavyDps,
  swordHeavyDps,
} from "./axe.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const isFinitePositive = (v: unknown, label: string) => {
  assert.equal(typeof v, "number", `${label} should be a number`);
  assert.ok(Number.isFinite(v as number), `${label} should be finite`);
  assert.ok((v as number) > 0, `${label} should be positive`);
};

// ---------------------------------------------------------------------------
// Exported constants – sanity
// ---------------------------------------------------------------------------

describe("CLEAVE_PIERCE", () => {
  it("is a finite number in (0, 1]", () => {
    isFinitePositive(CLEAVE_PIERCE, "CLEAVE_PIERCE");
    assert.ok(CLEAVE_PIERCE <= 1, "CLEAVE_PIERCE should be at most 1");
  });

  it("equals 0.4", () => {
    assert.equal(CLEAVE_PIERCE, 0.4);
  });
});

// ---------------------------------------------------------------------------
// AXE moveset shape & values
// ---------------------------------------------------------------------------

describe("AXE moveset", () => {
  it("has exactly 3 light attacks", () => {
    assert.ok(Array.isArray(AXE.light), "light should be an array");
    assert.equal(AXE.light.length, 3);
  });

  it("has a heavy attack object", () => {
    assert.equal(typeof AXE.heavy, "object");
    assert.ok(AXE.heavy !== null);
  });

  it("special is 'cleave'", () => {
    assert.equal(AXE.special, "cleave");
  });

  it("every light attack has the expected keys with finite positive values", () => {
    for (let i = 0; i < AXE.light.length; i++) {
      const a = AXE.light[i];
      const tag = `light[${i}]`;
      assert.equal(typeof a.clip, "string", `${tag}.clip`);
      isFinitePositive(a.stamina, `${tag}.stamina`);
      isFinitePositive(a.dmgMul, `${tag}.dmgMul`);
      isFinitePositive(a.poise, `${tag}.poise`);
      isFinitePositive(a.reach, `${tag}.reach`);
      isFinitePositive(a.arc, `${tag}.arc`);
    }
  });

  it("heavy attack has the expected keys with finite positive values", () => {
    const h = AXE.heavy;
    assert.equal(typeof h.clip, "string");
    isFinitePositive(h.stamina, "heavy.stamina");
    isFinitePositive(h.dmgMul, "heavy.dmgMul");
    isFinitePositive(h.poise, "heavy.poise");
    isFinitePositive(h.reach, "heavy.reach");
    isFinitePositive(h.arc, "heavy.arc");
  });

  it("light clip names are light1, light2, light3", () => {
    assert.deepEqual(
      AXE.light.map((a) => a.clip),
      ["light1", "light2", "light3"],
    );
  });

  it("heavy clip name is 'heavy'", () => {
    assert.equal(AXE.heavy.clip, "heavy");
  });

  it("third light hit has the highest dmgMul in the chain", () => {
    assert.ok(AXE.light[2].dmgMul > AXE.light[0].dmgMul);
    assert.ok(AXE.light[2].dmgMul > AXE.light[1].dmgMul);
  });

  it("third light hit has the highest poise in the chain", () => {
    assert.ok(AXE.light[2].poise >= AXE.light[0].poise);
    assert.ok(AXE.light[2].poise >= AXE.light[1].poise);
  });

  it("heavy poise exceeds every light poise", () => {
    for (const a of AXE.light) {
      assert.ok(AXE.heavy.poise > a.poise, "heavy poise should exceed light poise");
    }
  });

  it("heavy arc is wider than every light arc", () => {
    for (const a of AXE.light) {
      assert.ok(AXE.heavy.arc! > a.arc!, "heavy arc should exceed light arc");
    }
  });

  it("heavy reach >= every light reach", () => {
    for (const a of AXE.light) {
      assert.ok(AXE.heavy.reach >= a.reach);
    }
  });
});

// ---------------------------------------------------------------------------
// TEMPO – sanity & ordering
// ---------------------------------------------------------------------------

describe("TEMPO", () => {
  it("light is a 3-tuple of finite positive numbers", () => {
    assert.ok(Array.isArray(TEMPO.light));
    assert.equal(TEMPO.light.length, 3);
    for (let i = 0; i < 3; i++) isFinitePositive(TEMPO.light[i], `TEMPO.light[${i}]`);
  });

  it("heavy is finite and positive", () => {
    isFinitePositive(TEMPO.heavy, "TEMPO.heavy");
  });

  it("gap is finite and positive", () => {
    isFinitePositive(TEMPO.gap, "TEMPO.gap");
  });

  it("third light is the slowest in the chain", () => {
    assert.ok(TEMPO.light[2] >= TEMPO.light[0]);
    assert.ok(TEMPO.light[2] >= TEMPO.light[1]);
  });

  it("heavy is slower than any single light", () => {
    for (const t of TEMPO.light) {
      assert.ok(TEMPO.heavy >= t, "heavy duration should be >= each light duration");
    }
  });
});

// ---------------------------------------------------------------------------
// SWORD_REF – sanity
// ---------------------------------------------------------------------------

describe("SWORD_REF", () => {
  it("light is a 3-element array with dmgMul and dur", () => {
    assert.ok(Array.isArray(SWORD_REF.light));
    assert.equal(SWORD_REF.light.length, 3);
    for (let i = 0; i < 3; i++) {
      isFinitePositive(SWORD_REF.light[i].dmgMul, `SWORD_REF.light[${i}].dmgMul`);
      isFinitePositive(SWORD_REF.light[i].dur, `SWORD_REF.light[${i}].dur`);
    }
  });

  it("heavy has dmgMul and dur", () => {
    isFinitePositive(SWORD_REF.heavy.dmgMul, "SWORD_REF.heavy.dmgMul");
    isFinitePositive(SWORD_REF.heavy.dur, "SWORD_REF.heavy.dur");
  });

  it("gap is finite and positive", () => {
    isFinitePositive(SWORD_REF.gap, "SWORD_REF.gap");
  });

  it("third light has the highest dmgMul", () => {
    assert.ok(SWORD_REF.light[2].dmgMul >= SWORD_REF.light[0].dmgMul);
    assert.ok(SWORD_REF.light[2].dmgMul >= SWORD_REF.light[1].dmgMul);
  });
});

// ---------------------------------------------------------------------------
// guardFactor – pure function
// ---------------------------------------------------------------------------

describe("guardFactor", () => {
  it("no guard (front=1) always returns 1 regardless of pierce", () => {
    assert.equal(guardFactor(1, 0), 1);
    assert.equal(guardFactor(1, 0.5), 1);
    assert.equal(guardFactor(1, 1), 1);
  });

  it("full guard (front=0) with no pierce returns 0", () => {
    assert.equal(guardFactor(0, 0), 0);
  });

  it("full guard with pierce returns the pierce value (clamped to [0,1])", () => {
    assert.equal(guardFactor(0, 0.4), 0.4);
    assert.equal(guardFactor(0, 1), 1);
  });

  it("default pierce is 0", () => {
    assert.equal(guardFactor(0.3), 0.3);
    assert.equal(guardFactor(0.5), 0.5);
  });

  it("pierce is clamped to [0, 1]", () => {
    // negative pierce treated as 0
    assert.equal(guardFactor(0, -1), 0);
    // pierce > 1 treated as 1
    assert.equal(guardFactor(0, 5), 1);
  });

  it("result is monotonically non-decreasing in pierce", () => {
    const front = 0.25;
    let prev = guardFactor(front, 0);
    for (let p = 0.1; p <= 1.0; p += 0.1) {
      const cur = guardFactor(front, p);
      assert.ok(cur >= prev, `guardFactor(${front}, ${p}) should be >= previous`);
      prev = cur;
    }
  });

  it("result is monotonically non-decreasing in front", () => {
    const pierce = 0.4;
    let prev = guardFactor(0, pierce);
    for (let f = 0.1; f <= 1.0; f += 0.1) {
      const cur = guardFactor(f, pierce);
      assert.ok(cur >= prev, `guardFactor(${f}, ${pierce}) should be >= previous`);
      prev = cur;
    }
  });

  it("with CLEAVE_PIERCE, a 50% guard lets more through than without pierce", () => {
    const noPierce = guardFactor(0.5, 0);
    const withCleave = guardFactor(0.5, CLEAVE_PIERCE);
    assert.ok(withCleave > noPierce);
  });

  it("returns a finite number for typical inputs", () => {
    const val = guardFactor(0.3, 0.4);
    assert.ok(Number.isFinite(val));
    assert.ok(val >= 0 && val <= 1);
  });
});

// ---------------------------------------------------------------------------
// axeAttack – lookup helper
// ---------------------------------------------------------------------------

describe("axeAttack", () => {
  it("returns the matching light attack for light1..light3", () => {
    assert.deepEqual(axeAttack("light1"), AXE.light[0]);
    assert.deepEqual(axeAttack("light2"), AXE.light[1]);
    assert.deepEqual(axeAttack("light3"), AXE.light[2]);
  });

  it("returns the heavy attack for 'heavy'", () => {
    assert.deepEqual(axeAttack("heavy"), AXE.heavy);
  });
});

// ---------------------------------------------------------------------------
// axeDuration – lookup helper
// ---------------------------------------------------------------------------

describe("axeDuration", () => {
  it("returns the matching TEMPO.light value for light slots", () => {
    assert.equal(axeDuration("light1"), TEMPO.light[0]);
    assert.equal(axeDuration("light2"), TEMPO.light[1]);
    assert.equal(axeDuration("light3"), TEMPO.light[2]);
  });

  it("returns TEMPO.heavy for 'heavy'", () => {
    assert.equal(axeDuration("heavy"), TEMPO.heavy);
  });
});

// ---------------------------------------------------------------------------
// DPS functions – sanity & ordering
// ---------------------------------------------------------------------------

const testWeapon = { damage: 100, stamLight: 20, stamHeavy: 40 };

describe("axeLightDps", () => {
  it("returns finite positive dps and stamPerSec", () => {
    const r = axeLightDps(testWeapon);
    isFinitePositive(r.dps, "dps");
    isFinitePositive(r.stamPerSec, "stamPerSec");
  });

  it("dps scales with weapon damage", () => {
    const low = axeLightDps({ ...testWeapon, damage: 50 });
    const high = axeLightDps({ ...testWeapon, damage: 200 });
    assert.ok(high.dps > low.dps);
  });
});

describe("swordLightDps", () => {
  it("returns finite positive dps and stamPerSec", () => {
    const r = swordLightDps(testWeapon);
    isFinitePositive(r.dps, "dps");
    isFinitePositive(r.stamPerSec, "stamPerSec");
  });

  it("dps scales with weapon damage", () => {
    const low = swordLightDps({ ...testWeapon, damage: 50 });
    const high = swordLightDps({ ...testWeapon, damage: 200 });
    assert.ok(high.dps > low.dps);
  });
});

describe("axeHeavyDps", () => {
  it("returns a finite positive number", () => {
    isFinitePositive(axeHeavyDps(testWeapon), "axeHeavyDps");
  });

  it("scales with weapon damage", () => {
    assert.ok(axeHeavyDps({ ...testWeapon, damage: 200 }) > axeHeavyDps({ ...testWeapon, damage: 50 }));
  });
});

describe("swordHeavyDps", () => {
  it("returns a finite positive number", () => {
    isFinitePositive(swordHeavyDps(testWeapon), "swordHeavyDps");
  });

  it("scales with weapon damage", () => {
    assert.ok(swordHeavyDps({ ...testWeapon, damage: 200 }) > swordHeavyDps({ ...testWeapon, damage: 50 }));
  });
});

describe("axe vs sword DPS parity (±12% design target)", () => {
  it("axe light DPS is 0.7-0.9x sword light DPS (slower, cleave trade-off) for the same weapon", () => {
    const axe = axeLightDps(testWeapon).dps;
    const sword = swordLightDps(testWeapon).dps;
    const ratio = axe / sword;
    assert.ok(ratio > 0.7, `ratio ${ratio} too low`);
    assert.ok(ratio < 0.9, `ratio ${ratio} too high`);
  });

  it("axe heavy DPS is 0.7-0.9x sword heavy DPS for the same weapon", () => {
    const axe = axeHeavyDps(testWeapon);
    const sword = swordHeavyDps(testWeapon);
    const ratio = axe / sword;
    assert.ok(ratio > 0.7, `ratio ${ratio} too low`);
    assert.ok(ratio < 0.9, `ratio ${ratio} too high`);
  });
});

describe("DPS with zero-ish edge cases", () => {
  it("weapon with damage=1 still produces finite positive DPS", () => {
    const w = { damage: 1, stamLight: 1, stamHeavy: 1 };
    isFinitePositive(axeLightDps(w).dps, "axeLightDps(1)");
    isFinitePositive(swordLightDps(w).dps, "swordLightDps(1)");
    isFinitePositive(axeHeavyDps(w), "axeHeavyDps(1)");
    isFinitePositive(swordHeavyDps(w), "swordHeavyDps(1)");
  });
});
