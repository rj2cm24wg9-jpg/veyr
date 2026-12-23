import assert from "node:assert/strict";
import test from "node:test";
import { GROVE_LAMPS, OATH_BUCKLE, OATH_HANDS, OATH_OAK, OATH_STONE } from "../data/oath-hands.ts";
import { BOSSES } from "../data/bosses.ts";
import { QUEST_BY_ID, QUESTS } from "../data/quests.ts";
import { WORLD_FLAGS } from "../data/world.ts";
import { distToPolyline } from "../engine/noise.ts";
import { CASTLE_DOOR, GATE, PATH_EAST, PATH_MAIN, PATH_SHRINE } from "../world/layout.ts";
import { aheadDone, nextWork, npcBusiness, readyToStep, roadDone, type QuestBook, type QuestCtx } from "./quests.ts";

const road = QUEST_BY_ID.q_bram;
const ctx = (flags: string[] = [], over: Partial<QuestCtx> = {}): QuestCtx => ({
  level: 3, content: 2, zone: "kingdom", x: 0, z: 0, count: () => 0, charFlag: () => false, worldFlag: (f) => flags.includes(f), kills: () => 0, boss: (id) => flags.includes(id), ...over,
});
const done = (...ids: string[]): QuestBook => Object.fromEntries(ids.map((id) => [id, { s: 0, b: 0, done: true }]));
const at = (s: number): QuestBook => ({ ...done("q_bell", "q_cookie", "q_gate"), q_bram: { s, b: 0, done: false } });

test("Cookie leads to Bram: the Green Gate ends with Voss, and Voss has Bram's road first", () => {
  assert.deepEqual(QUEST_BY_ID.q_gate.requires, ["q_cookie"]);
  const last = QUEST_BY_ID.q_gate.steps.at(-1)!;
  assert.equal(last.npc, "voss");
  assert.ok(last.lines?.length, "Voss says something when the gate is opened");
  for (const level of [2, 4, 9]) assert.equal(npcBusiness(done("q_bell", "q_cookie", "q_gate"), "voss", level, ctx([], { level }))?.quest.id, "q_bram");
  assert.equal(nextWork(done("q_bell", "q_cookie", "q_gate"), ctx(["cookie", "gate"]), (npc) => (npc === "voss" ? "kingdom" : "over"))?.quest.id, "q_bram");
});

test("taking or refusing Bram's road never closes the Castellan's oath or the main road", () => {
  assert.equal(npcBusiness(at(0), "voss", 4, ctx([], { level: 4 }))?.quest.id, "q_oath");
  assert.equal(road.main, false);
  assert.ok(roadDone(done(...QUESTS.filter((q) => q.main).map((q) => q.id))));
});

test("the hands lock in order, and each lock moves the journal one step", () => {
  const order = ["cookie", ...OATH_HANDS.map((h) => h.flag), OATH_OAK.flag];
  for (let i = 1; i < order.length; i++) assert.equal(WORLD_FLAGS.find((r) => r.flag === order[i])?.needsFlag, order[i - 1], order[i]);
  assert.deepEqual(road.steps.map((s) => s.flag ?? s.npc), [...order.slice(1), "bram", "voss"]);
  OATH_HANDS.forEach((h, i) => {
    assert.deepEqual(readyToStep(at(i), ctx(["cookie", ...order.slice(1, i + 1)])), [], `${h.flag} is still to do`);
    assert.deepEqual(readyToStep(at(i), ctx(["cookie", ...order.slice(1, i + 2)])), ["q_bram"], `${h.flag} is done`);
    assert.notEqual(h.start, h.home, "it is found pointing wrong");
    assert.deepEqual([road.steps[i].x, road.steps[i].z], [h.x, h.z], "the marker stands on the hand");
  });
});

test("whoever already felled Bram, or joins a world where he fell, goes straight to Voss", () => {
  assert.ok(aheadDone(road, { s: 0, b: 0, done: false }, ctx(["cookie", "gate", "bram"])));
  assert.ok(!road.steps.some((s) => s.k === "boss"), "a boss step would ask a late joiner for a kill they can't make");
});

test("the hands point at what their signs name", () => {
  const [castle, pick, paw] = OATH_HANDS;
  const eighth = (h: { x: number; z: number }, to: { x: number; z: number }) => (Math.round(Math.atan2(to.x - h.x, to.z - h.z) / (Math.PI / 4)) + 8) % 8;
  assert.equal(castle.home, eighth(castle, CASTLE_DOOR));
  assert.equal(pick.home, eighth(pick, GATE));
  assert.equal(paw.home, 1);
});

test("nothing on Bram's road blocks a path or stands in his arena", () => {
  const paths = [PATH_MAIN, PATH_EAST, PATH_SHRINE];
  const arena = BOSSES.bram;
  for (const p of [...OATH_HANDS, OATH_STONE, ...GROVE_LAMPS]) {
    const near = Math.min(...paths.map((l) => distToPolyline(p.x, p.z, l)));
    assert.ok(near > 1.6 && near < 6, `${p.x},${p.z} is beside a path (${near.toFixed(1)} m)`);
  }
  for (const p of [...OATH_HANDS, OATH_BUCKLE, ...GROVE_LAMPS]) assert.ok(Math.hypot(p.x - arena.x, p.z - arena.z) > arena.r, `${p.x},${p.z} is outside the ring`);
});
