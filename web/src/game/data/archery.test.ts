// ARCHER-PATH-01: bow tiers, the upgrade chain that makes them, and how a bow shot reaches.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ARCHER_PATH, bowRank, bowRecipe, isBow, nextBow } from "./archery.ts";
import { ITEMS, RECIPES, DESCRIPTIONS as DESC } from "./items.ts";
import { SHOPS, SELL_RATE } from "./shops.ts";
import { addItem, countOf, equip, equipped, strikeDamage, tryCraft, type Stack } from "../rules.ts";
import { resolveWeapons01Held, WEAPONS03 } from "../engine/weapons01.ts";
import { BOW, bowAttack, bowReach } from "../systems/combat/bow.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const SEED = readFileSync(at("../../../server/seed.sql"), "utf8");
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");

const bows = ARCHER_PATH.map((id) => ITEMS[id]);

test("every bow on the path is a main-hand weapon of family bow", () => {
  assert.equal(ARCHER_PATH.length, 5);
  for (const b of bows) {
    assert.ok(b, "missing item");
    assert.equal(b.kind, "weapon");
    assert.equal(b.slot, "main");
    assert.equal(b.family, "bow");
    assert.equal(b.moveset, "bow");
    assert.ok(isBow(b));
    assert.ok(DESC[b.id], `${b.id} has no bag description`);
  }
  assert.equal(isBow(ITEMS.wpn_iron_sword), false);
});

test("each tier is stronger, reaches further and is worth more than the last", () => {
  for (let i = 1; i < bows.length; i++) {
    const [a, b] = [bows[i - 1], bows[i]];
    assert.equal(b.tier, a.tier + 1, `${b.id} tier`);
    assert.ok(b.damage > a.damage, `${b.id} damage`);
    assert.ok(b.range >= a.range, `${b.id} range`);
    assert.ok(b.value > a.value, `${b.id} value`);
  }
  // a bow trades damage for reach: weaker than a same-tier sword, far longer
  assert.ok(ITEMS.wpn_hunting_bow.range > ITEMS.wpn_iron_spear.range * 3);
  assert.ok(ITEMS.wpn_ironwood_warbow.damage < ITEMS.wpn_steel_sword.damage * 1.15);
  assert.equal(ITEMS.wpn_ember_bow.element, "fire");
});

test("the path is an upgrade chain: each recipe after the first consumes the bow before it", () => {
  const first = bowRecipe("wpn_hunting_bow")!;
  assert.ok(first);
  assert.ok(first.inputs.every((x) => !x.id.startsWith("wpn_")), "the first bow is made from raw materials");
  let lastLevel = first.level ?? 1;
  for (let i = 1; i < ARCHER_PATH.length; i++) {
    const r = bowRecipe(ARCHER_PATH[i])!;
    assert.ok(r, `no recipe for ${ARCHER_PATH[i]}`);
    assert.deepEqual(r.inputs.filter((x) => x.id.startsWith("wpn_")), [{ id: ARCHER_PATH[i - 1], n: 1 }]);
    assert.ok((r.level ?? 1) > lastLevel, `${r.id} unlocks later than the step before`);
    lastLevel = r.level ?? 1;
    for (const x of r.inputs) assert.ok(ITEMS[x.id], `${r.id} input ${x.id} is not an item`);
  }
  assert.equal(RECIPES.filter((r) => ITEMS[r.out]?.family === "bow").length, ARCHER_PATH.length);
});

test("nextBow walks the path and stops at the top", () => {
  assert.equal(nextBow("wpn_hunting_bow")?.item.id, "wpn_oak_longbow");
  assert.equal(nextBow("wpn_hunting_bow")?.recipe.id, "recipe_oak_longbow");
  assert.equal(nextBow("wpn_ironwood_warbow")?.item.id, "wpn_ember_bow");
  assert.equal(nextBow("wpn_ember_bow"), null);
  assert.equal(nextBow("wpn_iron_sword"), null);
  assert.deepEqual(ARCHER_PATH.map(bowRank), [1, 2, 3, 4, 5]);
  assert.equal(bowRank("wpn_iron_sword"), 0);
});

