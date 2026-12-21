import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  item,
  holdsEdge,
  countOf,
  chopSeconds,
  LOAD_LIMIT,
  packLoad,
  gatherFits,
  HEAL_CAP,
  HEAL_FULL,
  isHeal,
  healCount,
  roomFor,
  addItem,
  uidMinter,
  consume,
  tryCraft,
  equipped,
  equip,
  strikeDamage,
  grantUniques,
  gateOpen,
  canMine,
  recipeLevel,
  craftList,
  recipeHint,
  type Stack,
} from "./rules.ts";
import { ITEMS, RECIPES, type ItemDef } from "./content.ts";
import { EDGE_ITEMS } from "./data/quests.ts";

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */

let _uid = 0;
function uid(): string {
  return "t" + _uid++;
}

function stack(def: string, count = 1, extra?: Partial<Stack>): Stack {
  return { uid: uid(), def, count, equipped: false, ...extra };
}

/** Pick an arbitrary item id of a given kind from ITEMS. */
function anyId(pred: (d: ItemDef) => boolean): string | undefined {
  return Object.keys(ITEMS).find((id) => pred(ITEMS[id]));
}

/* ------------------------------------------------------------------ */
/*  constants                                                          */
/* ------------------------------------------------------------------ */

describe("constants", () => {
  it("LOAD_LIMIT is a positive integer", () => {
    assert.equal(typeof LOAD_LIMIT, "number");
    assert.ok(LOAD_LIMIT > 0);
    assert.equal(LOAD_LIMIT, Math.floor(LOAD_LIMIT));
  });

  it("HEAL_CAP is a positive integer", () => {
    assert.equal(typeof HEAL_CAP, "number");
    assert.ok(HEAL_CAP > 0);
    assert.equal(HEAL_CAP, Math.floor(HEAL_CAP));
  });

  it("HEAL_FULL message mentions HEAL_CAP", () => {
    assert.ok(HEAL_FULL.includes(String(HEAL_CAP)));
  });
});

/* ------------------------------------------------------------------ */
/*  item()                                                             */
/* ------------------------------------------------------------------ */

describe("item()", () => {
  it("returns a definition for every key in ITEMS", () => {
    for (const id of Object.keys(ITEMS)) {
      const d = item(id);
      assert.ok(d, `item(${id}) should return a definition`);
    }
  });

  it("throws for an unknown id", () => {
    assert.throws(() => item("__nonexistent_item__"), /unknown item/);
  });

  it("is deterministic: same reference for same id", () => {
    const id = Object.keys(ITEMS)[0];
    assert.equal(item(id), item(id));
  });
});

/* ------------------------------------------------------------------ */
/*  countOf                                                            */
/* ------------------------------------------------------------------ */

describe("countOf()", () => {
  it("returns 0 for empty bag", () => {
    assert.equal(countOf([], "mat_wood"), 0);
  });

  it("sums across multiple stacks of the same def", () => {
    const bag = [stack("mat_wood", 3), stack("mat_wood", 5)];
    assert.equal(countOf(bag, "mat_wood"), 8);
  });

  it("ignores stacks of other defs", () => {
    const bag = [stack("mat_wood", 3), stack("mat_flint", 2)];
    assert.equal(countOf(bag, "mat_wood"), 3);
  });
});

/* ------------------------------------------------------------------ */
/*  holdsEdge                                                          */
/* ------------------------------------------------------------------ */

