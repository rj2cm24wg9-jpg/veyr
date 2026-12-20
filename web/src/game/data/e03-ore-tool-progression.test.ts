import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "./bosses.ts";
import { BASE_RECIPES, ITEMS, PLAY_ITEMS, RECIPES } from "./items.ts";
import { ORES, SEAMS, VEINS, seamDamage, seamDrops, type Ore } from "./mining.ts";
import { NODE_DEFS } from "./world.ts";

const ores = Object.keys(ORES) as Ore[];
const picks = Object.values(PLAY_ITEMS).filter(d => d.moveset.includes("pick"));
const power = (id: string) => picks.find(p => p.id === id)?.tier ?? 0;
const gates: Record<Ore, number> = {
  stone: 2, copper: 2, tin: 2, coal: 3, amethyst: 3, iron: 4, silver: 4, gold: 4,
  blackiron: 6, sapphire: 6, ruby: 6, graveiron: 7,
};

test("E03 main | all catalogue picks obey seam gates and pay exactly one complete bundle at depletion", () => {
  assert.deepEqual(picks.map(p => p.tier).sort(), [2, 3, 3, 4, 4, 5, 6, 6, 7]);
  assert.deepEqual(new Set(SEAMS.map(s => s.ore)), new Set(ores));
  for (const ore of ores) {
    const data = ORES[ore];
    assert.equal(data.tier, gates[ore]);
    assert.ok(Number.isSafeInteger(data.hits) && data.hits > 0);
    for (const tier of [0, ...picks.map(p => p.tier)]) {
      const damage = seamDamage(ore, tier);
      const drops = seamDrops(ore, tier);
      if (tier < gates[ore]) {
        assert.equal(damage, 0);
        assert.deepEqual(drops, []);
        continue;
      }
      assert.equal(damage, tier === gates[ore] ? 1 : 2);
      assert.equal(new Set(drops.map(([id]) => id)).size, drops.length);
      for (const [id, n] of drops) {
        assert.ok(ITEMS[id], id);
        assert.ok(Number.isSafeInteger(n) && n > 0);
      }
      // Model the depletion edge, including one extra swing and odd hit counts.
      let left: number = data.hits;
      const bag: Record<string, number> = {};
      const swings = Math.ceil(data.hits / damage);
      for (let i = 1; i <= swings + 1; i++) {
        const was = left;
        left = Math.max(0, left - damage);
        if (was > 0 && left === 0) for (const [id, n] of drops) bag[id] = (bag[id] ?? 0) + n;
        assert.deepEqual(bag, i < swings ? {} : {
          [data.item]: data.yield, ...(ore === "stone" ? {} : { mat_stone: 1 }),
        });
      }
    }
  }
});

const recipes = [...RECIPES, ...BASE_RECIPES];
// Reachability with renewable quantities, assuming stations and level access.
// Only hand nodes, seams, recipes and explicitly supplied external rewards count.
function reachable(external: string[]) {
  const have = new Set([...external, ...NODE_DEFS.filter(n => !n.tier && !n.seal).map(n => n.item)]);
  let size;
  do {
    size = have.size;
    const tier = Math.max(0, ...Array.from(have, power));
    for (const ore of ores) if (seamDamage(ore, tier)) have.add(ORES[ore].item);
    for (const recipe of recipes) if (recipe.inputs.every(i => have.has(i.id))) have.add(recipe.out);
  } while (have.size !== size);
  return have;
}

test("E03 main | renewable seam-only route stalls at iron, external routes unlock the ladder", () => {
  const start = reachable([]);
  for (const id of ["wpn_stone_pick", "wpn_copper_pick", "wpn_home_bronze_pick"]) assert.ok(start.has(id), id);
  assert.ok(!start.has("mat_iron") && !start.has("wpn_iron_pick"));
  assert.ok(NODE_DEFS.filter(n => n.item === "mat_iron").every(n => n.tier >= 4));
  assert.ok(VEINS.some(v => v.tier <= 3 && v.loot.some(([id, n]) => id === "mat_iron" && n >= 3)));
  const rewards = (boss: string) => BOSSES[boss].rewards.map(([id]) => id);
  const middle = reachable(rewards("cookie"));
  assert.ok(middle.has("wpn_iron_pick") && middle.has("wpn_home_steel_pick"));
  assert.ok(!middle.has("mat_black_iron") && !middle.has("wpn_home_blackiron_pick"));
  const high = reachable([...rewards("cookie"), ...rewards("boe")]);
  assert.ok(high.has("wpn_fangbreaker") && high.has("wpn_home_blackiron_pick"));
  assert.ok(!high.has("mat_grave_iron"));
  const end = reachable([...high, ...rewards("grave_king")]);
  for (const ore of ores) assert.ok(end.has(ORES[ore].item), ore);
});

test("E03 main | Waste gather nodes grant grave iron one tier before the seam", () => {
  const nodes = NODE_DEFS.filter(n => n.item === ORES.graveiron.item);
  assert.equal(nodes.length, 4);
  for (const node of nodes) {
    assert.equal(node.kind, "blackiron");
    assert.equal(node.tier, 6);
    assert.equal(seamDamage("graveiron", node.tier), 0);
  }
});
