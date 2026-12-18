import assert from "node:assert/strict";
import test from "node:test";
import { ITEMS, RECIPES } from "./content.ts";
import { mayRecall } from "./data/home.ts";
import { LEVEL_CAP } from "./data/progression.ts";
import { QUESTS } from "./data/quests.ts";
import { nodeTool } from "./data/world.ts";
import { HEAL_CAP, LOAD_LIMIT, addItem, canMine, chopSeconds, consume, craftList, equip, gateOpen, gatherFits, grantUniques, healCount, packLoad, recipeLevel, roomFor, strikeDamage, tryCraft, type Stack, uidMinter } from "./rules.ts";

let n = 0;
const uid = () => "u" + ++n;

test("wood nodes use axes and other gatherables use picks", () => {
  assert.equal(nodeTool({ kind: "wood" }), "axe");
  for (const kind of ["flint", "fibre", "stone", "copper", "iron", "coal", "wheat", "marigold", "rotcap", "widowsveil", "blackiron"] as const)
    assert.equal(nodeTool({ kind }), "pick", kind);
});

test("axes shorten a chop by tier; a pick does not", () => {
  const pick = addItem([], "wpn_soulbreaker_pick", 1, uid);
  const iron = addItem(pick, "wpn_iron_axe", 1, uid);
  const grave = addItem(iron, "wpn_graveiron_axe", 1, uid);
  assert.equal(chopSeconds(pick), chopSeconds([]));
  assert.ok(chopSeconds(iron) < chopSeconds(pick));
  assert.ok(chopSeconds(grave) < chopSeconds(iron));
});

test("an overloaded bag keeps existing items and leaves enough starter flint and wood available", () => {
  const items = addItem([], "mat_stone", LOAD_LIMIT + 1, uid);
  const saved = structuredClone(items);
  assert.equal(packLoad(items), LOAD_LIMIT + 1);
  assert.equal(gatherFits(items, "mat_fibre", true), false);
  assert.equal(gatherFits(items, "mat_wood", false), false);
  assert.equal(gatherFits(items, "mat_wood", true), true);
  assert.equal(gatherFits(items, "mat_flint", true), true);
  assert.equal(gatherFits(addItem(items, "mat_flint", 2, uid), "mat_flint", true), false);
  assert.equal(gatherFits(consume(items, "mat_stone", 2)!, "mat_fibre", false), true);
  assert.deepEqual(items, saved);
});

test("recall requires a lull, with no enemy in pursuit or active boss", () => {
  assert.equal(mayRecall(0, false, false), true);
  assert.equal(mayRecall(0.01, false, false), false);
  assert.equal(mayRecall(0, true, false), false);
  assert.equal(mayRecall(0, false, true), false);
});

test("stone knife consumes flint and wood once", () => {
  n = 0;
  let items = addItem([], "mat_flint", 2, uid);
  items = addItem(items, "mat_wood", 1, uid);
  const made = tryCraft(items, "recipe_stone_knife", "hand", uid);
  assert.equal(made.ok, true);
  assert.equal(made.items.filter((s) => s.def === "wpn_stone_knife").length, 1);
  assert.equal(made.items.some((s) => s.def === "mat_flint"), false);
  const again = tryCraft(made.items, "recipe_stone_knife", "bench", uid);
  assert.equal(again.ok, false);
  assert.equal(again.reason, "materials");
});

test("bench recipe rejects an empty hand", () => {
  n = 0;
  let items = addItem([], "mat_flint", 3, uid);
  items = addItem(items, "mat_wood", 2, uid);
  items = addItem(items, "mat_fibre", 1, uid);
  const hand = tryCraft(items, "recipe_stone_pick", "hand", uid);
  assert.equal(hand.reason, "station");
  assert.equal(tryCraft(items, "recipe_stone_pick", "hand", uid, 0).reason, "level");
  const bench = tryCraft(items, "recipe_stone_pick", "bench", uid);
  assert.equal(bench.ok, true);
});

test("knife out-damages fists and a shield cuts the hit", () => {
  const fists = strikeDamage({ weapon: ITEMS.wpn_fists, heavy: false, skillRank: 0, weakness: false, blocking: false, shield: false, defence: 0 });
  const knife = strikeDamage({ weapon: ITEMS.wpn_stone_knife, heavy: false, skillRank: 0, weakness: false, blocking: false, shield: false, defence: 0 });
  const blocked = strikeDamage({ weapon: ITEMS.wpn_stone_knife, heavy: false, skillRank: 0, weakness: false, blocking: true, shield: true, defence: 0 });
  assert.ok(knife > fists);
  assert.ok(blocked < knife);
});

