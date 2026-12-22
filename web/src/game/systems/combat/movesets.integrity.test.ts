import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  MOVESETS,
  TEMPO,
  movesetFamily,
  movesetFor,
  attackDuration,
  attackStamina,
  attackOf,
  sustainedLight,
  sustainedHeavy,
  type MovesetFamily,
} from "./movesets.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const ALL_FAMILIES: MovesetFamily[] = ["sword", "mace", "spear"];
const MAPPED_WEAPONS: Record<string, MovesetFamily> = {
  sword: "sword",
  dagger: "sword",
  mace: "mace",
  axe: "mace",
  greatsword: "mace",
  spear: "spear",
};
const UNMAPPED = ["fists", "pick", "shield", "staff", ""];

const SPEED_OF: Record<string, number> = { dagger: 0.82, axe: 1.12 / 1.1, greatsword: 1.28 / 1.1 };

function eps(a: number, b: number, tolerance = 1e-9): void {
  assert.ok(Math.abs(a - b) < tolerance, `expected ${a} ≈ ${b}`);
}

// ---------------------------------------------------------------------------
// MOVESETS constant structure
// ---------------------------------------------------------------------------

describe("MOVESETS structure", () => {
  it("has exactly the three expected families", () => {
    assert.deepStrictEqual(Object.keys(MOVESETS).sort(), [...ALL_FAMILIES].sort());
  });

  for (const f of ALL_FAMILIES) {
    it(`${f}: light is a 3-element array`, () => {
      assert.equal(MOVESETS[f].light.length, 3);
    });

    it(`${f}: heavy is a single AttackDef`, () => {
      assert.equal(typeof MOVESETS[f].heavy.clip, "string");
      assert.equal(MOVESETS[f].heavy.clip, "heavy");
    });

    it(`${f}: every light clip matches light1/light2/light3`, () => {
      const clips = MOVESETS[f].light.map((d) => d.clip);
      assert.deepStrictEqual(clips, ["light1", "light2", "light3"]);
    });

    it(`${f}: all numeric fields are positive`, () => {
      for (const def of [...MOVESETS[f].light, MOVESETS[f].heavy]) {
        assert.ok(def.stamina > 0, `stamina > 0 for ${def.clip}`);
        assert.ok(def.dmgMul > 0, `dmgMul > 0 for ${def.clip}`);
        assert.ok(def.poise > 0, `poise > 0 for ${def.clip}`);
        assert.ok(def.reach > 0, `reach > 0 for ${def.clip}`);
        assert.ok(def.arc! > 0, `arc > 0 for ${def.clip}`);
      }
    });

    it(`${f}: special is a non-empty string`, () => {
      assert.ok(typeof MOVESETS[f].special === "string" && MOVESETS[f].special.length > 0);
    });
  }

  it("each family has a unique special", () => {
    const specials = ALL_FAMILIES.map((f) => MOVESETS[f].special);
    assert.equal(new Set(specials).size, specials.length);
  });
});

// ---------------------------------------------------------------------------
// MOVESETS specific values (derived from source)
// ---------------------------------------------------------------------------

describe("MOVESETS exact values", () => {
  it("sword light3 dmgMul is 1.2 and poise is 2", () => {
    assert.equal(MOVESETS.sword.light[2].dmgMul, 1.2);
    assert.equal(MOVESETS.sword.light[2].poise, 2);
  });

  it("mace heavy has hyperFrom 0.5", () => {
    assert.equal(MOVESETS.mace.heavy.hyperFrom, 0.5);
  });

  it("sword and spear heavies have no hyperFrom", () => {
    assert.equal(MOVESETS.sword.heavy.hyperFrom, undefined);
    assert.equal(MOVESETS.spear.heavy.hyperFrom, undefined);
  });

  it("mace heavy poise (9) > sword heavy poise (4) > spear heavy poise (3)", () => {
    assert.ok(MOVESETS.mace.heavy.poise > MOVESETS.sword.heavy.poise);
    assert.ok(MOVESETS.sword.heavy.poise > MOVESETS.spear.heavy.poise);
  });

  it("spear reach is the longest across all lights", () => {
    for (let i = 0; i < 3; i++) {
      assert.ok(MOVESETS.spear.light[i].reach >= MOVESETS.sword.light[i].reach);
      assert.ok(MOVESETS.spear.light[i].reach >= MOVESETS.mace.light[i].reach);
    }
  });

  it("spear arc is the narrowest across all lights", () => {
    for (let i = 0; i < 3; i++) {
      assert.ok(MOVESETS.spear.light[i]!.arc! <= MOVESETS.sword.light[i]!.arc!);
      assert.ok(MOVESETS.spear.light[i]!.arc! <= MOVESETS.mace.light[i]!.arc!);
    }
  });
});

