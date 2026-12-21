import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { bossTune, Pressure } from "../../data/bosstune.ts";
import { ITEMS } from "../../data/items.ts";
import { PORTALS, ZONES, zoneAt } from "../../data/zones.ts";
import { BURGER_GATE } from "../../world/burgerPlaces.ts";

const glb = () => {
  const b = readFileSync(new URL("../../../../public/models/shared_boss_stevie_a.glb", import.meta.url));
  return { size: b.length, json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")) };
};

test("STEVIE-01: Stevie is a boss of Burger Land with his own unique drop and once-only flag", () => {
  const def = BOSSES.stevie;
  assert.equal(def.zone, "burger");
  assert.equal(def.flag, "stevie");
  const B = ZONES.burger.bounds;
  assert.ok(def.x - def.r > B.minX && def.x + def.r < B.maxX && def.z - def.r > B.minZ && def.z + def.r < B.maxZ, "the Griddle sits inside the land");
  const flipper = ITEMS[def.rewards[0][0]];
  assert.equal(flipper.id, "wpn_stevie_flipper");
  assert.equal(flipper.rarity, "unique");
  assert.equal(flipper.soulbound, true);
  for (const [id] of def.rewards) assert.ok(ITEMS[id], id);
});

test("STEVIE-01: Burger Land is reachable from the Kingdom and back, and its world x resolves to the zone", () => {
  const inn = PORTALS.find((p) => p.id === "kingdom_burger")!;
  const out = PORTALS.find((p) => p.id === "burger_kingdom")!;
  assert.deepEqual([inn.from, inn.to, out.from, out.to], ["kingdom", "burger", "burger", "kingdom"]);
  assert.deepEqual([inn.x, inn.z], [BURGER_GATE.x, BURGER_GATE.z]);
  assert.ok(!inn.flag && !inn.chapter, "the bun arch needs no key");
  // each door lands you clear of the door back, so nobody bounces
  assert.ok(Math.hypot(inn.tx - out.x, inn.tz - out.z) > out.r + 0.5);
  assert.ok(Math.hypot(out.tx - inn.x, out.tz - inn.z) > inn.r + 0.5);
  assert.equal(zoneAt(ZONES.burger.ox + BOSSES.stevie.x), "burger");
  assert.equal(zoneAt(ZONES.mine.ox), "mine");
  assert.equal(ZONES.burger.indoor, false);
});

test("STEVIE-01: his pressure is his own, splitting between the nearest and the farthest fighter", () => {
  const t = bossTune("stevie", 3)!;
  assert.equal(t.press.pattern, "split");
  assert.equal(t.press.targets, 2);
  assert.equal(bossTune("stevie", 1)!.press.targets, 1);
  const foes = [{ id: "a", x: 1, z: 0 }, { id: "b", x: 5, z: 0 }, { id: "c", x: 9, z: 0 }];
  const p = new Pressure<(typeof foes)[0]>("stevie", () => 0);
  const hits: { target: { id: string } }[] = [];
  // the first order and the second land 0.15 s apart; read one round of the pressure
  for (let i = 0; i < 400 && hits.length < 2; i++) hits.push(...p.step(0.1, 2, foes, 0, 0));
  assert.deepEqual(hits.map((h) => h.target.id).sort(), ["a", "c"]);
});

test("STEVIE-01: the shipped model is rigged, animated and within the house budget", () => {
  const { size, json } = glb();
  assert.ok(size > 0.7e6 && size < 1.25e6, `size ${size}`);
  assert.ok(json.skins?.[0]?.joints.length >= 20, "a real skeleton");
  const clips = new Set((json.animations ?? []).map((a: { name: string }) => a.name));
  for (const c of ["Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Stab", "2H_Melee_Attack_Chop", "Hit_A", "Death_A"]) assert.ok(clips.has(c), c);
  const names = new Set(json.nodes.map((n: { name?: string }) => n.name));
  assert.ok(names.has("head") && names.has("handslot.r"), "the head and weapon hand are findable");
  assert.deepEqual([...json.extensionsUsed].sort(), ["EXT_meshopt_compression", "KHR_texture_basisu"]);
});
