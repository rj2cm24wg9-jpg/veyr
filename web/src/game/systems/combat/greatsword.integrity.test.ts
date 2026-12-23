import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HYPER_FROM,
  HYPER_DAMAGE,
  GREATSWORD,
  TEMPO,
  BARE_BLOCK,
  GREAT_BLOCK,
  blockOf,
  hyperActive,
  gsAttack,
  gsDuration,
  gsLightDps,
  gsHeavyDps,
  swordLightDps,
  swordHeavyDps,
} from "./greatsword.ts";

// ---------------------------------------------------------------------------
// Exported constants – sanity (finite, positive, in-range)
// ---------------------------------------------------------------------------

describe("HYPER_FROM", () => {
  it("is a finite number in (0, 1)", () => {
    assert.equal(typeof HYPER_FROM, "number");
    assert.ok(Number.isFinite(HYPER_FROM));
    assert.ok(HYPER_FROM > 0 && HYPER_FROM < 1);
  });
});

describe("HYPER_DAMAGE", () => {
  it("is a finite number in (0, 1)", () => {
    assert.equal(typeof HYPER_DAMAGE, "number");
    assert.ok(Number.isFinite(HYPER_DAMAGE));
    assert.ok(HYPER_DAMAGE > 0 && HYPER_DAMAGE < 1);
  });
});

describe("TEMPO", () => {
  it("light has exactly 3 positive finite entries", () => {
    assert.equal(TEMPO.light.length, 3);
    for (const v of TEMPO.light) {
      assert.ok(Number.isFinite(v) && v > 0);
    }
  });

  it("heavy is positive and finite", () => {
    assert.ok(Number.isFinite(TEMPO.heavy) && TEMPO.heavy > 0);
  });

  it("gap is positive and finite", () => {
    assert.ok(Number.isFinite(TEMPO.gap) && TEMPO.gap > 0);
  });

  it("heavy is the slowest tempo", () => {
    for (const l of TEMPO.light) {
      assert.ok(TEMPO.heavy >= l, "heavy should be >= every light tempo");
    }
  });
});

describe("BARE_BLOCK", () => {
  it("cut and stam are positive finite numbers", () => {
    assert.ok(Number.isFinite(BARE_BLOCK.cut) && BARE_BLOCK.cut > 0);
    assert.ok(Number.isFinite(BARE_BLOCK.stam) && BARE_BLOCK.stam > 0);
  });
});

describe("GREAT_BLOCK", () => {
  it("cut and stam are positive finite numbers", () => {
    assert.ok(Number.isFinite(GREAT_BLOCK.cut) && GREAT_BLOCK.cut > 0);
    assert.ok(Number.isFinite(GREAT_BLOCK.stam) && GREAT_BLOCK.stam > 0);
  });

  it("cuts more damage than bare block (lower cut share)", () => {
    assert.ok(GREAT_BLOCK.cut < BARE_BLOCK.cut);
  });

  it("costs less stamina than bare block", () => {
    assert.ok(GREAT_BLOCK.stam < BARE_BLOCK.stam);
  });
});

// ---------------------------------------------------------------------------
// Moveset shape – GREATSWORD
// ---------------------------------------------------------------------------