// ---------------------------------------------------------------------------
// TEMPO constant
// ---------------------------------------------------------------------------

describe("TEMPO structure", () => {
  it("has exactly the three families", () => {
    assert.deepStrictEqual(Object.keys(TEMPO).sort(), [...ALL_FAMILIES].sort());
  });

  for (const f of ALL_FAMILIES) {
    it(`${f}: light is a 3-number tuple`, () => {
      assert.equal(TEMPO[f].light.length, 3);
      TEMPO[f].light.forEach((v) => assert.equal(typeof v, "number"));
    });

    it(`${f}: heavy and gap are positive numbers`, () => {
      assert.ok(TEMPO[f].heavy > 0);
      assert.ok(TEMPO[f].gap > 0);
    });
  }

  it("mace lights are the slowest (longest durations)", () => {
    for (let i = 0; i < 3; i++) {
      assert.ok(TEMPO.mace.light[i] >= TEMPO.sword.light[i]);
      assert.ok(TEMPO.mace.light[i] >= TEMPO.spear.light[i]);
    }
  });

  it("all families share the same gap of 0.45", () => {
    for (const f of ALL_FAMILIES) {
      assert.equal(TEMPO[f].gap, 0.45);
    }
  });
});

// ---------------------------------------------------------------------------
// movesetFamily()
// ---------------------------------------------------------------------------

describe("movesetFamily()", () => {
  for (const [weapon, expected] of Object.entries(MAPPED_WEAPONS)) {
    it(`maps "${weapon}" → "${expected}"`, () => {
      assert.equal(movesetFamily(weapon), expected);
    });
  }

  for (const w of UNMAPPED) {
    it(`returns undefined for "${w}"`, () => {
      assert.equal(movesetFamily(w), undefined);
    });
  }
});

// ---------------------------------------------------------------------------
// movesetFor()
// ---------------------------------------------------------------------------

describe("movesetFor()", () => {
  it("returns the sword moveset for dagger", () => {
    assert.strictEqual(movesetFor("dagger"), MOVESETS.sword);
  });

  it("returns the mace moveset for axe", () => {
    assert.strictEqual(movesetFor("axe"), MOVESETS.mace);
  });

  it("returns the mace moveset for greatsword", () => {
    assert.strictEqual(movesetFor("greatsword"), MOVESETS.mace);
  });

  it("returns undefined for unmapped families", () => {
    assert.equal(movesetFor("fists"), undefined);
    assert.equal(movesetFor(""), undefined);
  });
});

// ---------------------------------------------------------------------------
// attackDuration()
// ---------------------------------------------------------------------------

describe("attackDuration()", () => {
  it("returns 0 for unmapped families", () => {
    assert.equal(attackDuration("fists", "heavy"), 0);
    assert.equal(attackDuration("shield", "light1"), 0);
  });

  it("sword light1 equals TEMPO.sword.light[0] (speed 1)", () => {
    eps(attackDuration("sword", "light1"), TEMPO.sword.light[0]);
  });

  it("sword light2 equals TEMPO.sword.light[1]", () => {
    eps(attackDuration("sword", "light2"), TEMPO.sword.light[1]);
  });

  it("sword light3 equals TEMPO.sword.light[2]", () => {
    eps(attackDuration("sword", "light3"), TEMPO.sword.light[2]);
  });

  it("sword heavy equals TEMPO.sword.heavy", () => {
    eps(attackDuration("sword", "heavy"), TEMPO.sword.heavy);
  });

  it("dagger applies speed 0.82 to sword tempo", () => {
    eps(attackDuration("dagger", "light1"), TEMPO.sword.light[0] * 0.82);
    eps(attackDuration("dagger", "heavy"), TEMPO.sword.heavy * 0.82);
  });

  it("axe applies speed 1.12/1.1 to mace tempo", () => {
    const speed = 1.12 / 1.1;
    eps(attackDuration("axe", "light1"), TEMPO.mace.light[0] * speed);
    eps(attackDuration("axe", "heavy"), TEMPO.mace.heavy * speed);
  });

  it("greatsword applies speed 1.28/1.1 to mace tempo", () => {
    const speed = 1.28 / 1.1;
    eps(attackDuration("greatsword", "light3"), TEMPO.mace.light[2] * speed);
    eps(attackDuration("greatsword", "heavy"), TEMPO.mace.heavy * speed);
  });

  it("spear uses speed 1 (no entry in SPEED_OF)", () => {
    eps(attackDuration("spear", "light1"), TEMPO.spear.light[0]);
    eps(attackDuration("spear", "heavy"), TEMPO.spear.heavy);
  });

  it("is deterministic across repeated calls", () => {
    for (let i = 0; i < 5; i++) {
      eps(attackDuration("mace", "light2"), TEMPO.mace.light[1]);
    }
  });
});

