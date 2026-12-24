import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { QUEST_BY_ID } from "../game/data/quests.ts";
import { ITEMS } from "../game/data/items.ts";
import { starterBeat } from "../game/systems/starter.ts";
import { STARTS_WITH, carried, earned, firstGear, gearOf, journeyOf, markOf, newJourney, pays, stepTo } from "./heroJourney.ts";

const item = (def: string, count = 1) => ({ uid: def, def, count, equipped: false }) as never;
const done = { s: 9, b: 0, done: true };

test("a new hero starts at level 1 with Tanic to see, and is told what he pays", () => {
  const j = newJourney();
  assert.equal(j.level, 1);
  assert.equal(j.next?.text, "Speak to Tanic");
  const { xp, crowns } = QUEST_BY_ID.q_bell.rewards;
  assert.equal(j.next?.pays, `${xp} XP · ${crowns} crowns · the ember`);
  assert.deepEqual([j.done, j.foes, j.crowns], [[], [], 0]);
});

test("the gear promised to a new hero is what the village then asks for, in the same order", () => {
  const got: Record<string, number> = { wpn_stone_knife: 1 }, book: Record<string, typeof done> = { q_bell: done }, seen = ["wpn_stone_knife"];
  for (let i = 0; i < 9; i++) {
    const beat = starterBeat(book, { level: 3, content: 2, zone: "over", x: 0, z: 0, count: (id) => got[id] ?? 0, charFlag: () => false, worldFlag: () => false, kills: () => 0, boss: () => false });
    if (!beat) break;
    if (beat.kind === "craft") { got[beat.item] = 1; seen.push(beat.item); }
    else { book[beat.quest.id] = done; const paid = beat.quest.rewards.items[0]?.[0]; if (beat.quest.id === "q_wolves") seen.push(paid); }
  }
  assert.deepEqual(firstGear().map((g) => g.item), seen);
  assert.ok(firstGear().every((g) => g.name === ITEMS[g.item].name));
  assert.match(firstGear().at(-1)!.how, /level 3$/);
});

test("a returning hero shows what they have on, weapon first, and nothing from the bag", () => {
  const on = (def: string) => ({ uid: def, def, count: 1, equipped: true }) as never;
  assert.deepEqual(gearOf({ items: [on("arm_iron_chest"), item("mat_leather", 2), on("arm_stump_shield"), item("wpn_stone_pick"), on("wpn_copper_sword"), on("no_such_thing")] }).map((g) => g.item), ["wpn_copper_sword", "arm_stump_shield", "arm_iron_chest"]);
  assert.deepEqual(gearOf({ items: [] }), []);
});

test("after Tanic the next step is Sera, as in the world, and the level bar moves", () => {
  const j = journeyOf({ level: 1, items: [item("wpn_stone_knife")], flags: { ember: true }, xp: 80, xp_lo: 0, xp_hi: 100, crowns: 10, quests: { q_bell: done, q_cookie: { s: 0, b: 0, done: false } } });
  assert.deepEqual(j.xp, { part: 0.8, have: 80, need: 100 });
  assert.deepEqual(j.done, ["q_bell"]);
  assert.equal(j.next?.text, "Speak to Sera");
  assert.equal(j.next?.pays, pays(QUEST_BY_ID.q_wolves));
});

test("a hunt under way shows its count", () => {
  const j = journeyOf({ level: 1, items: [item("wpn_stone_knife")], flags: {}, quests: { q_bell: done, q_wolves: { s: 0, b: 1, done: false } }, kill_counts: { wolf: 3 } });
  assert.match(j.next!.sub, /2\/5$/);
});

test("foes are listed in campaign order, whatever order they fell in", () => {
  const marks = { k: { boss_boe: 1, boss_bram: 1, boss_cookie: 1, wolf: 9 }, parries: 0, dodges: 0, falls: 0, crafts: 0, z: [] };
  assert.deepEqual(journeyOf({ level: 9, items: [], flags: {}, marks }).foes, ["Cookie", "Bram", "Boe"]);
});

test("at the level cap, or on a realm that sends no experience, there is no bar", () => {
  assert.equal(journeyOf({ level: 100, items: [], flags: {}, xp: 5, xp_lo: 5, xp_hi: 5 }).xp, null);
  assert.equal(journeyOf({ level: 3, items: [], flags: {} }).xp, null);
});

test("coming back tells only what was gained since setting out", () => {
  const was = markOf({ level: 1, items: [], flags: {}, xp: 0, crowns: 12 });
  const now = markOf({ level: 2, items: [], flags: {}, xp: 1200, crowns: 10, quests: { q_bell: done } });
  assert.deepEqual(earned(was, now), ["Reached level 2", "The Bell Rang finished", "+1,200 XP"]);
  assert.deepEqual(earned(now, now), []);
  assert.deepEqual(earned(null, now), []);
});

test("the kit a new hero is promised is the one the realm gives", () => {
  const sql = readFileSync(new URL("../../server/schema.sql", import.meta.url), "utf8");
  const make = sql.slice(sql.lastIndexOf("function vm_create_character(")).split("end $$;")[0];
  const given = [...make.matchAll(/vm_add_item\(v_id, '(\w+)', (\d+)\)/g)].map((m) => ({ def: m[1], count: Number(m[2]), equipped: make.includes(`set equipped = true where character_id = v_id and def = '${m[1]}'`) }));
  assert.deepEqual(STARTS_WITH, given);
  assert.deepEqual(carried(STARTS_WITH).map((k) => k.text), ["Village Wool", "Bare fists", "Empty bag"]);
});

test("a hero who carries more is told so from their own record", () => {
  const items = [{ def: "arm_cloth", count: 1, equipped: true }, { def: "wpn_stone_knife", count: 1, equipped: true }, { def: "mat_wood", count: 3, equipped: false }];
  assert.deepEqual(carried(items).map((k) => k.text), ["Stone Knife", "Village Wool", "3 in the bag"]);
});

test("stepping through the heroes goes round and never leaves the list", () => {
  assert.deepEqual([0, 1, 2].map((at) => stepTo(at, 1, 3)), [1, 2, 0]);
  assert.deepEqual([0, 1, 2].map((at) => stepTo(at, -1, 3)), [2, 0, 1]);
  assert.equal(stepTo(0, 1, 1), 0);
  assert.equal(stepTo(0, -1, 0), 0);
});
