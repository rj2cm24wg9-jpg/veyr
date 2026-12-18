import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { BOSSES } from "../../data/bosses.ts";
import { ITEMS, SET_BONUS } from "../../data/items.ts";
import { QUEST_BY_ID } from "../../data/quests.ts";
import { autoStarts, canStart, nextWork, roadDone, waived, type QuestBook, type QuestCtx } from "../../systems/quests.ts";
import { gateOpen } from "../../rules.ts";
import { bossTune } from "../../data/bosstune.ts";

/**
 * STEVIE-03: Burger Land is a stage of the main road. Three lieutenants stand between the bun arch and the
 * Griddle; each pays part of the Griddle set and a sword; Stevie wakes only once all three are down, and the
 * Green Gate wants his Golden Patty as well as Cookie's Core.
 */

const CREW = ["gus", "sal", "pete"] as const;
const done = (...ids: string[]): QuestBook => Object.fromEntries(ids.map((id) => [id, { s: 9, b: 0, done: true }]));
const ctx = (o: Partial<QuestCtx> = {}): QuestCtx => ({
  level: 5, content: 2, zone: "over", x: 0, z: 0, count: () => 0, charFlag: () => false, worldFlag: () => false, kills: () => 0, boss: () => false, ...o,
});

test("the lieutenants stand in Burger Land, in order, each needing the ones before, and Stevie needs all three", () => {
  let hp = 0;
  CREW.forEach((id, i) => {
    const b = BOSSES[id];
    assert.ok(b, id);
    assert.equal(b.zone, "burger");
    assert.equal(b.flag, id);
    assert.deepEqual(b.needs ?? [], CREW.slice(0, i), id + " needs the ones before");
    if (i) assert.ok(b.sealed, id + " says why it will not fight yet");
    assert.ok(b.hp > hp, id + " is tougher than the last");
    hp = b.hp;
    assert.ok(b.hp < BOSSES.stevie.hp, id + " is gentler than Stevie");
    assert.ok(bossTune(id, 1)!.dmg < bossTune("stevie", 1)!.dmg, id + " hits softer than Stevie");
  });
  assert.deepEqual(BOSSES.stevie.needs, [...CREW]);
  assert.ok(BOSSES.stevie.sealed);
});

test("the arenas sit off the sauce lane, apart from each other and from the Griddle and the arch", () => {
  const src = readFileSync(new URL("../../world/zones/burger.ts", import.meta.url), "utf8");
  // the lane formula the zone uses (kept in step with grillhand.test.ts)
  assert.ok(src.includes("Math.sin(z * 0.07) * 3 * smoothstep(8, 20, z) * (1 - smoothstep(46, 56, z))"));
  const all = [...CREW.map((id) => BOSSES[id]), BOSSES.stevie];
  for (const b of all) {
    assert.ok(Math.abs(b.x) + b.r <= 36, b.id + " fits the zone");
    assert.ok(b.z - b.r > 3, b.id + " clear of the bun arch");
  }
  for (const id of CREW) {
    const b = BOSSES[id];
    assert.ok(Math.abs(b.x) - b.r >= 8, id + " leaves the lane clear");
    for (const o of all) if (o !== b) assert.ok(Math.hypot(b.x - o.x, b.z - o.z) > b.r + o.r, `${id} and ${o.id} do not overlap`);
  }
});

test("between them the lieutenants pay the whole Griddle set and two swords; Stevie pays the Golden Patty", () => {
  const paid = CREW.flatMap((id) => BOSSES[id].rewards.map(([it]) => it));
  const set = Object.values(ITEMS).filter((it) => it.set === "griddle").map((it) => it.id).sort();
  assert.equal(set.length, 6, "helm, plate, mitts, greaves, boots and the lid");
  for (const id of set) assert.ok(paid.includes(id), id + " is earned from a lieutenant");
  for (const id of ["wpn_grease_sword", "wpn_charsteel_sword"]) {
    assert.ok(paid.includes(id), id);
    assert.equal(ITEMS[id].family, "sword");
    assert.equal(ITEMS[id].soulbound, true);
  }
  assert.ok(ITEMS.wpn_charsteel_sword.damage! > ITEMS.wpn_grease_sword.damage!, "the later sword is the better one");
  assert.ok(SET_BONUS.griddle && SET_BONUS.griddle.pieces <= set.length);
  assert.ok(BOSSES.stevie.rewards.some(([it]) => it === "key_golden_patty"));
  // every lieutenant has its own build in the boss registry
  const reg = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  for (const id of CREW) assert.match(reg, new RegExp(`registerBoss\\("${id}"`));
  assert.ok(existsSync(new URL("./burgercrew.ts", import.meta.url)));
});

