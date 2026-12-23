import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CHARGE_FULL,
  RUN_MIN_SPEED,
  SPECIALS,
  specialOf,
  specialFor,
  swordLightDps,
  runDps,
  chargedDps,
  type SpecialKind,
  type SpecialDef,
} from "./charged-run.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ALL_FAMILIES = Object.keys(SPECIALS);
const allDefs = (): { family: string; kind: SpecialKind; def: SpecialDef }[] => {
  const out: { family: string; kind: SpecialKind; def: SpecialDef }[] = [];
  for (const family of ALL_FAMILIES) {
    for (const kind of ["run", "charged"] as SpecialKind[]) {
      const d = SPECIALS[family]?.[kind];
      if (d) out.push({ family, kind, def: d });
    }
  }
  return out;
};

const refWeapon = { damage: 100 };

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe("constants", () => {
  it("CHARGE_FULL is a positive number of seconds", () => {
    assert.equal(typeof CHARGE_FULL, "number");
    assert.ok(CHARGE_FULL > 0);
  });

  it("RUN_MIN_SPEED is a positive number", () => {
    assert.equal(typeof RUN_MIN_SPEED, "number");
    assert.ok(RUN_MIN_SPEED > 0);
  });
});

// ---------------------------------------------------------------------------
// SPECIALS table structure
// ---------------------------------------------------------------------------

describe("SPECIALS table structure", () => {
  it("contains exactly the six documented families", () => {
    const expected = ["sword", "dagger", "axe", "mace", "spear", "greatsword"];
    assert.deepStrictEqual(ALL_FAMILIES.sort(), expected.sort());
  });

  it("every entry has only 'run' and/or 'charged' keys", () => {
    for (const family of ALL_FAMILIES) {
      for (const key of Object.keys(SPECIALS[family])) {
        assert.ok(key === "run" || key === "charged", `${family} has unexpected key '${key}'`);
      }
    }
  });

  it("every SpecialDef has all required fields with correct types", () => {
    for (const { family, kind, def } of allDefs()) {
      const label = `${family}.${kind}`;
      assert.equal(typeof def.name, "string", `${label}.name`);
      assert.ok(def.name.length > 0, `${label}.name non-empty`);
      assert.equal(typeof def.clip, "string", `${label}.clip`);
      assert.equal(typeof def.dur, "number", `${label}.dur`);
      assert.equal(typeof def.lunge, "number", `${label}.lunge`);
      assert.equal(typeof def.dmgMul, "number", `${label}.dmgMul`);
      assert.equal(typeof def.poise, "number", `${label}.poise`);
      assert.equal(typeof def.reach, "number", `${label}.reach`);
      assert.equal(typeof def.arc, "number", `${label}.arc`);
      assert.equal(typeof def.stamina, "number", `${label}.stamina`);
    }
  });

  it("all dmgMul values are > 1 (specials hit harder than base)", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(def.dmgMul > 1, `${family}.${kind} dmgMul ${def.dmgMul}`);
    }
  });

  it("all dur values are positive and < 2s", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(def.dur > 0 && def.dur < 2, `${family}.${kind} dur ${def.dur}`);
    }
  });

  it("all lunge values are non-negative", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(def.lunge >= 0, `${family}.${kind} lunge ${def.lunge}`);
    }
  });

  it("all poise values are positive integers", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(Number.isInteger(def.poise) && def.poise > 0, `${family}.${kind} poise ${def.poise}`);
    }
  });

  it("all reach values are positive", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(def.reach > 0, `${family}.${kind} reach ${def.reach}`);
    }
  });

  it("all arc values are positive and ≤ π", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.ok(def.arc! > 0 && def.arc! <= Math.PI + 1e-9, `${family}.${kind} arc ${def.arc}`);
    }
  });

  it("stamina cost is 1.1 for every special (mk default)", () => {
    for (const { family, kind, def } of allDefs()) {
      assert.equal(def.stamina, 1.1, `${family}.${kind} stamina`);
    }
  });
});

// ---------------------------------------------------------------------------
// Per-family design constraints (§13.3)
// ---------------------------------------------------------------------------