// ---------------------------------------------------------------------------
// attackStamina()
// ---------------------------------------------------------------------------

describe("attackStamina()", () => {
  // formula: Math.round(((heavy ? cost*1.3 : cost*1.4) * def.stamina + 2) * (1 + modifier))
  const swordL1 = MOVESETS.sword.light[0]; // stamina 1

  it("light with weaponCost=10, modifier=0 → round((10*1.4*1 + 2)*1) = 16", () => {
    assert.equal(attackStamina(swordL1, 10, false, 0), 16);
  });

  it("heavy with weaponCost=10, modifier=0 → round((10*1.3*1 + 2)*1) = 15", () => {
    assert.equal(attackStamina(swordL1, 10, true, 0), 15);
  });

  it("applies modifier correctly", () => {
    // round((10*1.4*1 + 2) * 1.5) = round(16 * 1.5) = round(24) = 24
    assert.equal(attackStamina(swordL1, 10, false, 0.5), 24);
  });

  it("mace light1 stamina multiplier 1.06 is applied", () => {
    const maceL1 = MOVESETS.mace.light[0]; // stamina 1.06
    // round((20*1.4*1.06 + 2)*1) = round(29.68 + 2) = round(31.68) = 32
    assert.equal(attackStamina(maceL1, 20, false), 32);
  });

  it("zero weaponCost still adds the +2 overhead", () => {
    // round((0 * 1.4 * 1 + 2) * 1) = 2
    assert.equal(attackStamina(swordL1, 0, false), 2);
  });

  it("negative modifier reduces cost", () => {
    // round((10*1.4*1 + 2) * (1 + (-0.5))) = round(16 * 0.5) = 8
    assert.equal(attackStamina(swordL1, 10, false, -0.5), 8);
  });

  it("modifier defaults to 0", () => {
    assert.equal(attackStamina(swordL1, 10, false), attackStamina(swordL1, 10, false, 0));
  });
});

// ---------------------------------------------------------------------------
// attackOf()
// ---------------------------------------------------------------------------

describe("attackOf()", () => {
  it("returns the correct def for sword light1", () => {
    assert.strictEqual(attackOf("sword", "light1"), MOVESETS.sword.light[0]);
  });

  it("returns the correct def for sword light2", () => {
    assert.strictEqual(attackOf("sword", "light2"), MOVESETS.sword.light[1]);
  });

  it("returns the correct def for sword light3", () => {
    assert.strictEqual(attackOf("sword", "light3"), MOVESETS.sword.light[2]);
  });

  it("returns the correct def for sword heavy", () => {
    assert.strictEqual(attackOf("sword", "heavy"), MOVESETS.sword.heavy);
  });

  it("dagger resolves to sword moveset defs", () => {
    assert.strictEqual(attackOf("dagger", "light1"), MOVESETS.sword.light[0]);
    assert.strictEqual(attackOf("dagger", "heavy"), MOVESETS.sword.heavy);
  });

  it("returns undefined for unmapped families", () => {
    assert.equal(attackOf("fists", "light1"), undefined);
    assert.equal(attackOf("", "heavy"), undefined);
  });
});

// ---------------------------------------------------------------------------
// sustainedLight()
// ---------------------------------------------------------------------------

