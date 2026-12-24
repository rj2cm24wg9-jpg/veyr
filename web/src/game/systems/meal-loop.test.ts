import test from "node:test";
import assert from "node:assert/strict";
import { RECIPES } from "../data/items.ts";
import { MOB_LOOT } from "../data/world.ts";
import { STATIONS } from "../data/zones.ts";
import { MEAL_LEVEL, mealBegins, mealHeld, FIRELIGHT, firelit, vigilStep, mealLine, mealStage } from "./meal-loop.ts";

const f = (v: Partial<Parameters<typeof mealStage>[0]> = {}) => ({ meat: 0, wood: 0, roast: 0, lit: false, ...v });

test("meat, then wood, then the fire, then the roast, then eating it", () => {
  assert.equal(mealStage(f()), "meat");
  assert.equal(mealStage(f({ meat: 1 })), "wood");
  assert.equal(mealStage(f({ meat: 1, wood: 1 })), "light");
  assert.equal(mealStage(f({ meat: 1, lit: true })), "cook", "the wood is not asked for twice");
  assert.equal(mealStage(f({ roast: 1 })), "eat", "a roast earned elsewhere is simply eaten");
});
test("it starts for a newcomer with a reason, and never for an old hand or before Tanic's knife", () => {
  const at = { level: 1, bellDone: true, hunger: 80, meat: 0, roast: 0, near: false };
  assert.equal(mealBegins(at), false, "fed, empty-handed and far off: nothing to nag about");
  for (const why of [{ meat: 1 }, { roast: 1 }, { hunger: 60 }, { near: true }]) assert.equal(mealBegins({ ...at, ...why }), true);
  assert.equal(mealBegins({ ...at, meat: 1, bellDone: false }), false);
  assert.equal(mealBegins({ ...at, meat: 1, level: MEAL_LEVEL + 1 }), false);
});
test("what the card asks for exists: rabbits drop meat, and the glade fire roasts it", () => {
  assert.ok(MOB_LOOT.rabbit.some(([id, , p]) => id === "mat_meat" && p === 1));
  assert.ok(STATIONS.some((s) => s.id === "glade_camp" && s.kind === "cook" && s.zone === "over"));
  const roast = RECIPES.find((r) => r.out === "cons_roast" && r.station === "cook");
  assert.deepEqual(roast?.inputs, [{ id: "mat_meat", n: 1 }]);
  for (const s of ["meat", "wood", "light", "cook", "eat", "done"] as const) assert.ok(mealLine(s).title && mealLine(s).sub.length <= 90, s);
});

test("supper waits for a newcomer's first armour, and for nobody past that", () => {
  const at = { level: 3, armoured: false, castleBegun: false };
  assert.equal(mealHeld(at), true);
  for (const why of [{ armoured: true }, { castleBegun: true }, { level: MEAL_LEVEL + 1 }]) assert.equal(mealHeld({ ...at, ...why }), false);
});

test("with no room for another healing item, the card says so instead of sending you to a grey button", () => {
  assert.match(mealLine("cook", true).sub, /bandage/);
  assert.notDeepEqual(mealLine("cook", true), mealLine("cook"));
  for (const s of ["meat", "wood", "light", "eat", "done"] as const) assert.deepEqual(mealLine(s, true), mealLine(s));
});

test("the fire keeps wolves off from supper until a night has passed, and only inside its light", () => {
  const eaten = { vigil: true };
  assert.equal(firelit(eaten, 2), true);
  assert.equal(firelit(eaten, FIRELIGHT), false, "out of the light");
  assert.equal(firelit(eaten, null), false, "another zone");
  assert.equal(firelit({}, 2), false, "nothing eaten");
  assert.equal(vigilStep(eaten, false), eaten, "supper by day: the night is still to come");
  const night = vigilStep(eaten, true);
  assert.equal(firelit(night, 2), true);
  assert.equal(firelit(vigilStep(night, false), 2), false, "morning");
  assert.equal(firelit(vigilStep(vigilStep(night, false), true), 2), false, "and it does not come back");
});
