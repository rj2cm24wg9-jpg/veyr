// Integrity tests for web/src/game/play/gear.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { armourLook, armourCode, armourFromCode } from "./gear.ts";
import { ARMOUR_STYLES } from "../engine/rig.ts";
import type { ItemDef } from "../data/items.ts";
import type { ArmourLook, ArmourStyle } from "../engine/rig.ts";

/* ------------------------------------------------------------------ */
/*  Helper to build a minimal ItemDef-like object for armour          */
/* ------------------------------------------------------------------ */
function mkArmour(id: string, slot: string, set?: string): ItemDef {
  return { id, kind: "armour", slot, ...(set ? { set } : {}) } as unknown as ItemDef;
}

/* ================================================================== */
/*  ARMOUR_STYLES constant invariants                                 */
/* ================================================================== */
describe("ARMOUR_STYLES constant", () => {
  it("has exactly 9 entries matching the letter code length", () => {
    assert.equal(ARMOUR_STYLES.length, 9);
  });

  it("contains leather, iron, steel, hound, bk, grave, bronze, silver, gold in that order", () => {
    assert.deepStrictEqual([...ARMOUR_STYLES], ["leather", "iron", "steel", "hound", "bk", "grave", "bronze", "silver", "gold"]);
  });

  it("entries are all unique", () => {
    assert.equal(new Set(ARMOUR_STYLES).size, ARMOUR_STYLES.length);
  });
});

/* ================================================================== */
/*  armourCode – encoding ArmourLook → 5-char string                  */
/* ================================================================== */
describe("armourCode", () => {
  it("returns 5 dashes for an empty look", () => {
    assert.equal(armourCode({}), "-----");
  });

  it("returns exactly 5 characters always", () => {
    assert.equal(armourCode({}).length, 5);
    assert.equal(armourCode({ head: "leather" }).length, 5);
    assert.equal(armourCode({ head: "leather", chest: "iron", hands: "steel", legs: "hound", feet: "bk" }).length, 5);
  });

  it("maps leather→l, iron→i, steel→s, hound→h, bk→b", () => {
    const full: ArmourLook = { head: "leather", chest: "iron", hands: "steel", legs: "hound", feet: "bk" };
    assert.equal(armourCode(full), "lishb");
  });

  it("places slots in order: head, chest, hands, legs, feet", () => {
    assert.equal(armourCode({ feet: "leather" }), "----l");
    assert.equal(armourCode({ head: "iron" }), "i----");
    assert.equal(armourCode({ hands: "steel" }), "--s--");
    assert.equal(armourCode({ legs: "hound" }), "---h-");
    assert.equal(armourCode({ chest: "bk" }), "-b---");
  });

  it("omits slots not present with a dash", () => {
    assert.equal(armourCode({ head: "leather", legs: "steel" }), "l--s-");
  });
});

/* ================================================================== */
/*  armourFromCode – decoding 5-char string → ArmourLook              */
/* ================================================================== */
describe("armourFromCode", () => {
  it("returns empty object for undefined input", () => {
    assert.deepStrictEqual(armourFromCode(undefined), {});
  });

  it("returns empty object for all-dash code", () => {
    assert.deepStrictEqual(armourFromCode("-----"), {});
  });

  it("round-trips every single-slot style", () => {
    const styles: ArmourStyle[] = ["leather", "iron", "steel", "hound", "bk"];
    const slots = ["head", "chest", "hands", "legs", "feet"] as const;
    for (const slot of slots) {
      for (const style of styles) {
        const look: ArmourLook = { [slot]: style };
        assert.deepStrictEqual(armourFromCode(armourCode(look)), look);
      }
    }
  });

  it("round-trips a full set", () => {
    const full: ArmourLook = { head: "leather", chest: "iron", hands: "steel", legs: "hound", feet: "bk" };
    assert.deepStrictEqual(armourFromCode(armourCode(full)), full);
  });

  it("ignores unknown letters (not in LETTERS)", () => {
    // 'z' is not in "lishb"
    const result = armourFromCode("z----");
    assert.equal(result.head, undefined);
  });

  it("handles short string gracefully (missing positions become undefined)", () => {
    const result = armourFromCode("li");
    assert.equal(result.head, "leather");
    assert.equal(result.chest, "iron");
    assert.equal(result.hands, undefined);
  });
});

