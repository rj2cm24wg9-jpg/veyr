import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../data/bosses.ts";
import { QUEST_BY_ID, type QuestDef } from "../data/quests.ts";
import { DUN, PATH_SHRINE } from "../world/layout.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";
import { CHILDREN, GROVE_LANTERNS, OATH_QUEST, TRAIL_QUEST, TURNED_CHILD, carryFollow, trailView } from "./wardenTrail.ts";

// The chain as its own lane ships it (data/warden-chain.ts); the real one is used as soon as it is in this tree.
const base = { main: false, giver: "sera", offer: ["…"], thanks: [], rewards: { xp: 1, crowns: 1, items: [] } };
const talk = { k: "talk" as const, npc: "sera", text: "", sub: "" };
const stone = (x: number, z: number) => ({ k: "reach" as const, zone: "over" as const, x, z, r: 5, text: "", sub: "" });
const DEFS: Record<string, QuestDef> = {
  [TRAIL_QUEST]: QUEST_BY_ID[TRAIL_QUEST] ?? { ...base, id: TRAIL_QUEST, name: "The Chalk Hands", requires: ["q_cookie"], level: 2, steps: [stone(-6.4, 64), stone(8.6, 109.4), stone(27, 108.4), talk] },
  [OATH_QUEST]: QUEST_BY_ID[OATH_QUEST] ?? {
    ...base, id: OATH_QUEST, name: "The Warden's Oath", requires: [TRAIL_QUEST], level: 3,
    steps: [{ k: "flag", flag: "bram", zone: "over", x: BOSSES.bram.x, z: BOSSES.bram.z, text: "", sub: "" }, talk],
  },
};
const ctx = (flags: string[] = [], over: Partial<QuestCtx> = {}): QuestCtx => ({
  level: 5, content: 2, zone: "castle", x: 0, z: 0, count: () => 0, charFlag: () => false, worldFlag: (f) => flags.includes(f), kills: () => 0, boss: () => false, act1Missions: true, ...over,
});
const done = { s: 9, b: 0, done: true };
const at = (s: number) => ({ s, b: 0, done: false });
const cookieDone: QuestBook = { q_bell: done, q_cookie: done };
const view = (book: QuestBook, c: QuestCtx) => trailView(book, c, DEFS);

test("without the chain's quests the trail shows nothing at all", () => {
  assert.deepEqual(trailView(cookieDone, ctx(["cookie", "bram"]), {}), { here: false, child: null, marker: null, lit: false });
});

test("the turned child offers the trail only once Cookie is down and the realm would give the quest", () => {
  assert.equal(view({ q_bell: done, q_cookie: at(3) }, ctx()).child, null, "Cookie stands");
  assert.equal(view({ q_bell: done, q_cookie: at(3) }, ctx(["cookie"])).child, null, "her quest is not closed yet");
  assert.equal(view(cookieDone, ctx(["cookie"])).child, "offer");
  assert.equal(view(cookieDone, ctx(["cookie"], { level: 1 })).child, null, "below the level the realm asks");
  assert.equal(view({ ...cookieDone, [TRAIL_QUEST]: at(0) }, ctx(["cookie"])).child, "look", "taken once, not twice");
});

test("a shared realm that lacks the quests offers nothing and points nowhere", () => {
  const v = view(cookieDone, ctx(["cookie"], { hostedQuestIds: new Set() }));
  assert.equal(v.child, null);
  assert.equal(v.marker, null);
  assert.equal(view(cookieDone, ctx(["cookie"], { hostedQuestIds: new Set([TRAIL_QUEST, OATH_QUEST]) })).child, "offer");
});

test("the lit hand walks the whole loop: child, three stones, Sera, Bram, Sera, then goes out", () => {
  const c = ctx(["cookie"]);
  assert.deepEqual(view(cookieDone, c).marker, { zone: "castle", x: TURNED_CHILD.x, z: TURNED_CHILD.z, over: "child" });
  assert.deepEqual(view(cookieDone, ctx(["cookie"], { zone: "over" })).marker, { npc: "sera" }, "outside the castle, Sera has it too");
  const steps = DEFS[TRAIL_QUEST].steps;
  steps.slice(0, 3).forEach((s, i) => assert.deepEqual(view({ ...cookieDone, [TRAIL_QUEST]: at(i) }, c).marker, { zone: "over", x: s.x, z: s.z, over: "stone" }));
  assert.deepEqual(view({ ...cookieDone, [TRAIL_QUEST]: at(3) }, c).marker, { npc: "sera" });
  const walked = { ...cookieDone, [TRAIL_QUEST]: done };
  assert.deepEqual(view(walked, c).marker, { npc: "sera" }, "she has the oath to offer");
  assert.deepEqual(view({ ...walked, [OATH_QUEST]: at(0) }, c).marker, { zone: "over", x: BOSSES.bram.x, z: BOSSES.bram.z, over: "boss" });
  assert.deepEqual(view({ ...walked, [OATH_QUEST]: at(1) }, c).marker, { npc: "sera" });
  assert.equal(view({ ...walked, [OATH_QUEST]: done }, c).marker, null);
});

test("the grove path is lit by the world's own flag, so everybody in that world sees it", () => {
  assert.equal(view(cookieDone, ctx(["cookie"])).lit, false);
  assert.equal(view({}, ctx(["cookie", "bram"])).lit, true, "a late joiner too");
});

test("following the trail carries on into the oath, and nobody else's choice is touched", () => {
  const taken = { [TRAIL_QUEST]: done, [OATH_QUEST]: at(0) };
  assert.equal(carryFollow(taken, TRAIL_QUEST), true);
  assert.equal(carryFollow(taken, null), false);
  assert.equal(carryFollow(taken, "q_wolves"), false);
  assert.equal(carryFollow({ [TRAIL_QUEST]: at(3) }, TRAIL_QUEST), false);
  assert.equal(carryFollow({ [TRAIL_QUEST]: done, [OATH_QUEST]: done }, TRAIL_QUEST), false);
});

test("the children stand by the wall, off the way out; the lanterns line the fork outside Bram's ring", () => {
  for (const c of CHILDREN) {
    const r = Math.hypot(c.x - DUN.arena.x, c.z - DUN.arena.z);
    assert.ok(r > 12.5 && r < DUN.arena.r - 1, `child at ${r.toFixed(1)} m`);
    assert.ok(Math.abs(c.x - DUN.arena.x) > 3.4, "clear of the gate");
  }
  assert.ok(GROVE_LANTERNS.length >= 4 && GROVE_LANTERNS.length <= 7);
  const stones = DEFS[TRAIL_QUEST].steps.filter((s) => s.x !== undefined);
  for (const p of GROVE_LANTERNS) {
    assert.ok(Math.hypot(p.x - BOSSES.bram.x, p.z - BOSSES.bram.z) > BOSSES.bram.r + 0.5);
    const d = Math.min(...PATH_SHRINE.map(([x, z]) => Math.hypot(x - p.x, z - p.z)));
    assert.ok(d > 1.6 && d < 3, `${d.toFixed(1)} m off the path`);
    for (const s of stones) assert.ok(Math.hypot(s.x! - p.x, s.z! - p.z) > 1.3, "clear of the waystones");
  }
});
