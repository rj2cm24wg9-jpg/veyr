import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_STATIONS, baseStationForPiece } from "../data/base-stations.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { BASE_SOLO_ONLY, baseCraftLock } from "./base-craft.ts";
import { BUILD, PLOT, emptyHomestead, snapPiece } from "./homestead.ts";
import {
  FOODS, HUNGER_DRAIN, HUNGER_MAX, HUNGER_RESPAWN, HUNGER_START, STARVE_FLOOR, clampHunger, drainHunger, foodOf,
  hungerEffects, hungerName, hungerState, isRawFood, planEat, readHunger, starveHp,
} from "./hunger.ts";

test("hunger is bounded 0..100 and a bad save reads as a fresh start", () => {
  assert.equal(clampHunger(140), HUNGER_MAX);
  assert.equal(clampHunger(-5), 0);
  assert.equal(readHunger(undefined), HUNGER_START);
  assert.equal(readHunger("80"), HUNGER_START);
  assert.equal(readHunger(Number.NaN), HUNGER_START);
  assert.equal(readHunger(37.5), 37.5);
});

test("the four states and their edges", () => {
  assert.equal(hungerState(100), "well_fed");
  assert.equal(hungerState(75), "well_fed");
  assert.equal(hungerState(74.9), "satisfied");
  assert.equal(hungerState(40), "satisfied");
  assert.equal(hungerState(39.9), "hungry");
  assert.equal(hungerState(15), "hungry");
  assert.equal(hungerState(14.9), "starving");
  assert.equal(hungerState(0), "starving");
  assert.deepEqual([100, 50, 20, 5].map(hungerName), ["Well fed", "Satisfied", "Hungry", "Starving"]);
});

test("draining: per minute of play, faster in a fight, never below zero, nothing for no time", () => {
  assert.equal(drainHunger(50, 60), 50 - HUNGER_DRAIN);
  assert.ok(drainHunger(50, 60, true) < drainHunger(50, 60, false));
  assert.equal(drainHunger(1, 3600), 0);
  assert.equal(drainHunger(50, 0), 50);
  assert.equal(drainHunger(50, -1), 50);
  // a full meter lasts a good while before hunger sets in: at least 20 minutes out of a fight
  let h = HUNGER_MAX;
  let minutes = 0;
  while (hungerState(h) !== "hungry") { h = drainHunger(h, 60); minutes++; }
  assert.ok(minutes >= 20, `hungry after ${minutes} min`);
});

test("effects: fed helps, hungry slows, starving stops healing; none of them kill", () => {
  assert.ok(hungerEffects(90).hpRegen > 1);
  assert.equal(hungerEffects(60).hpRegen, 1);
  assert.ok(hungerEffects(20).hpRegen < 1 && hungerEffects(20).hpRegen > 0);
  assert.equal(hungerEffects(5).hpRegen, 0);
  for (const v of [90, 60, 20]) assert.equal(hungerEffects(v).bleed, 0);
  // the starving bleed stops at the floor and never touches someone already below it, or the dead
  const max = 200;
  const floor = Math.ceil(max * STARVE_FLOOR);
  let hp = max;
  for (let t = 0; t < 10_000; t++) hp = starveHp(hp, max, 0, 1);
  assert.equal(hp, floor);
  assert.equal(starveHp(10, max, 0, 60), 10);
  assert.equal(starveHp(0, max, 0, 60), 0);
  assert.equal(starveHp(150, max, 60, 60), 150);
  assert.ok(HUNGER_RESPAWN >= 40, "waking after a fall is never hungry");
});

test("eating: food fills, cooked beats raw, meals beat a plain cook, potions are not food, a full belly refuses", () => {
  assert.equal(foodOf("cons_bandage"), null);
  assert.equal(foodOf("cons_draught"), null);
  assert.equal(foodOf("toString"), null);
  assert.deepEqual(planEat("cons_draught", 10, true, true), { ok: false, reason: "not_food" });
  assert.deepEqual(planEat("cons_roast", 50, false, true), { ok: true, nourish: 28, hunger: 78 });
  assert.deepEqual(planEat("cons_home_hearth_feast", 60, false, true), { ok: true, nourish: 40, hunger: 100 });
  assert.deepEqual(planEat("cons_roast", 100, false, true), { ok: false, reason: "full" });
  assert.equal(planEat("cons_roast", 100, true, true).ok, true, "a full belly still eats a dish for its heal");
  assert.deepEqual(planEat("mat_meat", 100, true, false), { ok: false, reason: "full" });
  assert.ok(FOODS.cons_roast.nourish > FOODS.mat_meat.nourish * 3);
  assert.ok(FOODS.cons_home_spit_haunch.nourish > FOODS.mat_boar_haunch.nourish * 3);
  assert.ok(FOODS.cons_bread.nourish > FOODS.mat_wheat.nourish * 3);
  for (const [id, f] of Object.entries(FOODS)) {
    if (f.kind === "meal") assert.ok(f.nourish > FOODS.cons_roast.nourish, id);
    assert.ok(f.nourish > 0 && f.nourish <= HUNGER_MAX, id);
  }
});

