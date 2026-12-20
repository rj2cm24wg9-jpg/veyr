import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PLAY_ITEMS as items, RECIPES } from "../data/items.ts";
import { NODE_DEFS } from "../data/world.ts";
import { ORES, SEAMS, seamDamage, seamDrops } from "../data/mining.ts";
import { STATIONS } from "../data/zones.ts";
import { addItem, countOf, equip, equipped, tryCraft, type Stack } from "../rules.ts";

test("E08 T1 to T2 | gather, craft, refuse knife, mine copper, reload and forge the next pick", () => {
  let bag: Stack[] = [];
  for (const node of NODE_DEFS.filter(n => n.zone === "over" && !n.seal && n.tier === 0 &&
    ["flint", "wood", "fibre"].includes(n.kind))) bag = addItem(bag, node.item, node.max, randomUUID);
  function make(id: string, level: number) {
    const r = RECIPES.find(r => r.id === id)!;
    assert.ok(r.station === "hand" || STATIONS.some(s => s.zone === "over" && s.kind === r.station));
    const result = tryCraft(bag, id, r.station, randomUUID, level);
    assert.ok(result.ok, result.reason);
    bag = equip(result.items, result.items.find(s => s.def === r.out)!.uid);
    assert.equal(equipped(bag, "main")?.def, r.out);
  }
  function power() {
    const d = items[equipped(bag, "main")!.def];
    return d.moveset.includes("pick") ? d.tier : 0;
  }
  make("recipe_stone_knife", 1);
  assert.equal(items.wpn_stone_knife.tier, 1);
  assert.equal(seamDamage("copper", power()), 0);
  assert.deepEqual(seamDrops("copper", power()), []);
  make("recipe_stone_pick", 1);
  assert.equal(power(), 2);
  const seams = SEAMS.filter(s => s.zone === "over" && s.ore === "copper").slice(0, 2);
  assert.equal(new Set(seams.map(s => s.id)).size, 2);
  for (const seam of seams) {
    let left: number = ORES[seam.ore].hits;
    for (let swing = 1; swing <= 5; swing++) {
      const before = left;
      left = Math.max(0, left - seamDamage(seam.ore, power()));
      if (before && !left) {
        assert.equal(swing, 4);
        for (const [id, n] of seamDrops(seam.ore, power())) bag = addItem(bag, id, n, randomUUID);
      }
    }
  }
  assert.equal(countOf(bag, "mat_copper"), 6);
  assert.equal(countOf(bag, "mat_stone"), 2);
  bag = JSON.parse(JSON.stringify(bag));
  assert.equal(tryCraft(bag, "recipe_copper_pick", "forge", randomUUID, 1).reason, "level");
  make("recipe_copper_pick", 2);
  assert.equal(countOf(bag, "wpn_stone_pick"), 0);
  assert.equal(countOf(bag, "mat_copper"), 2);
  assert.equal(power(), 3);
  assert.equal(seamDamage("coal", power()), 1);
});
