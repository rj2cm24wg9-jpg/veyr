import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { ITEMS, RECIPES, type ItemDef, type RecipeDef } from "./items.ts";
import {
  ARCHER_PATH,
  isBow,
  bowRecipe,
  nextBow,
  bowRank,
} from "./archery.ts";

describe("ARCHER_PATH basics", () => {
  it("is a non-empty array", () => {
    assert.ok(Array.isArray(ARCHER_PATH));
    assert.ok(ARCHER_PATH.length > 0, "path must contain at least one bow");
  });

  it("contains no duplicates", () => {
    const set = new Set(ARCHER_PATH);
    assert.equal(set.size, ARCHER_PATH.length, "duplicate ids in ARCHER_PATH");
  });

  it("every id is a non-empty string", () => {
    for (const id of ARCHER_PATH) {
      assert.equal(typeof id, "string");
      assert.ok(id.length > 0, "empty string in ARCHER_PATH");
    }
  });

  it("every id starts with the wpn_ prefix", () => {
    for (const id of ARCHER_PATH) {
      assert.ok(id.startsWith("wpn_"), `${id} does not start with wpn_`);
    }
  });
});

describe("ARCHER_PATH ↔ ITEMS registry", () => {
  it("every path id exists in ITEMS", () => {
    for (const id of ARCHER_PATH) {
      assert.ok(ITEMS[id], `${id} missing from ITEMS`);
    }
  });

  it("every path item has family === 'bow'", () => {
    for (const id of ARCHER_PATH) {
      const def = ITEMS[id];
      assert.equal(def.family, "bow", `${id} family should be 'bow'`);
    }
  });

  it("every path item has a non-empty name", () => {
    for (const id of ARCHER_PATH) {
      const def = ITEMS[id];
      assert.ok(
        typeof def.name === "string" && def.name.trim().length > 0,
        `${id} has empty/missing name`,
      );
    }
  });
});

describe("ARCHER_PATH ↔ RECIPES chain", () => {
  it("every bow after the first has a recipe whose output is that bow", () => {
    for (let i = 1; i < ARCHER_PATH.length; i++) {
      const id = ARCHER_PATH[i];
      const recipe = RECIPES.find((r) => r.out === id);
      assert.ok(recipe, `no recipe produces ${id}`);
    }
  });

  it("every upgrade recipe consumes the previous bow on the path", () => {
    for (let i = 1; i < ARCHER_PATH.length; i++) {
      const id = ARCHER_PATH[i];
      const prev = ARCHER_PATH[i - 1];
      const recipe = RECIPES.find((r) => r.out === id)!;
      const inputIds = recipe.inputs.map((ing: { id: string }) => ing.id);
      assert.ok(
        inputIds.includes(prev),
        `recipe for ${id} should consume ${prev}`,
      );
    }
  });

  it("the first bow also has a recipe (initial craft)", () => {
    const first = ARCHER_PATH[0];
    const recipe = RECIPES.find((r) => r.out === first);
    assert.ok(recipe, `no recipe produces the starter bow ${first}`);
  });
});

describe("isBow()", () => {
  it("returns true for items with family 'bow'", () => {
    assert.equal(isBow({ family: "bow" }), true);
  });

  it("returns false for other families", () => {
    assert.equal(isBow({ family: "sword" } as any), false);
    assert.equal(isBow({ family: "armor" } as any), false);
  });

  it("returns false for undefined", () => {
    assert.equal(isBow(undefined), false);
  });

  it("agrees with ITEMS for every path entry", () => {
    for (const id of ARCHER_PATH) {
      assert.equal(isBow(ITEMS[id]), true, `isBow should be true for ${id}`);
    }
  });
});

describe("bowRecipe()", () => {
  it("returns a recipe for every ARCHER_PATH id", () => {
    for (const id of ARCHER_PATH) {
      const r = bowRecipe(id);
      assert.ok(r, `bowRecipe('${id}') returned undefined`);
      assert.equal(r!.out, id);
    }
  });

  it("returns undefined for an unknown id", () => {
    assert.equal(bowRecipe("wpn_nonexistent_bow_xyz"), undefined);
  });

  it("returns undefined for an empty string", () => {
    assert.equal(bowRecipe(""), undefined);
  });
});

describe("nextBow()", () => {
  it("returns the correct next item and recipe for each non-final bow", () => {
    for (let i = 0; i < ARCHER_PATH.length - 1; i++) {
      const id = ARCHER_PATH[i];
      const result = nextBow(id);
      assert.ok(result, `nextBow('${id}') should not be null`);
      const expectedNextId = ARCHER_PATH[i + 1];
      assert.equal(result!.item, ITEMS[expectedNextId]);
      assert.equal(result!.recipe.out, expectedNextId);
    }
  });

  it("returns null for the final bow on the path", () => {
    const last = ARCHER_PATH[ARCHER_PATH.length - 1];
    assert.equal(nextBow(last), null);
  });

  it("returns null for an id not on the path", () => {
    assert.equal(nextBow("wpn_nonexistent_bow_xyz"), null);
    assert.equal(nextBow(""), null);
  });
});

describe("bowRank()", () => {
  it("returns 1-based rank for every path entry", () => {
    for (let i = 0; i < ARCHER_PATH.length; i++) {
      assert.equal(bowRank(ARCHER_PATH[i]), i + 1);
    }
  });

  it("ranks are strictly monotonically increasing along the path", () => {
    for (let i = 1; i < ARCHER_PATH.length; i++) {
      assert.ok(
        bowRank(ARCHER_PATH[i]) > bowRank(ARCHER_PATH[i - 1]),
        "ranks must be strictly increasing",
      );
    }
  });

  it("returns 0 for an unknown id", () => {
    assert.equal(bowRank("wpn_nonexistent_bow_xyz"), 0);
  });

  it("returns 0 for an empty string", () => {
    assert.equal(bowRank(""), 0);
  });
});

describe("recipe ingredient validity", () => {
  it("every ingredient item referenced by a bow recipe exists in ITEMS", () => {
    for (const id of ARCHER_PATH) {
      const recipe = bowRecipe(id);
      if (!recipe) continue;
      for (const ing of recipe.inputs) {
        assert.ok(
          ITEMS[ing.id],
          `recipe for ${id} references unknown item '${ing.id}'`,
        );
      }
    }
  });

  it("every ingredient quantity is a finite positive integer", () => {
    for (const id of ARCHER_PATH) {
      const recipe = bowRecipe(id);
      if (!recipe) continue;
      for (const ing of recipe.inputs) {
        assert.ok(
          Number.isFinite(ing.n) && Number.isInteger(ing.n) && ing.n > 0,
          `recipe for ${id}: ingredient '${ing.id}' has invalid n ${ing.n}`,
        );
      }
    }
  });
});
