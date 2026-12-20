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

// Everything below is a proposal fixture, separate from live terrain and balance.
const hardness = { soil: 0, sand: 0, clay: 2, stone: 2, gravel: 0, rock: 3 };
type Surface = keyof typeof hardness;
function canDig(tool: string, surface: Surface) {
  return (tool === "hands" || power(tool) > 0) && power(tool) >= hardness[surface];
}

test("E03 proposal | hands, all picks and wrong tools across six surfaces and both ore exposures", () => {
  for (const tool of ["hands", ...Object.keys(PLAY_ITEMS)]) {
    const tier = power(tool);
    const allowed = tier >= 3 ? ["soil", "sand", "clay", "stone", "gravel", "rock"]
      : tier === 2 ? ["soil", "sand", "clay", "stone", "gravel"]
      : tool === "hands" ? ["soil", "sand", "gravel"] : [];
    const surfaces = Object.keys(hardness) as Surface[];
    assert.deepEqual(surfaces.filter(s => canDig(tool, s)), allowed, tool);
    for (const ore of ores) {
      // Hidden seam needs a separate host removal. Exposed seam bypasses host only.
      const exposed = seamDamage(ore, tier) > 0;
      const hidden = canDig(tool, "rock") && exposed;
      assert.equal(exposed, tier >= gates[ore]);
      assert.equal(hidden, tier >= Math.max(3, gates[ore]));
    }
  }
});

test("E03 proposal | a finite craft path pays every input before unlocking deeper deposits", () => {
  const bag = new Map<string, number>();
  function add(id: string, n: number) {
    assert.ok(PLAY_ITEMS[id] && Number.isSafeInteger(n) && n > 0);
    bag.set(id, (bag.get(id) ?? 0) + n);
  }
  function spend(id: string, n: number) {
    const balance = bag.get(id) ?? 0;
    assert.ok(n > 0 && balance >= n, id);
    bag.set(id, balance - n);
  }
  function craft(id: string) {
    const r = recipes.find(r => r.id === id);
    assert.ok(r);
    for (const i of r.inputs) spend(i.id, i.n);
    add(r.out, "n" in r ? r.n ?? 1 : 1);
  }
  function mine(ore: Ore, tool: string, deposits: number) {
    assert.ok(bag.get(tool));
    const bundle = seamDrops(ore, power(tool));
    assert.ok(bundle.length, ore);
    for (const [id, n] of bundle) add(id, n * deposits);
  }
  for (const n of NODE_DEFS.filter(n => n.zone === "over" && !n.tier && !n.seal)) add(n.item, n.max);
  craft("recipe_stone_pick");
  mine("copper", "wpn_stone_pick", 2); // must be exposed before rock unlocks
  craft("recipe_copper_pick");
  mine("coal", "wpn_copper_pick", 5);
  // Proposed limited bootstrap deposits, separate from ordinary seam gates.
  function starter(tool: string, tier: number, ore: Ore, units: number) {
    assert.ok(bag.get(tool) && power(tool) >= tier && tier < gates[ore]);
    add(ORES[ore].item, units);
  }
  starter("wpn_copper_pick", 3, "iron", 3);
  craft("recipe_iron_pick");
  mine("iron", "wpn_iron_pick", 4);
  for (let i = 0; i < 5; i++) craft("recipe_steel");
  craft("recipe_home_plank");
  craft("recipe_home_plank");
  craft("recipe_home_steel_pick");
  starter("wpn_home_steel_pick", 5, "blackiron", 4);
  craft("recipe_home_blackiron_pick");
  mine("blackiron", "wpn_home_blackiron_pick", 2);
  // Test-only T7 upgrade cost. No item registration or boss reward assumed.
  spend("wpn_home_blackiron_pick", 1);
  spend("mat_black_iron", 4);
  spend("mat_plank", 2);
  for (const ore of ores) assert.ok(seamDamage(ore, 7) > 0);
});

test("E03 proposal | full pack refuses the whole bundle including incidental stone", () => {
  function finish(ore: Ore, tier: number, capacity: number) {
    const drops = seamDrops(ore, tier);
    if (!drops.length || drops.reduce((sum, [, n]) => sum + n, 0) > capacity)
      return { left: 1, drops: [], spent: 0 };
    return { left: 0, drops, spent: 1 };
  }
  for (const ore of ores) {
    const { tier, yield: n } = ORES[ore];
    const needed = n + Number(ore !== "stone");
    const refused = { left: 1, drops: [], spent: 0 };
    assert.deepEqual(finish(ore, tier - 1, needed), refused);
    assert.deepEqual(finish(ore, tier, 0), refused);
    assert.deepEqual(finish(ore, tier, needed - 1), refused);
    assert.deepEqual(finish(ore, tier, needed), { left: 0, drops: seamDrops(ore, tier), spent: 1 });
  }
});

test("E03 proposal | renewal changes only depleted ore in eligible natural hosts", () => {
  const delay = { common: 150, rare: 900 };
  type Cell = { solid: boolean; dug: boolean; placed: boolean; base: boolean; protected: boolean; depleted: boolean };
  function renew(cell: Cell, rarity: keyof typeof delay, elapsed: number) {
    if (!cell.solid || cell.dug || cell.placed || cell.base || cell.protected || !cell.depleted || elapsed < delay[rarity])
      return cell;
    return { ...cell, depleted: false };
  }
  assert.ok(delay.rare > delay.common);
  for (const rarity of ["common", "rare"] as const) {
    for (let mask = 0; mask < 64; mask++) {
      const cell = Object.freeze({ solid: !(mask & 1), dug: !!(mask & 2), placed: !!(mask & 4),
        base: !!(mask & 8), protected: !!(mask & 16), depleted: !(mask & 32) });
      assert.equal(renew(cell, rarity, delay[rarity] - 1), cell);
      for (const elapsed of [delay[rarity], 1e9]) {
        const next = renew(cell, rarity, elapsed);
        assert.deepEqual(next, mask === 0 ? { ...cell, depleted: false } : cell);
        assert.equal(renew(next, rarity, elapsed), next);
      }
    }
  }
});
