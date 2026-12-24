import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  BAG_CATS,
  RESOURCE_IDS,
  bagCategory,
  inBagCategory,
} from "./bagCategory.ts";
import type { BagCat } from "./bagCategory.ts";

/* ------------------------------------------------------------------ */
/*  BAG_CATS constant                                                  */
/* ------------------------------------------------------------------ */
describe("BAG_CATS", () => {
  test("has exactly 8 entries", () => {
    assert.equal(BAG_CATS.length, 8);
  });

  test("first entry is the 'all' catch-all", () => {
    const [cat, label, icon] = BAG_CATS[0];
    assert.equal(cat, "all");
    assert.equal(label, "All");
    assert.equal(icon, "");
  });

  test("every entry is a 3-tuple of [string, string, string]", () => {
    for (const entry of BAG_CATS) {
      assert.equal(entry.length, 3);
      for (const v of entry) {
        assert.equal(typeof v, "string");
      }
    }
  });

  test("category ids are unique", () => {
    const ids = BAG_CATS.map(([c]) => c);
    assert.equal(new Set(ids).size, ids.length);
  });

  test("category ids match the expected set", () => {
    const expected: BagCat[] = [
      "all", "weapons", "armour", "consumables",
      "materials", "resources", "quest", "misc",
    ];
    assert.deepStrictEqual(BAG_CATS.map(([c]) => c), expected);
  });

  test("labels are non-empty strings", () => {
    for (const [, label] of BAG_CATS) {
      assert.ok(label.length > 0, `label should be non-empty`);
    }
  });

  test("only 'all' has an empty icon string", () => {
    for (const [cat, , icon] of BAG_CATS) {
      if (cat === "all") {
        assert.equal(icon, "");
      } else {
        assert.ok(icon.length > 0, `${cat} should have a non-empty icon`);
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/*  RESOURCE_IDS constant                                              */
/* ------------------------------------------------------------------ */
describe("RESOURCE_IDS", () => {
  test("is a Set", () => {
    assert.ok(RESOURCE_IDS instanceof Set);
  });

  test("contains expected raw-gathering items", () => {
    const expected = [
      "mat_wood", "mat_flint", "mat_fibre", "mat_stone",
      "mat_copper", "mat_iron", "mat_coal", "mat_wheat",
      "mat_black_iron", "mat_grave_iron", "mat_tin",
      "mat_silver", "mat_gold", "mat_oak", "mat_ironwood",
      "mat_soil", "mat_sand", "mat_clay", "mat_gravel", "mat_granite", "mat_slate", "mat_basalt",
      "herb_marigold", "herb_rotcap", "herb_widowsveil",
      "gem_amethyst", "gem_sapphire", "gem_ruby",
    ];
    for (const id of expected) {
      assert.ok(RESOURCE_IDS.has(id), `RESOURCE_IDS should contain ${id}`);
    }
    assert.equal(RESOURCE_IDS.size, expected.length);
  });

  test("does not contain non-resource mat ids", () => {
    assert.ok(!RESOURCE_IDS.has("mat_steel"));
    assert.ok(!RESOURCE_IDS.has("mat_leather"));
    assert.ok(!RESOURCE_IDS.has(""));
  });
});

/* ------------------------------------------------------------------ */
/*  bagCategory()                                                      */
/* ------------------------------------------------------------------ */
describe("bagCategory", () => {
  test("maps 'weapon' kind to 'weapons'", () => {
    assert.equal(bagCategory("weapon", "wpn_graveiron_sword"), "weapons");
    assert.equal(bagCategory("weapon", "anything"), "weapons");
  });

  test("maps 'armour' kind to 'armour'", () => {
    assert.equal(bagCategory("armour", "arm_gi_chest"), "armour");
    assert.equal(bagCategory("armour", ""), "armour");
  });

  test("maps 'consumable' kind to 'consumables'", () => {
    assert.equal(bagCategory("consumable", "cons_bandage"), "consumables");
    assert.equal(bagCategory("consumable", "unknown"), "consumables");
  });

  test("maps 'key' kind to 'quest'", () => {
    assert.equal(bagCategory("key", "key_crown_shard"), "quest");
    assert.equal(bagCategory("key", "key_other"), "quest");
  });

  test("maps 'mat' kind + resource id to 'resources'", () => {
    for (const id of RESOURCE_IDS) {
      assert.equal(bagCategory("mat", id), "resources", `mat/${id} should be resources`);
    }
  });

  test("maps 'mat' kind + non-resource id to 'materials'", () => {
    assert.equal(bagCategory("mat", "mat_steel"), "materials");
    assert.equal(bagCategory("mat", "mat_leather"), "materials");
    assert.equal(bagCategory("mat", ""), "materials");
    assert.equal(bagCategory("mat", "unknown"), "materials");
  });

  test("maps unknown kinds to 'misc'", () => {
    assert.equal(bagCategory("trinket", "trk_hound_bell"), "misc");
    assert.equal(bagCategory("", ""), "misc");
    assert.equal(bagCategory("foo", "bar"), "misc");
  });

  test("never returns 'all'", () => {
    const kinds = ["weapon", "armour", "consumable", "mat", "key", "", "other"];
    for (const kind of kinds) {
      assert.notEqual(bagCategory(kind, "x"), "all");
    }
  });

  test("is deterministic for the same inputs", () => {
    const a = bagCategory("mat", "mat_wood");
    const b = bagCategory("mat", "mat_wood");
    assert.equal(a, b);
  });

  test("id is irrelevant for non-mat kinds", () => {
    // Changing the id should not affect the result for weapon/armour/consumable/key/unknown
    assert.equal(bagCategory("weapon", "mat_wood"), "weapons");
    assert.equal(bagCategory("armour", "mat_wood"), "armour");
    assert.equal(bagCategory("consumable", "mat_wood"), "consumables");
    assert.equal(bagCategory("key", "mat_wood"), "quest");
    assert.equal(bagCategory("other", "mat_wood"), "misc");
  });
});

/* ------------------------------------------------------------------ */
/*  inBagCategory()                                                    */
/* ------------------------------------------------------------------ */
describe("inBagCategory", () => {
  test("'all' matches every kind/id combination", () => {
    assert.ok(inBagCategory("all", "weapon", "wpn_graveiron_sword"));
    assert.ok(inBagCategory("all", "armour", "arm_gi_chest"));
    assert.ok(inBagCategory("all", "consumable", "cons_bandage"));
    assert.ok(inBagCategory("all", "mat", "mat_wood"));
    assert.ok(inBagCategory("all", "mat", "mat_steel"));
    assert.ok(inBagCategory("all", "key", "key_crown_shard"));
    assert.ok(inBagCategory("all", "", ""));
    assert.ok(inBagCategory("all", "unknown", "whatever"));
  });

  test("returns true when specific category matches", () => {
    assert.ok(inBagCategory("weapons", "weapon", "wpn_x"));
    assert.ok(inBagCategory("armour", "armour", "arm_x"));
    assert.ok(inBagCategory("consumables", "consumable", "cons_x"));
    assert.ok(inBagCategory("resources", "mat", "mat_wood"));
    assert.ok(inBagCategory("materials", "mat", "mat_steel"));
    assert.ok(inBagCategory("quest", "key", "key_x"));
    assert.ok(inBagCategory("misc", "trinket", "trk_x"));
  });

  test("returns false when specific category does not match", () => {
    assert.ok(!inBagCategory("weapons", "armour", "arm_x"));
    assert.ok(!inBagCategory("armour", "weapon", "wpn_x"));
    assert.ok(!inBagCategory("consumables", "mat", "mat_wood"));
    assert.ok(!inBagCategory("resources", "mat", "mat_steel"));
    assert.ok(!inBagCategory("materials", "mat", "mat_wood"));
    assert.ok(!inBagCategory("quest", "weapon", "wpn_x"));
    assert.ok(!inBagCategory("misc", "weapon", "wpn_x"));
  });

  test("resources vs materials boundary is respected", () => {
    // mat_wood is a resource
    assert.ok(inBagCategory("resources", "mat", "mat_wood"));
    assert.ok(!inBagCategory("materials", "mat", "mat_wood"));
    // mat_steel is a material
    assert.ok(inBagCategory("materials", "mat", "mat_steel"));
    assert.ok(!inBagCategory("resources", "mat", "mat_steel"));
  });

  test("is deterministic for the same inputs", () => {
    const a = inBagCategory("weapons", "weapon", "wpn_x");
    const b = inBagCategory("weapons", "weapon", "wpn_x");
    assert.equal(a, b);
  });

  test("empty strings fall through to misc", () => {
    assert.ok(inBagCategory("misc", "", ""));
    assert.ok(!inBagCategory("weapons", "", ""));
  });
});
