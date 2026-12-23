import assert from "node:assert/strict";
import { test } from "node:test";
import { MOB_LOOT, MOB_SPAWNS, MORE_LINES, RECIPES } from "./content.ts";
import { STATIONS } from "./data/zones.ts";

test("Tanic's follow-up points to a first meal in Hearthfen's overworld", () => {
  const tip = MORE_LINES.tanicAfter.find((line) => /dress a rabbit/.test(line));
  assert.ok(tip);
  const fire = STATIONS.find((station) => station.id === "glade_camp");
  assert.ok(fire && fire.zone === "over");
  assert.ok(tip.includes(fire.name));
  assert.match(tip, /roast/i);
  assert.ok(MOB_SPAWNS.some(([, kind, , , zone]) => kind === "rabbit" && zone === fire.zone));
  assert.ok(MOB_LOOT.rabbit.some(([id, count, chance]) => id === "mat_meat" && count >= 1 && chance === 1));
  assert.ok(RECIPES.some((recipe) => recipe.station === fire.kind && recipe.out === "cons_roast"
    && (recipe.level ?? 1) === 1 && recipe.inputs.length === 1
    && recipe.inputs[0].id === "mat_meat" && recipe.inputs[0].n === 1));
});
