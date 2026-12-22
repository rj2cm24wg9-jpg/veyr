import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SOLDIER_KINDS, SOLDIER_LOOKS, buildSoldier } from "./soldiers.ts";

/* ------------------------------------------------------------------ */
/*  Exports                                                           */
/* ------------------------------------------------------------------ */
describe("module exports", () => {
  it("exports SOLDIER_KINDS as an array", () => {
    assert.ok(Array.isArray(SOLDIER_KINDS));
  });

  it("exports SOLDIER_LOOKS as a plain object", () => {
    assert.equal(typeof SOLDIER_LOOKS, "object");
    assert.notEqual(SOLDIER_LOOKS, null);
  });

  it("exports buildSoldier as a function", () => {
    assert.equal(typeof buildSoldier, "function");
  });
});

/* ------------------------------------------------------------------ */
/*  SOLDIER_KINDS                                                     */
/* ------------------------------------------------------------------ */
describe("SOLDIER_KINDS", () => {
  it("contains exactly three entries", () => {
    assert.equal(SOLDIER_KINDS.length, 3);
  });

  it('lists "footman", "archer", "knight" in order', () => {
    assert.deepStrictEqual(SOLDIER_KINDS, ["footman", "archer", "knight"]);
  });

  it("contains only strings", () => {
    for (const k of SOLDIER_KINDS) {
      assert.equal(typeof k, "string");
    }
  });

  it("has no duplicate entries", () => {
    assert.equal(new Set(SOLDIER_KINDS).size, SOLDIER_KINDS.length);
  });
});

/* ------------------------------------------------------------------ */
/*  SOLDIER_LOOKS                                                     */
/* ------------------------------------------------------------------ */
describe("SOLDIER_LOOKS", () => {
  it("has a key for every kind in SOLDIER_KINDS", () => {
    for (const kind of SOLDIER_KINDS) {
      assert.ok(kind in SOLDIER_LOOKS, `missing key "${kind}"`);
    }
  });

  it("has no extra keys beyond SOLDIER_KINDS", () => {
    assert.deepStrictEqual(
      Object.keys(SOLDIER_LOOKS).sort(),
      [...SOLDIER_KINDS].sort(),
    );
  });

  for (const kind of ["footman", "archer", "knight"] as const) {
    describe(`SOLDIER_LOOKS["${kind}"]`, () => {
      const look = SOLDIER_LOOKS[kind];

      it("has numeric skin colour", () => {
        assert.equal(typeof look.skin, "number");
      });

      it("has numeric hair colour", () => {
        assert.equal(typeof look.hair, "number");
      });

      it("has a hairStyle string", () => {
        assert.equal(typeof look.hairStyle, "string");
        assert.ok(look.hairStyle.length > 0);
      });

      it("has numeric shirt, coat, trousers, boots, belt colours", () => {
        for (const prop of ["shirt", "coat", "trousers", "boots", "belt"] as const) {
          assert.equal(typeof look[prop], "number", `${prop} should be a number`);
        }
      });

      it("has a positive height", () => {
        assert.equal(typeof look.height, "number");
        assert.ok(look.height! > 0);
      });

      it("has a positive frame", () => {
        assert.equal(typeof look.frame, "number");
        assert.ok(look.frame! > 0);
      });

      it(`has soldier field equal to "${kind}"`, () => {
        assert.equal(look.soldier, kind);
      });

      it("has an armour object with at least a chest slot", () => {
        assert.equal(typeof look.armour, "object");
        assert.notEqual(look.armour, null);
        assert.ok("chest" in look.armour!);
      });
    });
  }
});

/* ------------------------------------------------------------------ */
/*  Specific pinned look values                                       */
/* ------------------------------------------------------------------ */
describe("pinned look values", () => {
  it("footman height is 1.82", () => {
    assert.equal(SOLDIER_LOOKS.footman.height, 1.82);
  });

  it("footman frame is 1.08", () => {
    assert.equal(SOLDIER_LOOKS.footman.frame, 1.08);
  });

  it("archer height is 1.76", () => {
    assert.equal(SOLDIER_LOOKS.archer.height, 1.76);
  });

  it("archer frame is 0.96", () => {
    assert.equal(SOLDIER_LOOKS.archer.frame, 0.96);
  });

  it("knight height is 1.94", () => {
    assert.equal(SOLDIER_LOOKS.knight.height, 1.94);
  });

  it("knight frame is 1.2", () => {
    assert.equal(SOLDIER_LOOKS.knight.frame, 1.2);
  });

  it("knight hairStyle is bald", () => {
    assert.equal(SOLDIER_LOOKS.knight.hairStyle, "bald");
  });

  it("footman armour covers head, chest, hands, legs, feet", () => {
    assert.deepStrictEqual(
      Object.keys(SOLDIER_LOOKS.footman.armour!).sort(),
      ["chest", "feet", "hands", "head", "legs"],
    );
  });

  it("archer armour covers chest, hands, feet only", () => {
    assert.deepStrictEqual(
      Object.keys(SOLDIER_LOOKS.archer.armour!).sort(),
      ["chest", "feet", "hands"],
    );
  });

  it("knight armour covers head, chest, hands, legs, feet", () => {
    assert.deepStrictEqual(
      Object.keys(SOLDIER_LOOKS.knight.armour!).sort(),
      ["chest", "feet", "hands", "head", "legs"],
    );
  });

  it('all knight armour slots use "bk" style', () => {
    for (const val of Object.values(SOLDIER_LOOKS.knight.armour!)) {
      assert.equal(val, "bk");
    }
  });
});

/* ------------------------------------------------------------------ */
/*  buildSoldier                                                      */
/* ------------------------------------------------------------------ */
describe("buildSoldier", () => {
  it("returns an object (Rig) for each kind", () => {
    for (const kind of SOLDIER_KINDS) {
      const rig = buildSoldier(kind);
      assert.equal(typeof rig, "object");
      assert.notEqual(rig, null);
    }
  });

  it("accepts an empty overrides object without throwing", () => {
    assert.doesNotThrow(() => buildSoldier("footman", {}));
  });

  it("returns distinct rig instances for separate calls", () => {
    const a = buildSoldier("archer");
    const b = buildSoldier("archer");
    assert.notEqual(a, b);
  });
});
