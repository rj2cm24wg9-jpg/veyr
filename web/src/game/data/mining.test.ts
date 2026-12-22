import assert from "node:assert/strict";
import test from "node:test";
import { ORES, SEAMS, VEINS, broken, mineCenter, mineTierAt, mineWidth, pickFor, seamDamage, seamDrops, seamInFront, veinRefusal, zoneBand, type Ore } from "./mining.ts";
import { GRAVES } from "./naming.ts";
import { FINDS } from "./explore.ts";
import { ZONES } from "./zones.ts";
import { ITEMS } from "./items.ts";
import { tryCraft } from "../rules.ts";

test("a third-person seam must be ahead of the camera heading", () => {
  assert.equal(seamInFront(1, 2, 0), true);
  assert.equal(seamInFront(1, 2, Math.PI), false);
  assert.equal(seamInFront(2, -1, Math.PI / 2), true);
  assert.equal(seamInFront(-2, -1, Math.PI / 2), false);
});

test("every ore wall sits in an outdoor land, clear of other finds, and pays in real items", () => {
  assert.equal(new Set(VEINS.map((v) => v.id)).size, VEINS.length);
  for (const v of VEINS) {
    const b = ZONES[v.zone].bounds;
    assert.equal(ZONES[v.zone].indoor, false, v.id);
    assert.ok(v.x > b.minX + 10 && v.x < b.maxX - 10 && v.z > b.minZ + 10 && v.z < b.maxZ - 10, v.id);
    for (const f of [...FINDS, ...GRAVES]) if (f.zone === v.zone) assert.ok(Math.hypot(f.x - v.x, f.z - v.z) > 8, v.id + " near " + f.id);
    assert.ok(v.loot.length > 0);
    for (const [id, n] of v.loot) assert.ok(ITEMS[id] && n > 0, v.id + " " + id);
  }
});

test("some pick in the game can break every wall, and each wall names one that does", () => {
  const picks = Object.values(ITEMS).filter((d) => d.moveset.includes("pick"));
  for (const v of VEINS) {
    const able = picks.filter((p) => p.tier >= v.tier);
    assert.ok(able.length > 0, v.id);
    assert.ok(able.some((p) => v.needs.includes(p.name)), v.id + " needs " + v.needs);
  }
});

test("a wall refuses a weaker pick and no pick, and old saves have none broken", () => {
  const v = VEINS[1];
  assert.match(veinRefusal(v, 0)!, /no pick at all/);
  assert.match(veinRefusal(v, v.tier - 1)!, /or better/);
  assert.equal(veinRefusal(v, v.tier), null);
  assert.equal(veinRefusal(v, 9), null);
  assert.equal(broken(undefined, v.id), false);
  assert.equal(broken([v.id], v.id), true);
});

test("ore seams require their pick tier, take several impacts and pay their configured ore and stone", () => {
  for (const [ore, d] of Object.entries(ORES) as [Ore, typeof ORES[Ore]][]) {
    assert.ok(d.hits >= 3);
    assert.ok(ITEMS[d.item]);
    assert.ok(Object.values(ITEMS).some((pick) => pick.moveset.includes("pick") && pick.tier === d.tier));
    assert.equal(seamDamage(ore, d.tier - 1), 0);
    assert.equal(seamDamage(ore, d.tier), 1);
    assert.equal(seamDamage(ore, d.tier + 1), 2);
    assert.equal(seamDamage(ore, 20), 2);
    assert.deepEqual(seamDrops(ore, d.tier - 1), []);
    assert.deepEqual(seamDrops(ore, d.tier), ore === "stone" ? [[d.item, d.yield]] : [[d.item, d.yield], ["mat_stone", 1]]);
  }
});

test("ore seams are unique and the mine's rare deposits are deeper and inside the galleries", () => {
  assert.equal(new Set(SEAMS.map(({ id }) => id)).size, SEAMS.length);
  assert.ok(new Set(SEAMS.map(({ zone }) => zone)).size >= 5);
  const mine = SEAMS.filter(({ zone }) => zone === "mine");
  for (const seam of mine) assert.ok(Math.abs(seam.x - mineCenter(seam.z)) <= mineWidth(seam.z));
  assert.ok(Math.min(...mine.filter((s) => s.ore === "graveiron").map((s) => s.z)) >
    Math.max(...mine.filter((s) => s.ore === "iron").map((s) => s.z)));
});

test("ore from one iron and one coal seam can be smelted at the smith", () => {
  const bag = [...seamDrops("iron", 4), ...seamDrops("coal", 4)].map(([def, count], i) => ({ def, count, uid: `ore${i}`, equipped: false }));
  assert.equal(tryCraft(bag, "recipe_steel", "forge", () => "steel").reason, "station");
  const crafted = tryCraft(bag, "recipe_steel", "blacksmith", () => "steel");
  assert.ok(crafted.ok);
  assert.equal(crafted.made, "mat_steel");
});

test("every ore names a pick to go and make, and it is a pick that can break it", () => {
  for (const [ore, d] of Object.entries(ORES) as [Ore, typeof ORES[Ore]][]) {
    const name = pickFor(d.tier);
    assert.ok(name, ore);
    const pick = Object.values(ITEMS).find((i) => i.name === name)!;
    assert.ok(pick.moveset.includes("pick") && pick.tier >= d.tier, ore);
    assert.ok(seamDamage(ore, pick.tier) > 0, ore);
  }
  assert.equal(pickFor(2), "Stone Pick");
  assert.equal(pickFor(3), "Copper Pick", "coal must not ask for a Bronze Pick, which is made with coal");
  assert.equal(pickFor(4), "Iron Pick");
  assert.equal(pickFor(99), null);
});

test("a tier asks for the plain pick before a soulbound reward when both reach it", () => {
  for (const tier of [2, 3, 4, 6]) {
    const named = Object.values(ITEMS).find((i) => i.name === pickFor(tier))!;
    const plain = Object.values(ITEMS).some((i) => i.moveset.includes("pick") && !i.soulbound && i.tier >= tier);
    assert.equal(named.soulbound, !plain, "tier " + tier);
  }
});

test("each land's band spans its ores, and the mine is the one place that runs from the cheapest to the deepest", () => {
  assert.equal(zoneBand("citadel"), null);
  const mine = zoneBand("mine")!;
  const overall = [...new Set(SEAMS.map((s) => ORES[s.ore].tier))];
  assert.equal(mine.hi, Math.max(...overall));
  assert.equal(mine.lo, Math.min(...overall));
  assert.deepEqual(mine.ores, [...mine.ores].sort((a, b) => ORES[a].tier - ORES[b].tier));
  for (const zone of new Set(SEAMS.map((s) => s.zone))) {
    const b = zoneBand(zone)!;
    assert.ok(b.lo <= b.hi && b.ores.length > 0, zone);
    if (zone !== "mine") assert.ok(b.hi < mine.hi || b.hi <= 6, zone);
  }
});

test("the mine asks more of a pick the deeper it goes, in the order the lodes are laid", () => {
  const depth = (z: number) => mineTierAt(z, 3) ?? 0;
  assert.ok(depth(12) <= 3);
  assert.ok(depth(60) >= 4);
  assert.equal(depth(83), ORES.graveiron.tier);
  assert.equal(mineTierAt(2, 3), null);
  const zs = SEAMS.filter((s) => s.zone === "mine").map((s) => s.z).sort((a, b) => a - b);
  const early = Math.max(...zs.filter((z) => z <= 30).map((z) => depth(z)));
  const late = Math.max(...zs.filter((z) => z >= 62).map((z) => depth(z)));
  assert.ok(late > early);
});