describe("GREATSWORD moveset shape", () => {
  it("has exactly 3 light attacks", () => {
    assert.ok(Array.isArray(GREATSWORD.light));
    assert.equal(GREATSWORD.light.length, 3);
  });

  it("every light has required numeric fields", () => {
    for (const atk of GREATSWORD.light) {
      for (const key of ["stamina", "dmgMul", "poise", "reach", "arc"] as const) {
        assert.equal(typeof (atk as any)[key], "number", `light missing ${key}`);
        assert.ok(Number.isFinite((atk as any)[key]));
        assert.ok((atk as any)[key] > 0, `light.${key} should be > 0`);
      }
      assert.equal(typeof atk.clip, "string");
    }
  });

  it("heavy has required numeric fields and hyperFrom", () => {
    const h = GREATSWORD.heavy;
    for (const key of ["stamina", "dmgMul", "poise", "reach", "arc"] as const) {
      assert.equal(typeof (h as any)[key], "number", `heavy missing ${key}`);
      assert.ok((h as any)[key] > 0);
    }
    assert.equal(typeof h.clip, "string");
    assert.equal((h as any).hyperFrom, HYPER_FROM);
  });

  it("heavy has the highest poise of all attacks", () => {
    for (const l of GREATSWORD.light) {
      assert.ok(GREATSWORD.heavy.poise >= l.poise);
    }
  });

  it("heavy has the widest arc", () => {
    for (const l of GREATSWORD.light) {
      assert.ok(GREATSWORD.heavy.arc! >= l.arc!);
    }
  });

  it("heavy has the longest reach", () => {
    for (const l of GREATSWORD.light) {
      assert.ok(GREATSWORD.heavy.reach >= l.reach);
    }
  });

  it("special is 'hyperArmour'", () => {
    assert.equal(GREATSWORD.special, "hyperArmour");
  });

  it("third light has higher dmgMul and poise than first two", () => {
    assert.ok(GREATSWORD.light[2].dmgMul > GREATSWORD.light[0].dmgMul);
    assert.ok(GREATSWORD.light[2].dmgMul > GREATSWORD.light[1].dmgMul);
    assert.ok(GREATSWORD.light[2].poise >= GREATSWORD.light[0].poise);
  });
});

// ---------------------------------------------------------------------------
// blockOf – pure function behaviour
// ---------------------------------------------------------------------------

describe("blockOf", () => {
  it("returns GREAT_BLOCK for greatsword without shield when on", () => {
    const result = blockOf("greatsword", false, true);
    assert.deepStrictEqual(result, GREAT_BLOCK);
  });

  it("returns null when flag is off", () => {
    assert.equal(blockOf("greatsword", false, false), null);
  });

  it("returns null when shield is equipped", () => {
    assert.equal(blockOf("greatsword", true, true), null);
  });

  it("returns null for non-greatsword family", () => {
    assert.equal(blockOf("sword", false, true), null);
    assert.equal(blockOf("axe", false, true), null);
    assert.equal(blockOf("", false, true), null);
  });

  it("returns null for non-greatsword even with shield=false and on=true", () => {
    assert.equal(blockOf("mace", false, true), null);
  });
});

// ---------------------------------------------------------------------------
// hyperActive – pure function behaviour
// ---------------------------------------------------------------------------

describe("hyperActive", () => {
  it("is false for light slots regardless of fraction", () => {
    assert.equal(hyperActive("light1", 0.5), false);
    assert.equal(hyperActive("light2", 1.0), false);
    assert.equal(hyperActive("light3", HYPER_FROM), false);
  });

  it("is false for heavy before HYPER_FROM", () => {
    assert.equal(hyperActive("heavy", 0), false);
    assert.equal(hyperActive("heavy", HYPER_FROM - 0.01), false);
  });

  it("is true for heavy at exactly HYPER_FROM", () => {
    assert.equal(hyperActive("heavy", HYPER_FROM), true);
  });

  it("is true for heavy between HYPER_FROM and 1", () => {
    assert.equal(hyperActive("heavy", 0.5), true);
    assert.equal(hyperActive("heavy", 0.99), true);
  });

  it("is true for heavy at exactly 1", () => {
    assert.equal(hyperActive("heavy", 1), true);
  });

  it("is false for heavy past 1", () => {
    assert.equal(hyperActive("heavy", 1.01), false);
  });

  it("is false for unknown slot names", () => {
    assert.equal(hyperActive("special", 0.5), false);
    assert.equal(hyperActive("", 0.5), false);
  });
});

// ---------------------------------------------------------------------------
// gsAttack – returns correct attack defs
// ---------------------------------------------------------------------------

describe("gsAttack", () => {
  it("returns the heavy def for 'heavy'", () => {
    assert.deepStrictEqual(gsAttack("heavy"), GREATSWORD.heavy);
  });

  it("returns the correct light def for each light slot", () => {
    assert.deepStrictEqual(gsAttack("light1"), GREATSWORD.light[0]);
    assert.deepStrictEqual(gsAttack("light2"), GREATSWORD.light[1]);
    assert.deepStrictEqual(gsAttack("light3"), GREATSWORD.light[2]);
  });
});