test("cookie grant is once and the seal opens the gate", () => {
  n = 0;
  const first = grantUniques([], ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"], uid);
  assert.deepEqual(first.minted, ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"]);
  const second = grantUniques(first.items, ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"], uid);
  assert.equal(second.minted.length, 0);
  assert.equal(gateOpen(["seal_cookie"]), true);
  assert.equal(gateOpen([]), false);
});

test("iron rejects a copper pick until the cookie seal and pick", () => {
  assert.equal(canMine(4, "seal_cookie", 3, ["seal_cookie"]), "tier");
  assert.equal(canMine(4, "seal_cookie", 4, []), "sealed");
  assert.equal(canMine(4, "seal_cookie", 4, ["seal_cookie"]), "");
});

test("consume will not drive a stack negative", () => {
  n = 0;
  const items = addItem([], "mat_wood", 1, uid);
  assert.equal(consume(items, "mat_wood", 2), null);
});

test("copper sword wants the forge, not the bench", () => {
  n = 0;
  let items = addItem([], "mat_copper", 5, uid);
  items = addItem(items, "mat_wood", 1, uid);
  items = addItem(items, "mat_flint", 1, uid);
  assert.equal(tryCraft(items, "recipe_copper_sword", "bench", uid).reason, "station");
  assert.equal(tryCraft(items, "recipe_copper_sword", "hand", uid).reason, "station");
  const made = tryCraft(items, "recipe_copper_sword", "forge", uid);
  assert.equal(made.ok, true);
  assert.equal(made.made, "wpn_copper_sword");
});

test("hand recipes work at any station", () => {
  n = 0;
  const items = addItem([], "mat_fibre", 2, uid);
  assert.equal(tryCraft(items, "recipe_bandage", "forge", uid).ok, true);
});

test("bandages stack, weapons do not", () => {
  n = 0;
  let items = addItem([], "cons_bandage", 2, uid);
  items = addItem(items, "cons_bandage", 1, uid);
  assert.equal(items.filter((s) => s.def === "cons_bandage").length, 1);
  assert.equal(items[0].count, 3);
  items = addItem(items, "wpn_stone_knife", 1, uid);
  items = addItem(items, "wpn_stone_knife", 1, uid);
  assert.equal(items.filter((s) => s.def === "wpn_stone_knife").length, 2);
});

test("GP-heal: at most four healing items in all, whatever the kind", () => {
  const uid = () => "h" + ++n;
  let items = addItem([], "cons_bandage", 3, uid);
  assert.equal(roomFor(items, "cons_draught"), 1);
  items = addItem(items, "cons_draught", 2, uid);
  assert.equal(healCount(items), HEAL_CAP, "the second draught does not fit");
  assert.equal(items.find((s) => s.def === "cons_draught")?.count, 1);
  items = addItem(items, "cons_stew", 1, uid);
  items = addItem(items, "cons_bandage", 1, uid);
  assert.equal(healCount(items), HEAL_CAP, "no kind gets round it, and no stack is topped up");
  assert.equal(items.some((s) => s.def === "cons_stew"), false);
  // nothing else is limited
  items = addItem(items, "mat_fibre", 12, uid);
  assert.equal(items.find((s) => s.def === "mat_fibre")?.count, 12);
  assert.equal(roomFor(items, "mat_fibre"), Infinity);
});

test("GP-heal: a bag already over the limit keeps everything and gains nothing until it is under", () => {
  const uid = () => "h" + ++n;
  let items = [{ uid: "a", def: "cons_bandage", count: 9, equipped: false }, { uid: "b", def: "cons_draught", count: 3, equipped: false }];
  items = addItem(items, "cons_bandage", 1, uid);
  assert.equal(healCount(items), 12, "nothing deleted, nothing added");
  items = consume(items, "cons_bandage", 9)!;
  assert.equal(roomFor(items, "cons_bandage"), 1);
  items = addItem(items, "cons_bandage", 5, uid);
  assert.equal(healCount(items), HEAL_CAP);
});

test("GP-heal: crafting a healing item with a full pouch is refused and keeps the materials", () => {
  const uid = () => "h" + ++n;
  let items = addItem([], "cons_draught", 4, uid);
  items = addItem(items, "mat_fibre", 2, uid);
  const r = tryCraft(items, "recipe_bandage", "hand", uid);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "full");
  assert.equal(r.items.find((s) => s.def === "mat_fibre")?.count, 2);
  // an upgrade uses up the draught it is made from, so it fits
  const brew = addItem(addItem([], "cons_draught", 4, uid), "herb_widowsveil", 2, uid);
  const up = tryCraft(brew, "recipe_greater_draught", "alchemist" as never, uid);
  assert.equal(up.ok, true);
  assert.equal(healCount(up.items), HEAL_CAP);
  const one = tryCraft(consume(items, "cons_draught", 1)!, "recipe_bandage", "hand", uid);
  assert.equal(one.ok, true);
  assert.equal(healCount(one.items), HEAL_CAP);
});

test("GP-craft-level: the craft list shows what the level has unlocked, then the next two locked", () => {
  const at1 = craftList(RECIPES, 1);
  assert.ok(at1.open.length > 0);
  assert.ok(at1.open.every((r) => recipeLevel(r) <= 1));
  assert.ok(at1.open.some((r) => r.id === "recipe_stone_knife"), "the first quest's knife is there from the start");
  assert.equal(at1.next.length, 2);
  assert.ok(at1.next.every((r) => recipeLevel(r) === 2), "the next to unlock come first");
  assert.equal(at1.open.length + RECIPES.filter((r) => recipeLevel(r) > 1).length, RECIPES.length);
  const at7 = craftList(RECIPES, 7);
  assert.ok(at7.open.some((r) => r.id === "recipe_steel_sword"));
  assert.ok(!at7.open.some((r) => r.id === "recipe_ember_shard"));
  assert.ok(at7.next.every((r) => recipeLevel(r) > 7));
  // the deep recipes unlock past 25 (moonsilver 25, ashsteel 35, veyrite 47): at the level cap nothing is locked
  assert.ok(craftList(RECIPES, 25).next.length > 0);
  assert.deepEqual(craftList(RECIPES, LEVEL_CAP).next, [], "nothing locked at the cap");
  assert.equal(craftList(RECIPES, LEVEL_CAP).open.length, RECIPES.length);
  assert.equal(craftList(RECIPES, 1, 0).next.length, 0);
  // book order is kept within the open list
  const order = RECIPES.filter((r) => recipeLevel(r) <= 7).map((r) => r.id);
  assert.deepEqual(at7.open.map((r) => r.id), order);
});

test("GP-craft-level: a recipe without a level is level 1", () => {
  assert.equal(recipeLevel({ id: "x", name: "x", out: "cons_bandage", station: "hand", inputs: [] }), 1);
});

test("GP-craft-level: crafting below the recipe's level is refused and takes nothing", () => {
  n = 0;
  let items = addItem([], "mat_copper", 5, uid);
  items = addItem(items, "mat_wood", 1, uid);
  items = addItem(items, "mat_flint", 1, uid);
  const low = tryCraft(items, "recipe_copper_sword", "forge", uid, 2);
  assert.equal(low.ok, false);
  assert.equal(low.reason, "level");
  assert.equal(low.items, items);
  assert.equal(tryCraft(items, "recipe_copper_sword", "forge", uid, 3).made, "wpn_copper_sword");
});

test("GP-craft-level: no main quest needs a recipe locked above the quest's own level", () => {
  for (const q of QUESTS.filter((x) => x.main)) {
    for (const s of q.steps) {
      if ((s.k !== "have" && s.k !== "give") || !s.item) continue;
      const ids = s.item.split("|");
      const makers = RECIPES.filter((r) => ids.includes(r.out));
      if (!makers.length) continue;
      // at least one way to meet the step must be craftable at the quest's level
      assert.ok(makers.some((r) => recipeLevel(r) <= q.level), q.id + ": " + s.item);
    }
  }
  const knife = RECIPES.find((r) => r.id === "recipe_stone_knife")!;
  assert.equal(recipeLevel(knife), 1, "q_bell asks for an edge at level 1");
});

test("GP-craft-level: every recipe's level is a whole number from 1 to the cap", () => {
  for (const r of RECIPES) {
    const l = recipeLevel(r);
    assert.ok(Number.isInteger(l) && l >= 1 && l <= LEVEL_CAP, r.id);
  }
});

test("client-minted uids never repeat one the realm already gave", () => {
  let bag: Stack[] = [{ uid: "i2", def: "arm_cloth", count: 1, equipped: true }];
  const mint = uidMinter(() => bag);
  bag = addItem(bag, "arm_leather_head", 1, mint);
  bag = addItem(bag, "arm_leather_head", 1, mint);
  bag = addItem(bag, "wpn_iron_sword", 2, mint);
  const uids = bag.map((s) => s.uid);
  assert.equal(new Set(uids).size, uids.length, uids.join(","));
  const sword = bag.findLast((s) => s.def === "wpn_iron_sword")!;
  const after = equip(bag, sword.uid);
  assert.ok(after.find((s) => s.uid === sword.uid)!.equipped);
  assert.ok(after.find((s) => s.def === "arm_cloth")!.equipped, "equipping the sword leaves the chest piece alone");
  assert.equal(after.filter((s) => s.equipped && s.def === "wpn_iron_sword").length, 1);
});

test("uidMinter counts past the highest i<n> the bag holds", () => {
  const mint = uidMinter(() => [{ uid: "i7", def: "arm_cloth", count: 1, equipped: false }, { uid: "u3", def: "mat_stone", count: 1, equipped: false }]);
  assert.deepEqual([mint(), mint()], ["i8", "i9"]);
  assert.equal(uidMinter(() => [])(), "i1");
});