describe("sustainedLight()", () => {
  const swordWeapon = { family: "sword", damage: 100, stamLight: 10, stamHeavy: 20 };

  it("returns positive dps and stamPerSec", () => {
    const r = sustainedLight(swordWeapon);
    assert.ok(r.dps > 0);
    assert.ok(r.stamPerSec > 0);
  });

  it("matches hand-computed values for sword", () => {
    // dmg = 100*1 + 100*1 + 100*1.2 = 320
    // stam = attackStamina(l1,10,false) + attackStamina(l2,10,false) + attackStamina(l3,10,false)
    //      = 16 + 16 + round((10*1.4*1.2+2)*1) = 16 + 16 + round(18.8) = 16+16+19 = 51
    // time = 0.38 + 0.38 + 0.5 + 0.45*0.25*3 = 1.26 + 0.3375 = 1.5975
    const r = sustainedLight(swordWeapon);
    const expectedDmg = 100 * 1 + 100 * 1 + 100 * 1.2;
    const expectedStam =
      attackStamina(MOVESETS.sword.light[0], 10, false) +
      attackStamina(MOVESETS.sword.light[1], 10, false) +
      attackStamina(MOVESETS.sword.light[2], 10, false);
    const expectedTime =
      TEMPO.sword.light[0] +
      TEMPO.sword.light[1] +
      TEMPO.sword.light[2] +
      TEMPO.sword.gap * 0.25 * 3;
    eps(r.dps, expectedDmg / expectedTime);
    eps(r.stamPerSec, expectedStam / expectedTime);
  });

  it("is deterministic", () => {
    const a = sustainedLight(swordWeapon);
    const b = sustainedLight(swordWeapon);
    assert.equal(a.dps, b.dps);
    assert.equal(a.stamPerSec, b.stamPerSec);
  });

  it("throws for unmapped family", () => {
    assert.throws(() => sustainedLight({ family: "fists", damage: 10, stamLight: 5, stamHeavy: 10 }));
  });

  it("dagger uses sword moveset but dagger speed", () => {
    const daggerWeapon = { family: "dagger", damage: 100, stamLight: 10, stamHeavy: 20 };
    const r = sustainedLight(daggerWeapon);
    // time uses dagger speed (0.82)
    const expectedTime =
      TEMPO.sword.light[0] * 0.82 +
      TEMPO.sword.light[1] * 0.82 +
      TEMPO.sword.light[2] * 0.82 +
      TEMPO.sword.gap * 0.25 * 3;
    const expectedDmg = 100 * 1 + 100 * 1 + 100 * 1.2;
    eps(r.dps, expectedDmg / expectedTime);
  });
});

// ---------------------------------------------------------------------------
// sustainedHeavy()
// ---------------------------------------------------------------------------

describe("sustainedHeavy()", () => {
  const maceWeapon = { family: "mace", damage: 100, stamLight: 10, stamHeavy: 20 };

  it("returns positive dps and stamPerSec", () => {
    const r = sustainedHeavy(maceWeapon);
    assert.ok(r.dps > 0);
    assert.ok(r.stamPerSec > 0);
  });

  it("matches hand-computed values for mace", () => {
    const def = MOVESETS.mace.heavy; // dmgMul 1.1, stamina 1.05
    // dmg = 100 * 1.6 * 1.1 = 176
    // time = attackDuration("mace","heavy") + 0.45*0.25 = 0.75 + 0.1125 = 0.8625
    // stam = attackStamina(def, 20, true) = round((20*1.3*1.05 + 2)*1) = round(29.3) = 29
    const r = sustainedHeavy(maceWeapon);
    const expectedTime = attackDuration("mace", "heavy") + TEMPO.mace.gap * 0.25;
    const expectedDmg = 100 * 1.6 * def.dmgMul;
    const expectedStam = attackStamina(def, 20, true);
    eps(r.dps, expectedDmg / expectedTime);
    eps(r.stamPerSec, expectedStam / expectedTime);
  });

  it("is deterministic", () => {
    const a = sustainedHeavy(maceWeapon);
    const b = sustainedHeavy(maceWeapon);
    assert.equal(a.dps, b.dps);
    assert.equal(a.stamPerSec, b.stamPerSec);
  });

  it("greatsword uses mace moveset but greatsword speed", () => {
    const gsWeapon = { family: "greatsword", damage: 100, stamLight: 10, stamHeavy: 20 };
    const r = sustainedHeavy(gsWeapon);
    const speed = 1.28 / 1.1;
    const expectedTime = TEMPO.mace.heavy * speed + TEMPO.mace.gap * 0.25;
    const def = MOVESETS.mace.heavy;
    eps(r.dps, (100 * 1.6 * def.dmgMul) / expectedTime);
  });
});