test("crafting up the path through tryCraft swaps the old bow for the new one", () => {
  let n = 0;
  const uid = () => "t" + n++;
  let bag: Stack[] = [];
  const stock: Record<string, number> = {};
  for (const id of ARCHER_PATH) for (const x of bowRecipe(id)!.inputs) if (!x.id.startsWith("wpn_")) stock[x.id] = (stock[x.id] ?? 0) + x.n;
  for (const [id, c] of Object.entries(stock)) bag = addItem(bag, id, c, uid);
  for (const id of ARCHER_PATH) {
    const r = bowRecipe(id)!;
    const res = tryCraft(bag, r.id, r.station, uid, 99);
    assert.ok(res.ok, `${r.id}: ${res.reason}`);
    bag = res.items;
    assert.equal(countOf(bag, id), 1);
  }
  // only the top bow is left, the four below it went into it
  for (const id of ARCHER_PATH.slice(0, -1)) assert.equal(countOf(bag, id), 0);
  for (const id of Object.keys(stock)) assert.equal(countOf(bag, id), 0, `${id} left over`);
  // and it equips into the main hand
  const top = bag.find((s) => s.def === "wpn_ember_bow")!;
  assert.equal(equipped(equip(bag, top.uid), "main")?.def, "wpn_ember_bow");
});

test("recipes are level- and station-gated", () => {
  let n = 0;
  const uid = () => "u" + n++;
  let bag = addItem([], "mat_wood", 3, uid);
  bag = addItem(bag, "mat_fibre", 3, uid);
  assert.equal(tryCraft(bag, "recipe_hunting_bow", "bench", uid, 1).reason, "level");
  assert.equal(tryCraft(bag, "recipe_hunting_bow", "forge", uid, 5).reason, "station");
  assert.ok(tryCraft(bag, "recipe_hunting_bow", "bench", uid, 2).ok);
  assert.equal(tryCraft(bag, "recipe_oak_longbow", "bench", uid, 9).reason, "materials");
});

test("every bow and bow recipe is seeded, and Corrin sells the first bow", () => {
  for (const b of bows) assert.ok(SEED.includes(`('${b.id}', '${b.name}', 'weapon', 1, ${b.damage}, ${b.tier}, 'main', 'bow',`), `${b.id} not seeded`);
  for (const id of ARCHER_PATH) assert.ok(SEED.includes(`('${bowRecipe(id)!.id}', '${id}',`), `${id} recipe not seeded`);
  const corrin = SHOPS.find((s) => s.id === "hf_corrin")!;
  assert.ok(corrin.stock.some(([id]) => id === "wpn_hunting_bow"));
  // buying a bow and selling it back never pays
  assert.ok(Math.round(ITEMS.wpn_hunting_bow.value * SELL_RATE) < ITEMS.wpn_hunting_bow.value);
});

test("every bow shows its own held model in the left hand", () => {
  const files = new Set<string>();
  for (const id of ARCHER_PATH) {
    const held = resolveWeapons01Held({ id });
    assert.ok(held, `${id} has no held model`);
    assert.equal(held.hand, "L");
    assert.ok(!files.has(held.file), `${id} shares ${held.file} with a lower bow`);
    files.add(held.file);
  }
  assert.equal(resolveWeapons01Held({ id: ARCHER_PATH[0] }), WEAPONS03[0]);
});

test("bow shots: a narrow line out to the bow's range, full draw further and harder", () => {
  for (const a of [...BOW.light, BOW.heavy]) assert.ok((a.arc ?? 9) < 0.25, "a shot is a line, not a sweep");
  assert.ok(BOW.heavy.reach > 0 && (BOW.heavy.arc ?? 0) < (BOW.light[0].arc ?? 0));
  assert.equal(bowAttack("light2"), BOW.light[1]);
  assert.equal(bowAttack("heavy"), BOW.heavy);
  const w = ITEMS.wpn_oak_longbow;
  assert.equal(bowReach(w, "light1"), w.range);
  assert.equal(bowReach(w, "heavy"), w.range + 3);
  const quick = strikeDamage({ weapon: w, heavy: false, skillRank: 0, weakness: false, blocking: false, shield: false, defence: 0 }) * BOW.light[0].dmgMul;
  const full = strikeDamage({ weapon: w, heavy: true, skillRank: 0, weakness: false, blocking: false, shield: false, defence: 0 }) * BOW.heavy.dmgMul;
  assert.ok(full > quick * 1.7);
});

test("Game.ts resolves a bow's swing with the bow shot's reach, arc and multiplier", () => {
  const swing = GAME_TS.slice(GAME_TS.indexOf("function resolveSwing"), GAME_TS.indexOf("const tryHit", GAME_TS.indexOf("function resolveSwing")));
  assert.match(swing, /const bwDef = w\.family === "bow" \? bowAttack\(swingSlot\) : undefined;/);
  assert.match(swing, /const reach = w\.range \+ \(bwDef \? bwDef\.reach :/);
  assert.match(swing, /const arc = bwDef\?\.arc \?\?/);
  assert.match(swing, /const chain = bwDef \? bwDef\.dmgMul :/);
});
