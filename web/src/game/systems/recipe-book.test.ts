import assert from "node:assert/strict";
import test from "node:test";
import { freshCodex } from "../data/codex.ts";
import { BASE_RECIPES, ITEMS, PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { BASE_STATIONS } from "../data/base-stations.ts";
import { ORES, SEAMS } from "../data/mining.ts";
import { known, learn, learntLine, pieceKey } from "./recipe-book.ts";
import { BUILD, pieceKinds } from "./homestead.ts";

const entry = (r: { id: string; inputs: { id: string }[] }) => ({ key: r.id, needs: r.inputs.map((i) => i.id) });

test("a recipe stays hidden until every ingredient has been in hand, then stays in the book", () => {
  const c = freshCodex();
  const bronze = BASE_RECIPES.find((r) => r.id === "recipe_home_bronze_bar")!;
  assert.equal(known(c, entry(bronze)), false);
  // copper and coal, but no tin yet
  assert.deepEqual(learn(c, [entry(bronze)], (id) => id === "mat_copper" || id === "mat_coal"), []);
  assert.equal(known(c, entry(bronze)), false);
  assert.deepEqual(learn(c, [entry(bronze)], () => true), [bronze.id]);
  // the stock is spent, but the recipe is remembered
  assert.deepEqual(learn(c, [entry(bronze)], () => false), []);
  assert.equal(known(c, entry(bronze)), true);
});

test("old codex records without a book load with every recipe hidden, and the book is additive", () => {
  const old = JSON.parse(JSON.stringify(freshCodex()));
  delete old.rc;
  assert.equal(known(old, entry(RECIPES[0])), false);
  learn(old, [entry(RECIPES[0])], () => true);
  assert.deepEqual(old.rc, [RECIPES[0].id]);
});

test("the learnt line names one or a few recipes and counts many", () => {
  assert.equal(learntLine([]), null);
  assert.equal(learntLine(["Bronze Bar"]), "New recipe: Bronze Bar.");
  assert.match(learntLine(["a", "b"])!, /New recipes: a, b/);
  assert.match(learntLine(["a", "b", "c", "d"])!, /4 new recipes/);
});

test("building pieces are learnt from their materials under their own keys", () => {
  const c = freshCodex();
  const kinds = pieceKinds();
  learn(c, kinds.map((k) => ({ key: pieceKey(k), needs: BUILD[k].cost.map(([id]) => id) })), (id) => id === "mat_wood");
  assert.ok(c.rc!.includes(pieceKey("floor")));
  assert.ok(c.rc!.includes(pieceKey("palisade")));
  assert.ok(!c.rc!.includes(pieceKey("stone_wall")));
  assert.ok(!c.rc!.includes(RECIPES[0].id) || RECIPES[0].inputs.every((i) => i.id === "mat_wood"));
});

test("every homestead recipe makes a real item from obtainable things, at a real station", () => {
  const made = new Set(BASE_RECIPES.map((r) => r.out));
  const ids = new Set(BASE_RECIPES.map((r) => r.id));
  assert.equal(ids.size, BASE_RECIPES.length);
  for (const r of BASE_RECIPES) {
    assert.ok(PLAY_ITEMS[r.out], r.id + " out");
    assert.ok(BASE_STATIONS[r.station], r.id + " station");
    for (const i of r.inputs) assert.ok(ITEMS[i.id] || made.has(i.id), `${r.id} needs ${i.id}, which nothing gives`);
  }
  for (const station of Object.keys(BASE_STATIONS)) assert.ok(BASE_RECIPES.some((r) => r.station === station), station + " has work");
});

test("every deep ore has a seam and smelts into something at the furnace", () => {
  for (const ore of ["tin", "silver", "gold"] as const) {
    assert.ok(SEAMS.some((s) => s.ore === ore), ore);
    const item = ORES[ore].item;
    assert.ok(BASE_RECIPES.some((r) => r.station === "base_furnace" && r.inputs.some((i) => i.id === item)), ore + " smelts");
  }
  for (const gem of ["amethyst", "sapphire", "ruby"] as const) {
    assert.ok(SEAMS.some((s) => s.ore === gem), gem);
    assert.ok(BASE_RECIPES.some((r) => r.inputs.some((i) => i.id === ORES[gem].item)), gem + " is used");
  }
});

test("the main quest never needs a homestead item", () => {
  const home = new Set(BASE_RECIPES.map((r) => r.out).filter((id) => !ITEMS[id]));
  for (const r of RECIPES) for (const i of r.inputs) assert.ok(!home.has(i.id), `${r.id} needs homestead-only ${i.id}`);
});