test("every food is a real item: raw food is a carried material, cooked food a consumable vm_use can take", () => {
  for (const [id, f] of Object.entries(FOODS)) {
    const d = PLAY_ITEMS[id];
    assert.ok(d, id + " exists");
    if (f.kind === "raw" || f.kind === "gathered") {
      assert.equal(d.kind, "mat", id);
      assert.ok(isRawFood(id));
    } else {
      assert.equal(d.kind, "consumable", id);
      assert.ok(d.heal > 0, id + " heals, so vm_use takes it");
      assert.ok(!isRawFood(id));
    }
  }
});

test("cooking: the homestead campfire is a base station on the existing campfire piece, with a tier-2 spit", () => {
  assert.equal(BASE_STATIONS.base_campfire.kind, "campfire");
  assert.equal(baseStationForPiece("campfire"), BASE_STATIONS.base_campfire);
  assert.deepEqual(BUILD.campfire.cost, BASE_STATIONS.base_campfire.cost);
  assert.match(BUILD.campfire.interaction!.label, /cook/i);
  let warmed = 0;
  let opened = 0;
  BUILD.campfire.interaction!.run({ piece: snapPiece("campfire", 0, 0, 0), say: () => {}, openChest: () => {}, rest: () => {}, warmUp: () => warmed++, openCraft: () => opened++, harvest: () => {} });
  assert.deepEqual([warmed, opened], [1, 1]);
  const cooking = BASE_RECIPES.filter((r) => r.station === "base_campfire");
  assert.ok(cooking.length >= 3 && cooking.some((r) => r.stationTier === 2));
  // the advanced fire: the furnace bakes the biggest meal
  assert.ok(BASE_RECIPES.some((r) => r.station === "base_furnace" && r.out === "cons_home_hearth_feast" && r.stationTier === 2));
  for (const r of [...cooking, ...BASE_RECIPES.filter((x) => x.out === "cons_home_hearth_feast")]) {
    assert.ok(foodOf(r.out), r.id + " makes food");
    const ingredients = r.inputs.reduce((n, i) => n + (foodOf(i.id)?.nourish ?? 0) * i.n, 0);
    assert.ok(foodOf(r.out)!.nourish * (r.n ?? 1) > ingredients, r.id + ": cooking is worth more than eating the ingredients raw");
  }
  // the realm's cooking fires still cook the same dishes for multiplayer
  for (const id of ["cons_roast", "cons_bread", "cons_stew", "cons_boar_roast"]) assert.ok(RECIPES.some((r) => r.station === "cook" && r.out === id), id);
});

test("cooking at home needs the campfire nearby, the right tier, the level, and single player", () => {
  const roast = BASE_RECIPES.find((r) => r.id === "recipe_home_camp_roast")!;
  const haunch = BASE_RECIPES.find((r) => r.id === "recipe_home_spit_haunch")!;
  const actor = { x: PLOT.x + 1, z: PLOT.z + 1, zone: "over", level: 5 };
  const plot = { ...emptyHomestead(), pieces: [snapPiece("campfire", actor.x, actor.z, 0)] };
  assert.equal(baseCraftLock(roast, plot, actor, true), null);
  assert.equal(baseCraftLock(roast, plot, actor, false), BASE_SOLO_ONLY);
  assert.match(baseCraftLock(roast, plot, { ...actor, x: actor.x + 4 }, true)!, /Campfire · Tier 1/);
  assert.match(baseCraftLock(haunch, plot, actor, true)!, /Campfire · Tier 2/);
  plot.pieces[0].tier = 2;
  assert.equal(baseCraftLock(haunch, plot, actor, true), null);
  assert.match(baseCraftLock(haunch, plot, { ...actor, level: 4 }, true)!, /level 5/);
});

test("each player's meter is their own: two characters drain and eat independently", () => {
  // the meter lives in each character's own codex; nothing about it is shared or sent to others
  const a = { hu: 60 };
  const b = { hu: 60 };
  a.hu = drainHunger(a.hu, 600, true);
  const ate = planEat("cons_stew", b.hu, false, true);
  assert.ok(ate.ok);
  b.hu = ate.hunger;
  assert.ok(a.hu < 60 && b.hu > 60);
  assert.notEqual(hungerState(a.hu), hungerState(b.hu));
});
