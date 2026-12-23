import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOSSES } from "./bosses.ts";
import { RECIPES } from "./items.ts";
import { QUESTS } from "./quests.ts";
import { CHALK_STONES, WARDEN_CHAIN, WARDEN_CHAIN_IDS } from "./warden-chain.ts";
import { CLEARINGS, PATH_MAIN, PATH_SHRINE } from "../world/layout.ts";
import { aheadDone, canStart, hostedQuestCatalogue, nextWork, npcBusiness, readyToStep, type QuestBook, type QuestCtx } from "../systems/quests.ts";

const [hands, oath] = WARDEN_CHAIN;
const ctx = (over: Partial<QuestCtx> = {}): QuestCtx => ({
  level: 5, content: 2, zone: "over", x: 0, z: 0, count: () => 0, charFlag: () => false, worldFlag: () => false, kills: () => 0, boss: () => false, act1Missions: true, ...over,
});
const done = (...ids: string[]): QuestBook => Object.fromEntries(ids.map((id) => [id, { s: 9, b: 0, done: true }]));

test("Cookie opens the chalk hands, and the chalk hands open the Warden's oath", () => {
  const wolves = done("q_bell", "q_wolves");
  assert.equal(npcBusiness(wolves, "sera", 5, ctx()), null, "nothing before Cookie");
  const cookie = { ...wolves, ...done("q_cookie") };
  assert.equal(npcBusiness(cookie, "sera", 5, ctx())?.quest.id, hands.id);
  assert.equal(canStart(cookie, oath, 5), false);
  const followed = { ...cookie, ...done(hands.id) };
  assert.equal(npcBusiness(followed, "sera", 5, ctx())?.quest.id, oath.id);
  assert.equal(npcBusiness({ ...followed, ...done(oath.id) }, "sera", 5, ctx()), null, "and it ends");
});

test("each stone in turn moves the trail on, then Sera hears of it", () => {
  CHALK_STONES.forEach((s, i) => {
    const book = { [hands.id]: { s: i, b: 0, done: false } };
    assert.deepEqual(readyToStep(book, ctx({ x: s.x, z: s.z })), [hands.id]);
    assert.deepEqual(readyToStep(book, ctx({ x: s.x + 6, z: s.z })), []);
  });
  const biz = npcBusiness({ [hands.id]: { s: CHALK_STONES.length, b: 0, done: false } }, "sera", 5, ctx());
  assert.ok(biz?.kind === "step" && biz.ready);
});

test("the stones stand beside the paths, clear of the walker and of Bram's arena", () => {
  const near = (path: readonly (readonly number[])[], s: { x: number; z: number }) => Math.min(...path.map(([x, z]) => Math.hypot(x - s.x, z - s.z)));
  const grove = CLEARINGS.find((c) => c.name === "shrine")!;
  CHALK_STONES.forEach((s, i) => {
    const d = near(i ? PATH_SHRINE : PATH_MAIN, s);
    assert.ok(d > 2 && d < 5, `stone ${i} is ${d.toFixed(1)} m from its path`);
    assert.ok(Math.hypot(s.x - grove.x, s.z - grove.z) > BOSSES.bram.r + 2, `stone ${i} is outside the arena`);
  });
});

test("Bram falling finishes the oath's work, for the party and for a veteran", () => {
  const book = { [oath.id]: { s: 0, b: 0, done: false } };
  const { zone, x, z } = oath.steps[0];
  assert.deepEqual({ zone, x, z }, { zone: BOSSES.bram.zone, x: BOSSES.bram.x, z: BOSSES.bram.z }, "the marker stands on his grove");
  assert.deepEqual(readyToStep(book, ctx()), []);
  assert.deepEqual(readyToStep(book, ctx({ worldFlag: (f) => f === BOSSES.bram.flag })), [oath.id]);
  assert.equal(aheadDone(hands, { s: 0, b: 0, done: false }, ctx({ worldFlag: () => true })), false, "his death does not walk the trail for you");
});

test("the chain gates nothing, and its reward finishes the hatchet Bram's heartwood starts", () => {
  for (const q of WARDEN_CHAIN) {
    assert.equal(q.main, false);
    assert.equal(q.shared, true);
    assert.ok(!q.steps.some((s) => s.k === "give" || s.k === "have" || s.k === "cflag"), "a party mission asks nothing personal");
  }
  for (const q of QUESTS) if (!WARDEN_CHAIN_IDS.includes(q.id)) assert.ok(!q.requires.some((r) => WARDEN_CHAIN_IDS.includes(r)), `${q.id} waits on the chain`);
  const hatchet = RECIPES.find((r) => r.id === "recipe_heartwood_axe")!;
  const have = new Map([...BOSSES.bram.rewards, ...oath.rewards.items] as [string, number][]);
  for (const i of hatchet.inputs) assert.ok((have.get(i.id) ?? 0) >= i.n, i.id);
});

test("a shared realm without the rows never offers the chain; one with them does", async () => {
  const book = done("q_cookie", "q_wolves");
  const without = await hostedQuestCatalogue("supabase", async () => { throw Error("Unknown quest"); });
  assert.equal(npcBusiness(book, "sera", 5, ctx({ hostedQuestIds: without })), null);
  const onlyChainLeft = done(...QUESTS.filter((q) => !WARDEN_CHAIN_IDS.includes(q.id)).map((q) => q.id));
  assert.equal(nextWork(onlyChainLeft, ctx({ hostedQuestIds: without })), null);
  const hosted = await hostedQuestCatalogue("supabase", async (_fn, args) => { throw Error(WARDEN_CHAIN_IDS.includes(args.p_quest as string) ? "Unknown quest action" : "Unknown quest"); });
  assert.equal(npcBusiness(book, "sera", 5, ctx({ hostedQuestIds: hosted }))?.quest.id, hands.id);
});

test("the waystones join the overworld's batches and add no mesh of their own", () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  assert.doesNotMatch(read("../world/chalk-stones.ts"), /new THREE\.(Mesh|InstancedMesh|Points|Group)\(/);
  assert.match(read("../world/overworld.ts"), /chalkStones\(ctx\);/);
});