/* ================================================================== */
/*  armourLook – ItemDef[] → ArmourLook                               */
/* ================================================================== */
describe("armourLook", () => {
  it("returns empty object for empty array", () => {
    assert.deepStrictEqual(armourLook([]), {});
  });

  it("ignores non-armour items", () => {
    const weapon = { id: "sword_iron", kind: "weapon", slot: "hand" } as unknown as ItemDef;
    assert.deepStrictEqual(armourLook([weapon]), {});
  });

  it("reads style from set property when present", () => {
    const item = mkArmour("arm_custom_chest", "chest", "iron");
    assert.deepStrictEqual(armourLook([item]), { chest: "iron" });
  });

  it("reads style from id for plain leather armour (arm_leather_<slot>)", () => {
    const item = mkArmour("arm_leather_head", "head");
    assert.deepStrictEqual(armourLook([item]), { head: "leather" });
  });

  it("reads style from id for plain iron armour", () => {
    const item = mkArmour("arm_iron_feet", "feet");
    assert.deepStrictEqual(armourLook([item]), { feet: "iron" });
  });

  it("reads style from id for plain steel armour", () => {
    const item = mkArmour("arm_steel_legs", "legs");
    assert.deepStrictEqual(armourLook([item]), { legs: "steel" });
  });

  it("maps home_bronze → bronze via STYLE_OF", () => {
    const item = mkArmour("arm_home_bronze_chest", "chest");
    assert.deepStrictEqual(armourLook([item]), { chest: "bronze" });
  });

  it("maps home_silver → silver via STYLE_OF", () => {
    const item = mkArmour("arm_home_silver_hands", "hands");
    assert.deepStrictEqual(armourLook([item]), { hands: "silver" });
  });

  it("maps home_gold → gold via STYLE_OF", () => {
    const item = mkArmour("arm_home_gold_head", "head");
    assert.deepStrictEqual(armourLook([item]), { head: "gold" });
  });

  it("maps home_hardened → leather via STYLE_OF", () => {
    const item = mkArmour("arm_home_hardened_legs", "legs");
    assert.deepStrictEqual(armourLook([item]), { legs: "leather" });
  });

  it("maps home_rivet → iron via STYLE_OF", () => {
    const item = mkArmour("arm_home_rivet_feet", "feet");
    assert.deepStrictEqual(armourLook([item]), { feet: "iron" });
  });

  it("maps home_hound → hound via STYLE_OF", () => {
    const item = mkArmour("arm_home_hound_chest", "chest");
    assert.deepStrictEqual(armourLook([item]), { chest: "hound" });
  });

  it("maps hunter → leather via STYLE_OF", () => {
    const item = mkArmour("arm_hunter_feet", "feet");
    assert.deepStrictEqual(armourLook([item]), { feet: "leather" });
  });

  it("gives the hunter bracers their own studded look", () => {
    assert.deepStrictEqual(armourLook([mkArmour("arm_hunter_hands", "hands")]), { hands: "studded" });
  });

  it("maps gi → grave via STYLE_OF", () => {
    const item = mkArmour("arm_gi_head", "head");
    assert.deepStrictEqual(armourLook([item]), { head: "grave" });
  });

  it("ignores armour with unrecognised slot", () => {
    const item = mkArmour("arm_leather_shoulders", "shoulders");
    assert.deepStrictEqual(armourLook([item]), {});
  });

  it("ignores armour with unrecognised style", () => {
    const item = mkArmour("arm_mythril_head", "head");
    assert.deepStrictEqual(armourLook([item]), {});
  });

  it("set property takes priority over id-derived style", () => {
    // id says leather, set says steel
    const item = mkArmour("arm_leather_chest", "chest", "steel");
    assert.deepStrictEqual(armourLook([item]), { chest: "steel" });
  });

  it("later item for same slot overwrites earlier", () => {
    const a = mkArmour("arm_leather_head", "head");
    const b = mkArmour("arm_iron_head", "head");
    const result = armourLook([a, b]);
    assert.equal(result.head, "iron");
  });

  it("assembles a full set from five different items", () => {
    const items = [
      mkArmour("arm_leather_head", "head"),
      mkArmour("arm_iron_chest", "chest"),
      mkArmour("arm_steel_hands", "hands"),
      mkArmour("arm_home_hound_legs", "legs"),
      mkArmour("arm_gi_feet", "feet"),
    ];
    const result = armourLook(items);
    assert.deepStrictEqual(result, { head: "leather", chest: "iron", hands: "steel", legs: "hound", feet: "grave" });
  });
});

/* ================================================================== */
/*  Round-trip: armourLook → armourCode → armourFromCode               */
/* ================================================================== */
describe("full round-trip", () => {
  it("round-trips a mixed set through all three functions", () => {
    const items = [
      mkArmour("arm_steel_head", "head"),
      mkArmour("arm_home_hound_feet", "feet"),
    ];
    const look = armourLook(items);
    const code = armourCode(look);
    const decoded = armourFromCode(code);
    assert.deepStrictEqual(decoded, look);
    assert.equal(code, "s---h");
  });

  it("empty inventory round-trips to all dashes and back to empty", () => {
    const look = armourLook([]);
    const code = armourCode(look);
    const decoded = armourFromCode(code);
    assert.equal(code, "-----");
    assert.deepStrictEqual(decoded, {});
  });
});