test("the Green Gate wants Stevie's seal on the Burger Land road, and only Cookie's where Burger Land is not on it", () => {
  assert.equal(gateOpen(["seal_cookie"]), true, "a realm without Burger Land");
  assert.equal(gateOpen(["seal_cookie"], true), false, "Cookie alone is not enough on the new road");
  assert.equal(gateOpen(["seal_stevie"], true), false);
  assert.equal(gateOpen(["seal_cookie", "seal_stevie"], true), true);
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.match(src, /gateOpen\(worldFlags\[BOSSES\.stevie\.flag\] \? \[\.\.\.seals, "seal_stevie"\] : seals, burger\)/);
  assert.match(src, /needs\?\.some\(\(f\) => !worldFlags\[f\]/, "a sealed boss does not wake");
});

test("the Golden Patty is the main road between Caller Cookie and the Green Gate", () => {
  const q = QUEST_BY_ID.q_burger;
  assert.ok(q.main);
  assert.deepEqual(q.requires, ["q_cookie"]);
  assert.deepEqual(QUEST_BY_ID.q_gate.requires, ["q_burger"]);
  assert.deepEqual(q.steps.filter((s) => s.k === "boss").map((s) => s.boss), [...CREW, "stevie"]);
  assert.equal(q.steps[0].k, "reach");
  assert.equal(q.steps[0].zone, "burger");
  const hosted = new Set(["q_burger"]);
  // a new character: after Cookie the road goes to Burger Land, and the gate waits for it
  assert.deepEqual(autoStarts(done("q_bell", "q_cookie"), 1, 2, hosted), ["q_burger"]);
  assert.equal(canStart(done("q_bell", "q_cookie"), QUEST_BY_ID.q_gate, 1, 2, hosted), false);
  assert.equal(nextWork(done("q_bell", "q_cookie"), ctx({ hostedQuestIds: hosted }))?.quest.id, "q_burger");
  assert.deepEqual(autoStarts(done("q_bell", "q_cookie", "q_burger"), 1, 2, hosted), ["q_gate"]);
});

test("old saves and old realms keep their road: Burger Land is waived, not forced", () => {
  const hosted = new Set(["q_burger"]);
  // a character already on the Green Gate's road when Burger Land arrived
  const veteran: QuestBook = { ...done("q_bell", "q_cookie"), q_gate: { s: 1, b: 0, done: false } };
  assert.equal(waived(veteran, "q_burger", hosted), true);
  assert.deepEqual(autoStarts(veteran, 5, 2, hosted), []);
  assert.equal(canStart(veteran, QUEST_BY_ID.q_burger, 5, 2, hosted), false);
  // one who walked the road already is not held back by a quest that did not exist
  const mains = Object.values(QUEST_BY_ID).filter((x) => x.main && x.id !== "q_burger").map((x) => x.id);
  assert.equal(roadDone(done(...mains), 2, hosted), true);
  // a realm that does not carry the quest (asked, and it said no): the gate quest starts straight after Cookie
  const none = new Set<string>();
  assert.equal(waived(done("q_bell", "q_cookie"), "q_burger", none), true);
  assert.deepEqual(autoStarts(done("q_bell", "q_cookie"), 1, 2, none), ["q_gate"]);
  // a character who took it keeps it, whatever happens after
  const taking: QuestBook = { ...done("q_bell", "q_cookie"), q_burger: { s: 2, b: 0, done: false } };
  assert.equal(waived(taking, "q_burger", hosted), false);
  assert.equal(roadDone(taking, 2, hosted), false);
});
