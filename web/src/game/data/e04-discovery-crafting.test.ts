import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { BASE_RECIPES, ITEMS, PLAY_ITEMS, RECIPES } from "./items.ts";
import { BASE_STATIONS } from "./base-stations.ts";
import { STATIONS } from "./zones.ts";
import { LEVEL_CAP } from "./progression.ts";
import { CACHES, MOB_LOOT, NODE_DEFS } from "./world.ts";
import { BOSSES } from "./bosses.ts";
import { SHOPS } from "./shops.ts";
import { ORES, SEAMS, VEINS, seamDrops } from "./mining.ts";
import { freshCodex } from "./codex.ts";
import { BUILD, pieceKinds, pieceKey, snapPiece } from "../systems/homestead.ts";
import { learn, known, pieceKey as bookKey } from "../systems/recipe-book.ts";
import { addItem, countOf, recipeLevel, tryCraft, type Stack } from "../rules.ts";

const recipes = [...RECIPES, ...BASE_RECIPES];
const entry = (r: typeof recipes[number]) => ({ key: r.id, needs: r.inputs.map(i => i.id) });
const pieces = pieceKinds().map(k => ({ key: bookKey(k), needs: BUILD[k].cost.map(([id]) => id) }));
const entries = [...recipes.map(entry), ...pieces];

test("E04 | starter discovers and consumes a Stone Pick to upgrade, then refines reachable iron", () => {
  const book = freshCodex();
  let bag: Stack[] = [];
  const give = (id: string, n: number) => { bag = addItem(bag, id, n, randomUUID); };
  const scan = () => learn(book, entries, id => countOf(bag, id) > 0);
  function craft(id: string, level: number) {
    const recipe = RECIPES.find(r => r.id === id)!;
    scan();
    assert.ok(known(book, entry(recipe)), id);
    assert.ok(STATIONS.some(s => s.kind === recipe.station));
    const result = tryCraft(bag, id, recipe.station, randomUUID, level);
    assert.ok(result.ok, id + " " + result.reason);
    bag = result.items;
    assert.equal(countOf(bag, recipe.out), 1);
  }
  for (const node of NODE_DEFS.filter(n => n.zone === "over" && !n.tier && !n.seal)) give(node.item, node.max);
  craft("recipe_stone_pick", 1);
  const copper = SEAMS.filter(s => s.zone === "over" && s.ore === "copper").slice(0, 2);
  assert.equal(copper.length, 2);
  for (const s of copper) for (const [id, n] of seamDrops(s.ore, ITEMS.wpn_stone_pick.tier)) give(id, n);
  craft("recipe_copper_pick", 2);
  assert.equal(countOf(bag, "wpn_stone_pick"), 0);
  assert.equal(countOf(bag, "mat_copper"), 2);
  // E03 bridge for solo only. Ordinary iron seams require a T4 pick.
  const cellar = VEINS.find(v => v.id === "v_king_cellar")!;
  assert.ok(cellar.tier <= ITEMS.wpn_copper_pick.tier);
  for (const [id, n] of cellar.loot) give(id, n);
  craft("recipe_iron_pick", 5);
  craft("recipe_steel", 6);
  assert.equal(countOf(bag, "mat_iron"), 0);
  assert.equal(countOf(bag, "mat_coal"), 4);
  assert.ok(known(JSON.parse(JSON.stringify(book)), entry(RECIPES.find(r => r.id === "recipe_copper_pick")!)));
});

test("E04 | every town recipe debits one declared batch and rolls back each missing input", () => {
  const mismatches: string[] = [];
  for (const r of RECIPES) {
    const bag = r.inputs.flatMap(i => Array.from({ length: i.n }, () =>
      ({ uid: randomUUID(), def: i.id, count: 1, equipped: false })));
    const before = structuredClone(bag);
    const run = (items: Stack[]) => tryCraft(items, r.id, r.station, randomUUID, recipeLevel(r));
    for (const i of r.inputs) {
      const short = bag.filter(s => s !== bag.find(x => x.def === i.id));
      const snapshot = structuredClone(short);
      const refused = run(short);
      assert.equal(refused.reason, "materials", r.id);
      assert.equal(refused.ok, false);
      assert.deepEqual(refused.items, snapshot);
      assert.deepEqual(short, snapshot);
    }
    const result = run(bag);
    assert.ok(result.ok, r.id);
    assert.deepEqual(bag, before);
    assert.ok(result.items.every(s => s.def === r.out && s.count > 0), r.id);
    const actual = countOf(result.items, r.out);
    if (actual !== (r.n ?? 1)) mismatches.push(r.id + "=" + actual + "/" + r.n);
  }
  // Characterize the discrepancy on the pinned base. Remove this exception with the production fix.
  assert.deepEqual(mismatches, ["recipe_jerky=1/3"]);
});

test("E04 | main helper spends inputs on an already-owned unique without increasing output", () => {
  const affected = [];
  for (const r of RECIPES.filter(r => ITEMS[r.out].soulbound)) {
    let bag = addItem([], r.out, 1, randomUUID);
    for (const i of r.inputs) bag = addItem(bag, i.id, i.n, randomUUID);
    const result = tryCraft(bag, r.id, r.station, randomUUID);
    if (result.ok && result.reason === "owned" && countOf(result.items, r.out) === 1 &&
        r.inputs.every(i => countOf(result.items, i.id) === 0)) affected.push(r.id);
  }
  assert.deepEqual(affected.sort(), ["recipe_crownbreaker_axe", "recipe_fangbreaker", "recipe_heartwood_axe"]);
});