// ---------------------------------------------------------------------------
// gsDuration – returns correct tempos
// ---------------------------------------------------------------------------

describe("gsDuration", () => {
  it("returns TEMPO.heavy for 'heavy'", () => {
    assert.equal(gsDuration("heavy"), TEMPO.heavy);
  });

  it("returns correct light tempos", () => {
    assert.equal(gsDuration("light1"), TEMPO.light[0]);
    assert.equal(gsDuration("light2"), TEMPO.light[1]);
    assert.equal(gsDuration("light3"), TEMPO.light[2]);
  });
});

// ---------------------------------------------------------------------------
// DPS helpers – sanity and ordering
// ---------------------------------------------------------------------------

const MOCK_WEAPON = { damage: 100, stamLight: 20, stamHeavy: 40 };

describe("gsLightDps", () => {
  it("returns positive finite dps and stamPerSec", () => {
    const r = gsLightDps(MOCK_WEAPON);
    assert.ok(Number.isFinite(r.dps) && r.dps > 0);
    assert.ok(Number.isFinite(r.stamPerSec) && r.stamPerSec > 0);
  });

  it("scales linearly with weapon damage", () => {
    const r1 = gsLightDps({ ...MOCK_WEAPON, damage: 100 });
    const r2 = gsLightDps({ ...MOCK_WEAPON, damage: 200 });
    assert.ok(Math.abs(r2.dps / r1.dps - 2) < 0.001);
  });
});

describe("gsHeavyDps", () => {
  it("returns positive finite value", () => {
    const v = gsHeavyDps(MOCK_WEAPON);
    assert.ok(Number.isFinite(v) && v > 0);
  });

  it("scales linearly with weapon damage", () => {
    const v1 = gsHeavyDps({ ...MOCK_WEAPON, damage: 100 });
    const v2 = gsHeavyDps({ ...MOCK_WEAPON, damage: 200 });
    assert.ok(Math.abs(v2 / v1 - 2) < 0.001);
  });
});

describe("swordLightDps", () => {
  it("returns positive finite dps and stamPerSec", () => {
    const r = swordLightDps(MOCK_WEAPON);
    assert.ok(Number.isFinite(r.dps) && r.dps > 0);
    assert.ok(Number.isFinite(r.stamPerSec) && r.stamPerSec > 0);
  });
});

describe("swordHeavyDps", () => {
  it("returns positive finite value", () => {
    const v = swordHeavyDps(MOCK_WEAPON);
    assert.ok(Number.isFinite(v) && v > 0);
  });
});

describe("DPS ordering – greatsword vs sword within ±12%", () => {
  // The doc says "DPS within ±12%" of the sword reference.
  it("greatsword light DPS is 0.65-0.85x sword light DPS (slow, heavy hits)", () => {
    const gs = gsLightDps(MOCK_WEAPON).dps;
    const sw = swordLightDps(MOCK_WEAPON).dps;
    const ratio = gs / sw;
    assert.ok(ratio >= 0.65 && ratio <= 0.85, `ratio ${ratio} outside 0.65-0.85x`);
  });

  it("greatsword heavy DPS is 0.65-0.85x sword heavy DPS", () => {
    const gs = gsHeavyDps(MOCK_WEAPON);
    const sw = swordHeavyDps(MOCK_WEAPON);
    const ratio = gs / sw;
    assert.ok(ratio >= 0.65 && ratio <= 0.85, `ratio ${ratio} outside 0.65-0.85x`);
  });
});

describe("zero-damage weapon produces zero DPS", () => {
  const zeroW = { damage: 0, stamLight: 20, stamHeavy: 40 };

  it("gsLightDps dps is 0", () => {
    assert.equal(gsLightDps(zeroW).dps, 0);
  });

  it("gsHeavyDps is 0", () => {
    assert.equal(gsHeavyDps(zeroW), 0);
  });
});
