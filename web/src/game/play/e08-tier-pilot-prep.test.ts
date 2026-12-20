import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PLAY_ITEMS as items, RECIPES } from "../data/items.ts";
import { NODE_DEFS } from "../data/world.ts";
import { ORES, SEAMS, seamDamage, seamDrops } from "../data/mining.ts";
import { BOSSES } from "../data/bosses.ts";
import { STATIONS } from "../data/zones.ts";
import { addItem, canMine, countOf, equip, equipped, tryCraft, type Stack } from "../rules.ts";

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

test("Cookie reward and seal are independent requirements for the overworld iron nodes", () => {
  const iron = NODE_DEFS.filter(n => n.zone === "over" && n.item === "mat_iron");
  assert.deepEqual(iron.map(n => n.id), ["iron_0", "iron_1"]);
  const boss = BOSSES.cookie;
  assert.deepEqual(boss.rewards.filter(([id]) => id === "wpn_cookie_pick"), [["wpn_cookie_pick", 1]]);
  const pick = items.wpn_cookie_pick.tier;
  const seals = ["seal_" + boss.flag];
  for (const n of iron) {
    assert.equal(canMine(n.tier, n.seal ?? null, pick, []), "sealed");
    assert.equal(canMine(n.tier, n.seal ?? null, items.wpn_copper_pick.tier, seals), "tier");
    assert.equal(canMine(n.tier, n.seal ?? null, pick, seals), "");
  }
});

// Synthetic review records. A passing fixture never certifies live content.
const pilot = ["E03", "E04", "E05", "S01", "T1–2 playtest", "first ore gate", "boss exit mapped"];
function readyForS03(evidence: Set<string>) {
  return ["S02", ...pilot].every(key => evidence.has(key));
}

test("S03 needs S02 and the playable pilot, independently of T3–15 completion", () => {
  const required = ["S02", ...pilot];
  assert.ok(readyForS03(new Set(required)));
  for (const missing of required) {
    assert.equal(readyForS03(new Set([...required.filter(k => k !== missing), "T15"])), false, missing);
  }
});

const checks = ["ore", "tool", "armour", "weapon", "recipe", "repair", "upgrade", "assets", "balance", "playtest"];
type Row = {
  tier: number; layer: number; boss: string; prior: number; opens: string;
  evidence: Record<string, string>;
};

function complete(first: number, last: number, rows: Row[]) {
  return rows.length === last - first + 1 && rows.every((row, i) => {
    const tier = first + i;
    return row.tier === tier && row.prior === tier - 1 && row.layer === Math.ceil(tier / 3)
      && row.boss === (tier === 15 ? "stevie" : "slot-" + tier)
      && row.opens === (tier === 15 ? "postgame" : "deposit-" + (tier + 1))
      && checks.every(key => row.evidence[key]?.trim());
  });
}

for (const [first, layers] of [
  [3, [1, 2, 2, 2]], [7, [3, 3, 3, 4]], [11, [4, 4, 5, 5]], [15, [5]],
] as const) {
  const last = first + layers.length - 1;
  test("E08 milestone " + first + "–" + last + " requires its own ordered boss, layer and evidence per tier", () => {
    const rows = layers.map((layer, i): Row => {
      const tier = first + i;
      return { tier, layer, prior: tier - 1, boss: tier === 15 ? "stevie" : "slot-" + tier,
        opens: tier === 15 ? "postgame" : "deposit-" + (tier + 1),
        evidence: Object.fromEntries(checks.map(key => [key, "fixture/" + tier + "/" + key])) };
    });
    assert.ok(complete(first, last, rows));
    assert.equal(complete(first, last, rows.slice(1)), false);
    for (const row of rows) {
      for (const patch of [{ layer: row.layer + 1 }, { boss: "wrong" }, { prior: row.tier }, { opens: "" },
        ...checks.map(key => ({ evidence: { ...row.evidence, [key]: "" } }))]) {
        assert.equal(complete(first, last, rows.map(r => r === row ? { ...r, ...patch } : r)), false);
      }
    }
  });
}
