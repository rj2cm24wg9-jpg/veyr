import assert from "node:assert/strict";
import { test } from "node:test";
import { ORES } from "../data/mining.ts";
import { ITEMS } from "../data/items.ts";
import { Excavation, neighbours, type Block } from "./excavation.ts";
import { STARTER_PATCH, starterProtection } from "./excavationProtection.ts";
import { blockYield, exposedNuggets, MAX_NUGGETS, oreAt, POCKETS } from "./excavationOre.ts";

const cut = () => new Excavation((x, z) => x / 20 + z / 40, STARTER_PATCH, starterProtection((x, z) => x / 20 + z / 40));

test("every pocket is one connected body of real ore that the starter cut can reach, and none overlap", () => {
  const all = POCKETS.flatMap((p) => p.blocks.map(String));
  assert.equal(new Set(all).size, all.length);
  for (const { ore, blocks } of POCKETS) {
    for (const b of blocks) {
      assert.equal(cut().issue([...b] as Block), null, `${ore} ${b} can be dug`);
      assert.equal(oreAt([...b] as Block), ore);
    }
    const seen = new Set([String(blocks[0])]);
    for (let grew = true; grew;) {
      grew = false;
      for (const b of blocks) if (!seen.has(String(b)) && neighbours([...b] as Block).some((n) => seen.has(String(n)))) grew = !!seen.add(String(b));
    }
    assert.equal(seen.size, blocks.length, ore + " is connected");
    const [item, n] = blockYield(ore);
    assert.ok(ITEMS[item] && n > 0);
  }
  assert.equal(oreAt([-38, 6, 0]), "stone");
});

test("copper shows at the surface, tin and coal stay hidden until a cut opens them, and mined ore disappears", () => {
  const field = cut();
  const shown = () => new Set(exposedNuggets(field).map((n) => n.ore));
  assert.deepEqual([...shown()], ["copper"]);
  field.cut([-33, 12, 0]);
  assert.deepEqual(shown(), new Set(["copper", "tin"]));
  for (const b of [[-35, 10, 0], [-35, 10, 1], [-35, 10, 2]] as Block[]) field.cut(b);
  assert.deepEqual(shown(), new Set(["copper", "tin", "coal"]));
  for (const { blocks } of POCKETS) for (const b of blocks) field.cut([...b] as Block);
  assert.equal(exposedNuggets(field).length, 0);
  assert.ok(MAX_NUGGETS >= 16 * 6);
});

test("the Stone Pick takes copper and tin; the Copper Pick that copper makes is what coal needs", () => {
  const stone = ITEMS.wpn_stone_pick.tier, copper = ITEMS.wpn_copper_pick.tier;
  assert.ok(stone >= ORES.copper.tier && stone >= ORES.tin.tier);
  assert.ok(stone < ORES.coal.tier && copper >= ORES.coal.tier);
});