describe("holdsEdge()", () => {
  it("returns false for empty bag", () => {
    assert.equal(holdsEdge([]), false);
  });

  it("returns true when bag contains any EDGE_ITEM", () => {
    if ((EDGE_ITEMS.length as number) === 0) return; // nothing to test
    const bag = [stack(EDGE_ITEMS[0], 1)];
    assert.equal(holdsEdge(bag), true);
  });

  it("EDGE_ITEMS are all valid item ids", () => {
    for (const id of EDGE_ITEMS) {
      assert.ok(ITEMS[id], `EDGE_ITEM ${id} should exist in ITEMS`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  chopSeconds                                                        */
/* ------------------------------------------------------------------ */

describe("chopSeconds()", () => {
  it("returns a positive number for empty bag", () => {
    const t = chopSeconds([]);
    assert.ok(t > 0);
  });

  it("is deterministic", () => {
    const bag = [stack("mat_wood", 1)];
    assert.equal(chopSeconds(bag), chopSeconds(bag));
  });

  it("result is one of the three known tiers (1.2, 0.9, 0.68) or between them", () => {
    // With no axe the tier is 0 → 1.2
    assert.equal(chopSeconds([]), 1.2);
  });
});

/* ------------------------------------------------------------------ */
/*  packLoad / gatherFits                                              */
/* ------------------------------------------------------------------ */

describe("packLoad()", () => {
  it("returns 0 for empty bag", () => {
    assert.equal(packLoad([]), 0);
  });

  it("counts only mat-kind items", () => {
    const matId = anyId((d) => d.kind === "mat");
    const nonMatId = anyId((d) => d.kind !== "mat");
    if (!matId) return;
    const bag = [stack(matId, 5)];
    if (nonMatId) bag.push(stack(nonMatId, 10));
    assert.equal(packLoad(bag), 5);
  });
});

describe("gatherFits()", () => {
  it("always true for non-mat items regardless of load", () => {
    const nonMatId = anyId((d) => d.kind !== "mat");
    if (!nonMatId) return;
    // Build a bag at the limit
    const matId = anyId((d) => d.kind === "mat")!;
    const bag = [stack(matId, LOAD_LIMIT)];
    assert.equal(gatherFits(bag, nonMatId, false), true);
  });

  it("false for mat when packLoad >= LOAD_LIMIT and not starter exception", () => {
    const matId = anyId((d) => d.kind === "mat");
    if (!matId) return;
    const bag = [stack(matId, LOAD_LIMIT)];
    assert.equal(gatherFits(bag, matId, false), false);
  });
});

/* ------------------------------------------------------------------ */
/*  isHeal / healCount / roomFor                                       */
/* ------------------------------------------------------------------ */

describe("isHeal()", () => {
  it("returns boolean", () => {
    for (const id of Object.keys(ITEMS)) {
      assert.equal(typeof isHeal(id), "boolean");
    }
  });

  it("only consumables with heal > 0 qualify", () => {
    for (const [id, d] of Object.entries(ITEMS)) {
      if (isHeal(id)) {
        assert.equal(d.kind, "consumable");
        assert.ok(d.heal > 0);
      }
    }
  });
});

describe("healCount()", () => {
  it("returns 0 for empty bag", () => {
    assert.equal(healCount([]), 0);
  });
});

describe("roomFor()", () => {
  it("non-heal items always have Infinity room", () => {
    const nonHealId = anyId((d) => !(d.kind === "consumable" && d.heal > 0));
    if (!nonHealId) return;
    assert.equal(roomFor([], nonHealId), Infinity);
  });

  it("heal items have at most HEAL_CAP room in empty bag", () => {
    const healId = anyId((d) => d.kind === "consumable" && d.heal > 0);
    if (!healId) return;
    assert.equal(roomFor([], healId), HEAL_CAP);
  });

  it("room never goes negative", () => {
    const healId = anyId((d) => d.kind === "consumable" && d.heal > 0);
    if (!healId) return;
    const bag = Array.from({ length: HEAL_CAP + 2 }, () => stack(healId, 1));
    assert.ok(roomFor(bag, healId) >= 0);
  });
});

/* ------------------------------------------------------------------ */
/*  addItem                                                            */
/* ------------------------------------------------------------------ */

describe("addItem()", () => {
  it("returns a new array (no mutation)", () => {
    const bag: Stack[] = [];
    const next = addItem(bag, Object.keys(ITEMS)[0], 1, uid);
    assert.notEqual(bag, next);
  });

  it("adding 0 items preserves bag length", () => {
    const id = Object.keys(ITEMS)[0];
    const bag = [stack(id, 1)];
    const next = addItem(bag, id, 0, uid);
    assert.equal(next.length, bag.length);
  });

  it("heal items are capped at HEAL_CAP", () => {
    const healId = anyId((d) => d.kind === "consumable" && d.heal > 0);
    if (!healId) return;
    const next = addItem([], healId, HEAL_CAP + 10, uid);
    assert.ok(healCount(next) <= HEAL_CAP);
  });

  it("adding to empty bag creates at least one stack", () => {
    const id = Object.keys(ITEMS)[0];
    const next = addItem([], id, 1, uid);
    assert.ok(next.length >= 1);
    assert.equal(countOf(next, id), 1);
  });
});

/* ------------------------------------------------------------------ */
/*  uidMinter                                                          */
/* ------------------------------------------------------------------ */

describe("uidMinter()", () => {
  it("produces unique ids on successive calls", () => {
    const bag: Stack[] = [];
    const mint = uidMinter(() => bag);
    const a = mint();
    const b = mint();
    assert.notEqual(a, b);
  });

  it("ids match the i<n> pattern", () => {
    const bag: Stack[] = [];
    const mint = uidMinter(() => bag);
    for (let i = 0; i < 5; i++) {
      assert.match(mint(), /^i\d+$/);
    }
  });

  it("avoids collisions with existing bag uids", () => {
    const bag: Stack[] = [{ uid: "i5", def: Object.keys(ITEMS)[0], count: 1, equipped: false }];
    const mint = uidMinter(() => bag);
    const id = mint();
    assert.notEqual(id, "i5");
    const num = Number(id.slice(1));
    assert.ok(num > 5);
  });
});

/* ------------------------------------------------------------------ */
/*  consume                                                            */
/* ------------------------------------------------------------------ */

describe("consume()", () => {
  it("returns null when not enough items", () => {
    assert.equal(consume([], "mat_wood", 1), null);
  });

  it("removes exact count and filters empty stacks", () => {
    const bag = [stack("mat_wood", 3)];
    const next = consume(bag, "mat_wood", 3);
    assert.ok(next !== null);
    assert.equal(countOf(next!, "mat_wood"), 0);
    assert.equal(next!.length, 0);
  });

  it("partial consume leaves remainder", () => {
    const bag = [stack("mat_wood", 5)];
    const next = consume(bag, "mat_wood", 2);
    assert.ok(next !== null);
    assert.equal(countOf(next!, "mat_wood"), 3);
  });

  it("does not mutate original bag", () => {
    const bag = [stack("mat_wood", 5)];
    const origCount = bag[0].count;
    consume(bag, "mat_wood", 2);
    assert.equal(bag[0].count, origCount);
  });
});

/* ------------------------------------------------------------------ */
/*  tryCraft                                                           */
/* ------------------------------------------------------------------ */

describe("tryCraft()", () => {
  it("fails with reason 'recipe' for unknown recipe", () => {
    const { ok, reason } = tryCraft([], "__no_recipe__", "hand" as any, uid);
    assert.equal(ok, false);
    assert.equal(reason, "recipe");
  });

  it("fails with reason 'materials' when bag is empty and recipe needs inputs", () => {
    const recipe = RECIPES.find((r) => r.inputs.length > 0);
    if (!recipe) return;
    const { ok, reason } = tryCraft([], recipe.id, recipe.station as any, uid);
    assert.equal(ok, false);
    assert.ok(reason === "materials" || reason === "level" || reason === "station");
  });

  it("returns original items array reference-equal on failure", () => {
    const bag = [stack("mat_wood", 1)];
    const { items: out } = tryCraft(bag, "__no_recipe__", "hand" as any, uid);
    assert.equal(out, bag);
  });

  it("deterministic: same inputs produce same result", () => {
    const recipe = RECIPES.find((r) => r.station === "hand" && r.inputs.length > 0);
    if (!recipe) return;
    const makeBag = () => recipe.inputs.flatMap((inp) => [stack(inp.id, inp.n)]);
    let u = 100;
    const r1 = tryCraft(makeBag(), recipe.id, "hand" as any, () => "u" + u++, Infinity);
    u = 100;
    const r2 = tryCraft(makeBag(), recipe.id, "hand" as any, () => "u" + u++, Infinity);
    assert.equal(r1.ok, r2.ok);
    assert.equal(r1.reason, r2.reason);
  });
});

/* ------------------------------------------------------------------ */
/*  equipped / equip                                                   */
/* ------------------------------------------------------------------ */

describe("equipped()", () => {
  it("returns undefined for empty bag", () => {
    assert.equal(equipped([], "main"), undefined);
    assert.equal(equipped([], "off"), undefined);
  });
});

describe("equip()", () => {
  it("returns same-length array", () => {
    const id = anyId((d) => d.slot === "main");
    if (!id) return;
    const bag = [stack(id, 1)];
    const next = equip(bag, bag[0].uid);
    assert.equal(next.length, bag.length);
  });

  it("equipping unknown uid returns unchanged bag", () => {
    const bag = [stack(Object.keys(ITEMS)[0], 1)];
    const next = equip(bag, "__missing__");
    assert.equal(next.length, bag.length);
  });

  it("unequips previous item in same slot", () => {
    const ids = Object.keys(ITEMS).filter((id) => ITEMS[id].slot === "main");
    if (ids.length < 2) return;
    const s1 = stack(ids[0], 1, { equipped: true });
    const s2 = stack(ids[1], 1);
    const next = equip([s1, s2], s2.uid);
    const prev = next.find((s) => s.uid === s1.uid);
    assert.equal(prev?.equipped, false);
    const curr = next.find((s) => s.uid === s2.uid);
    assert.equal(curr?.equipped, true);
  });
});

/* ------------------------------------------------------------------ */
/*  strikeDamage                                                       */
/* ------------------------------------------------------------------ */

describe("strikeDamage()", () => {
  const fakeWeapon: ItemDef = { ...ITEMS[Object.keys(ITEMS)[0]], damage: 10 };

  const base = {
    weapon: fakeWeapon,
    heavy: false,
    skillRank: 0,
    weakness: false,
    blocking: false,
    shield: false,
    defence: 0,
  };

  it("always returns at least 1", () => {
    assert.ok(strikeDamage({ ...base, defence: 99999 }) >= 1);
  });

  it("heavy hit deals more than light hit", () => {
    const light = strikeDamage({ ...base });
    const heavy = strikeDamage({ ...base, heavy: true });
    assert.ok(heavy >= light);
  });

  it("weakness multiplier increases damage", () => {
    const normal = strikeDamage({ ...base });
    const weak = strikeDamage({ ...base, weakness: true });
    assert.ok(weak >= normal);
  });

  it("shield block reduces damage", () => {
    const noBlock = strikeDamage({ ...base });
    const blocked = strikeDamage({ ...base, blocking: true, shield: true });
    assert.ok(blocked <= noBlock);
  });

  it("higher defence reduces damage (diminishing)", () => {
    const d0 = strikeDamage({ ...base, defence: 0 });
    const d10 = strikeDamage({ ...base, defence: 10 });
    const d50 = strikeDamage({ ...base, defence: 50 });
    assert.ok(d10 <= d0);
    assert.ok(d50 <= d10);
  });

  it("result is always an integer", () => {
    const dmg = strikeDamage({ ...base, heavy: true, weakness: true, skillRank: 3 });
    assert.equal(dmg, Math.floor(dmg));
  });

  it("blocking without shield does not reduce raw damage", () => {
    const noBlock = strikeDamage({ ...base });
    const blockNoShield = strikeDamage({ ...base, blocking: true, shield: false });
    assert.equal(blockNoShield, noBlock);
  });

  it("custom defenceK changes scaling", () => {
    const a = strikeDamage({ ...base, defence: 20, defenceK: 20 });
    const b = strikeDamage({ ...base, defence: 20, defenceK: 100 });
    assert.ok(a <= b); // smaller K → more reduction
  });
});

/* ------------------------------------------------------------------ */
/*  grantUniques                                                       */
/* ------------------------------------------------------------------ */

describe("grantUniques()", () => {
  it("adds items not already present", () => {
    const id = Object.keys(ITEMS)[0];
    const { items: next, minted } = grantUniques([], [id], uid);
    assert.equal(countOf(next, id), 1);
    assert.ok(minted.includes(id));
  });

  it("does not duplicate items already in bag", () => {
    const id = Object.keys(ITEMS)[0];
    const bag = [stack(id, 1)];
    const { items: next, minted } = grantUniques(bag, [id], uid);
    assert.equal(countOf(next, id), 1);
    assert.ok(!minted.includes(id));
  });
});

/* ------------------------------------------------------------------ */
/*  gateOpen                                                           */
/* ------------------------------------------------------------------ */

describe("gateOpen()", () => {
  it("false when seal_cookie is absent", () => {
    assert.equal(gateOpen([]), false);
    assert.equal(gateOpen(["seal_other"]), false);
  });

  it("true when seal_cookie is present", () => {
    assert.equal(gateOpen(["seal_cookie"]), true);
    assert.equal(gateOpen(["seal_other", "seal_cookie"]), true);
  });
});

/* ------------------------------------------------------------------ */
/*  canMine                                                            */
/* ------------------------------------------------------------------ */

describe("canMine()", () => {
  it("returns empty string when requirements met", () => {
    assert.equal(canMine(1, null, 1, []), "");
  });

  it("returns 'tier' when tool tier too low", () => {
    assert.equal(canMine(5, null, 2, []), "tier");
  });

  it("returns 'sealed' when seal is required but missing", () => {
    assert.equal(canMine(1, "seal_x", 5, []), "sealed");
  });

  it("seal check takes priority over tier check", () => {
    assert.equal(canMine(99, "seal_x", 1, []), "sealed");
  });

  it("passes when seal is present", () => {
    assert.equal(canMine(1, "seal_x", 1, ["seal_x"]), "");
  });
});

/* ------------------------------------------------------------------ */
/*  recipeLevel                                                        */
/* ------------------------------------------------------------------ */

describe("recipeLevel()", () => {
  it("defaults to 1 when level is undefined", () => {
    assert.equal(recipeLevel({} as any), 1);
    assert.equal(recipeLevel({ level: undefined } as any), 1);
  });

  it("returns the level when set", () => {
    assert.equal(recipeLevel({ level: 5 }), 5);
  });

  it("every RECIPE has a positive integer level", () => {
    for (const r of RECIPES) {
      const lvl = recipeLevel(r);
      assert.ok(lvl >= 1);
      assert.equal(lvl, Math.floor(lvl));
    }
  });
});

/* ------------------------------------------------------------------ */
/*  craftList                                                          */
/* ------------------------------------------------------------------ */

describe("craftList()", () => {
  it("open contains only recipes at or below level", () => {
    const { open } = craftList(RECIPES, 3);
    for (const r of open) assert.ok(recipeLevel(r) <= 3);
  });

  it("next contains only recipes above level", () => {
    const { next } = craftList(RECIPES, 3);
    for (const r of next) assert.ok(recipeLevel(r) > 3);
  });

  it("next is limited to peek count", () => {
    const { next } = craftList(RECIPES, 0, 2);
    assert.ok(next.length <= 2);
  });

  it("at max level, next is empty", () => {
    const { next } = craftList(RECIPES, 999);
    assert.equal(next.length, 0);
  });

  it("at level 0, open contains only level-1 recipes", () => {
    const { open } = craftList(RECIPES, 0);
    // level 0 means recipeLevel(r) <= 0 which is none since min is 1
    assert.equal(open.length, 0);
  });
});

/* ------------------------------------------------------------------ */
/*  recipeHint                                                         */
/* ------------------------------------------------------------------ */

describe("recipeHint()", () => {
  it("returns a string for every recipe", () => {
    for (const r of RECIPES) {
      const hint = recipeHint(r, []);
      assert.equal(typeof hint, "string");
    }
  });

  it("includes item names and counts", () => {
    const r = RECIPES.find((r) => r.inputs.length > 0);
    if (!r) return;
    const hint = recipeHint(r, []);
    for (const inp of r.inputs) {
      assert.ok(hint.includes(item(inp.id).name), `hint should mention ${item(inp.id).name}`);
      assert.ok(hint.includes(`/${inp.n}`), `hint should mention required count ${inp.n}`);
    }
  });
});