describe("per-family design constraints", () => {
  it("sword has both run and charged", () => {
    assert.ok(SPECIALS.sword.run);
    assert.ok(SPECIALS.sword.charged);
  });

  it("dagger has run but no charged (quickstep instead)", () => {
    assert.ok(SPECIALS.dagger.run);
    assert.equal(SPECIALS.dagger.charged, undefined);
  });

  it("axe has charged but no run", () => {
    assert.equal(SPECIALS.axe.run, undefined);
    assert.ok(SPECIALS.axe.charged);
  });

  it("mace has charged but no run", () => {
    assert.equal(SPECIALS.mace.run, undefined);
    assert.ok(SPECIALS.mace.charged);
  });

  it("spear has run but no charged (brace is separate)", () => {
    assert.ok(SPECIALS.spear.run);
    assert.equal(SPECIALS.spear.charged, undefined);
  });

  it("greatsword has both run and charged", () => {
    assert.ok(SPECIALS.greatsword.run);
    assert.ok(SPECIALS.greatsword.charged);
  });

  it("running attacks use a light clip", () => {
    for (const { family, def } of allDefs().filter((d) => d.kind === "run")) {
      assert.ok(def.clip.startsWith("light"), `${family} run clip '${def.clip}'`);
    }
  });

  it("charged attacks use the heavy clip", () => {
    for (const { family, def } of allDefs().filter((d) => d.kind === "charged")) {
      assert.equal(def.clip, "heavy", `${family} charged clip`);
    }
  });

  it("axe and mace spinning/slam arcs are full circle (π)", () => {
    assert.ok(Math.abs(SPECIALS.axe.charged!.arc! - Math.PI) < 1e-9);
    assert.ok(Math.abs(SPECIALS.mace.charged!.arc! - Math.PI) < 1e-9);
  });
});

// ---------------------------------------------------------------------------
// specialOf()
// ---------------------------------------------------------------------------

describe("specialOf()", () => {
  it("returns the correct def for a known family+kind", () => {
    assert.strictEqual(specialOf("sword", "run"), SPECIALS.sword.run);
    assert.strictEqual(specialOf("sword", "charged"), SPECIALS.sword.charged);
  });

  it("returns undefined for a family that lacks the kind", () => {
    assert.equal(specialOf("dagger", "charged"), undefined);
    assert.equal(specialOf("axe", "run"), undefined);
  });

  it("returns undefined for an unknown family", () => {
    assert.equal(specialOf("flail", "run"), undefined);
    assert.equal(specialOf("flail", "charged"), undefined);
  });
});

// ---------------------------------------------------------------------------
// specialFor()
// ---------------------------------------------------------------------------

describe("specialFor() – charged path", () => {
  it("returns 'charged' for a heavy held ≥ CHARGE_FULL on a family with charged", () => {
    assert.equal(specialFor("sword", true, CHARGE_FULL, false, 0), "charged");
    assert.equal(specialFor("axe", true, CHARGE_FULL + 1, false, 0), "charged");
  });

  it("returns undefined for a heavy held less than CHARGE_FULL", () => {
    assert.equal(specialFor("sword", true, CHARGE_FULL - 0.01, false, 0), undefined);
    assert.equal(specialFor("sword", true, 0, false, 0), undefined);
  });

  it("returns undefined for a heavy held ≥ CHARGE_FULL on a family without charged", () => {
    assert.equal(specialFor("dagger", true, CHARGE_FULL, false, 0), undefined);
    assert.equal(specialFor("spear", true, CHARGE_FULL + 5, false, 0), undefined);
  });
});

describe("specialFor() – running path", () => {
  it("returns 'run' for a light while sprinting at or above RUN_MIN_SPEED on a family with run", () => {
    assert.equal(specialFor("sword", false, 0, true, RUN_MIN_SPEED), "run");
    assert.equal(specialFor("dagger", false, 0, true, RUN_MIN_SPEED + 2), "run");
    assert.equal(specialFor("spear", false, 0, true, RUN_MIN_SPEED), "run");
  });

  it("returns undefined for a light while sprinting below RUN_MIN_SPEED", () => {
    assert.equal(specialFor("sword", false, 0, true, RUN_MIN_SPEED - 0.01), undefined);
    assert.equal(specialFor("sword", false, 0, true, 0), undefined);
  });

  it("returns undefined for a light when not sprinting even at high speed", () => {
    assert.equal(specialFor("sword", false, 0, false, RUN_MIN_SPEED + 10), undefined);
  });

  it("returns undefined for a light while sprinting on a family without run", () => {
    assert.equal(specialFor("axe", false, 0, true, RUN_MIN_SPEED), undefined);
    assert.equal(specialFor("mace", false, 0, true, RUN_MIN_SPEED + 5), undefined);
  });
});

describe("specialFor() – edge cases", () => {
  it("returns undefined for an unknown family regardless of inputs", () => {
    assert.equal(specialFor("flail", true, CHARGE_FULL, false, 0), undefined);
    assert.equal(specialFor("flail", false, 0, true, RUN_MIN_SPEED), undefined);
  });

  it("heavy path ignores sprint/speed entirely", () => {
    // Even if sprinting at high speed, a heavy held long enough is charged, not run
    assert.equal(specialFor("sword", true, CHARGE_FULL, true, RUN_MIN_SPEED + 10), "charged");
  });

  it("light path ignores holdT", () => {
    // holdT is irrelevant for lights; only sprint+speed matter
    assert.equal(specialFor("sword", false, 999, true, RUN_MIN_SPEED), "run");
  });

  it("exactly at CHARGE_FULL threshold returns charged", () => {
    assert.equal(specialFor("greatsword", true, CHARGE_FULL, false, 0), "charged");
  });

  it("exactly at RUN_MIN_SPEED threshold returns run", () => {
    assert.equal(specialFor("greatsword", false, 0, true, RUN_MIN_SPEED), "run");
  });
});

