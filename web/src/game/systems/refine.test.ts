import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_STATIONS } from "../data/base-stations.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { ORES, pickFor } from "../data/mining.ts";
import { refineStep } from "./refine.ts";

const LEVEL = 20;

test("following the steps, and only them, ends with bronze in hand", () => {
  const bag: Record<string, number> = { wpn_stone_knife: 1, mat_wood: 200, mat_flint: 20, mat_fibre: 40 };
  const built = new Set<string>();
  const count = (id: string) => bag[id] ?? 0;
  const pay = (id: string, n: number) => { assert.ok(count(id) >= n, `short of ${id}: ${count(id)}/${n}`); bag[id] -= n; };
  const craft = (id: string) => {
    const r = [...RECIPES, ...BASE_RECIPES].find((x) => x.id === id)!;
    r.inputs.forEach((i) => pay(i.id, i.n));
    bag[r.out] = count(r.out) + (r.n ?? 1);
  };
  const pickTier = () => Math.max(0, ...Object.keys(bag).filter((id) => bag[id] && PLAY_ITEMS[id].moveset.includes("pick")).map((id) => PLAY_ITEMS[id].tier));
  const build = (s: keyof typeof BASE_STATIONS) => { BASE_STATIONS[s].cost.forEach(([id, n]) => pay(id, n)); built.add(BASE_STATIONS[s].kind); };
  const seen: string[] = [];
  for (let i = 0; i < 200; i++) {
    const step = refineStep({ count, pickTier: pickTier(), level: LEVEL, built: (k) => built.has(k) });
    if (!step) break;
    if (seen.at(-1) !== step.text) seen.push(step.text);
    if ("ore" in step.at) {
      const ore = ORES[step.at.ore];
      assert.ok(step.id === "ore" && pickTier() >= ore.tier, `${step.text} with a tier ${pickTier()} pick`);
      bag[ore.item] = count(ore.item) + ore.yield;
    } else if (step.id === "stone") { bag.mat_stone = 20; craft("recipe_stone_pick"); }
    else if (step.id === "forge") craft("recipe_copper_pick");
    else if (step.id === "smelt") craft("recipe_home_bronze_bar");
    else if (step.text.startsWith("Build") && "home" in step.at) {
      // a step may name a cost it does not send you mining for; the player has it from the seams' stone and copper
      for (const [id, n] of BASE_STATIONS[step.at.home].cost) bag[id] = Math.max(count(id), n);
      build(step.at.home);
    } else if (step.text.startsWith("Saw")) craft("recipe_home_plank");
    else craft("recipe_home_bronze_pick");
  }
  assert.ok(count("wpn_home_bronze_pick"), seen.join(" → "));
  assert.equal(seen[0], "Make a Stone Pick");
  assert.ok(seen.indexOf("Forge a Copper Pick") < seen.indexOf("Mine coal"), seen.join(" → "));
});

test("coal asks for the Copper Pick, not the bronze one that needs coal to make", () => {
  assert.equal(pickFor(ORES.coal.tier), "Copper Pick");
});

test("someone past bronze is told nothing", () => {
  assert.equal(refineStep({ count: () => 0, pickTier: 4, level: 1, built: () => false }), null);
});