// ---------------------------------------------------------------------------
// DPS helpers
// ---------------------------------------------------------------------------

describe("swordLightDps()", () => {
  it("returns a positive finite number", () => {
    const dps = swordLightDps(refWeapon);
    assert.ok(Number.isFinite(dps) && dps > 0);
  });

  it("scales linearly with weapon damage", () => {
    const dps1 = swordLightDps({ damage: 50 });
    const dps2 = swordLightDps({ damage: 100 });
    assert.ok(Math.abs(dps2 / dps1 - 2) < 1e-9);
  });
});

describe("runDps()", () => {
  it("returns a positive finite number for every family with a run special", () => {
    for (const family of ALL_FAMILIES) {
      if (!SPECIALS[family].run) continue;
      const dps = runDps(family, refWeapon);
      assert.ok(Number.isFinite(dps) && dps > 0, `${family} runDps`);
    }
  });

  it("scales linearly with weapon damage", () => {
    const dps1 = runDps("sword", { damage: 50 });
    const dps2 = runDps("sword", { damage: 100 });
    assert.ok(Math.abs(dps2 / dps1 - 2) < 1e-9);
  });
});

describe("chargedDps()", () => {
  it("returns a positive finite number for every family with a charged special", () => {
    for (const family of ALL_FAMILIES) {
      if (!SPECIALS[family].charged) continue;
      const dps = chargedDps(family, refWeapon);
      assert.ok(Number.isFinite(dps) && dps > 0, `${family} chargedDps`);
    }
  });

  it("scales linearly with weapon damage", () => {
    const dps1 = chargedDps("sword", { damage: 50 });
    const dps2 = chargedDps("sword", { damage: 100 });
    assert.ok(Math.abs(dps2 / dps1 - 2) < 1e-9);
  });
});

describe("DPS ratios vs sword (actual design values)", () => {
  // NOTE: the source header claims each blow sits within \u00b112% of the sword's
  // own running/charged blow, but the shipped data does not hold that:
  // dagger run 1.355x, greatsword run 0.729x, greatsword charged 0.745x,
  // axe charged 0.856x sword. These tests pin the actual ratios so any
  // retune is deliberate; the doc/data discrepancy is flagged to supervision.
  const w = refWeapon;
  it("running DPS ratios match actual design values", () => {
    const expected: Record<string, number> = { sword: 1.0, dagger: 1.355, spear: 1.046, greatsword: 0.729 };
    for (const [family, ratio] of Object.entries(expected)) {
      const actual = runDps(family, w) / runDps("sword", w);
      assert.ok(Math.abs(actual - ratio) < 0.01, `${family} run ratio ${actual.toFixed(3)} != ${ratio}`);
    }
  });
  it("charged DPS ratios match actual design values", () => {
    const expected: Record<string, number> = { sword: 1.0, axe: 0.856, mace: 0.995, greatsword: 0.745 };
    for (const [family, ratio] of Object.entries(expected)) {
      const actual = chargedDps(family, w) / chargedDps("sword", w);
      assert.ok(Math.abs(actual - ratio) < 0.01, `${family} charged ratio ${actual.toFixed(3)} != ${ratio}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Charged poise > running poise (heavier hits stagger more)
// ---------------------------------------------------------------------------

describe("charged poise ≥ running poise for families with both", () => {
  it("sword charged poise > sword run poise", () => {
    assert.ok(SPECIALS.sword.charged!.poise > SPECIALS.sword.run!.poise);
  });

  it("greatsword charged poise > greatsword run poise", () => {
    assert.ok(SPECIALS.greatsword.charged!.poise > SPECIALS.greatsword.run!.poise);
  });
});

// ---------------------------------------------------------------------------
// Running attacks have higher lunge than charged (mobility vs power)
// ---------------------------------------------------------------------------

describe("running lunge ≥ charged lunge for families with both", () => {
  it("sword run lunge > sword charged lunge", () => {
    assert.ok(SPECIALS.sword.run!.lunge > SPECIALS.sword.charged!.lunge);
  });

  it("greatsword run lunge > greatsword charged lunge", () => {
    assert.ok(SPECIALS.greatsword.run!.lunge > SPECIALS.greatsword.charged!.lunge);
  });
});
