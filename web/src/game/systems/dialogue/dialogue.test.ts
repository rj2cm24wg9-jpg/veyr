import assert from "node:assert/strict";
import { test } from "node:test";
import { DIALOGUES } from "../../data/dialogues.ts";
import { ITEMS } from "../../data/items.ts";
import { readFileSync } from "node:fs";
import { choose, holds, lint, show, startOf, type DialogueCtx } from "./dialogue.ts";

const ctx = (o: Partial<DialogueCtx> & { mem?: Set<string>; k?: Record<string, number>; bag?: Record<string, number>; flags?: string[] } = {}): DialogueCtx => ({
  flag: (f) => !!o.flags?.includes(f),
  said: (m) => !!o.mem?.has(m),
  questDone: () => false,
  questActive: () => false,
  night: false,
  count: (i) => o.bag?.[i] ?? 0,
  kills: (k) => o.k?.[k] ?? 0,
  level: 1,
  ...o,
});

test("every graph is sound: links exist, a fallback start, an open reply, no repeatable gifts, nothing unreachable", () => {
  for (const g of Object.values(DIALOGUES)) assert.deepEqual(lint(g), [], g.npc);
});

test("every graph belongs to a real person, and every item it names exists", () => {
  // the NPC tables load three.js, so their ids are read from the source
  const src = ["../../play/npcs.ts", "../../world/zones/kingdom_npcs.ts"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  const ids = new Set([...src.matchAll(/\bid: "([a-z0-9_]+)", name:/g)].map((m) => m[1]));
  assert.ok(ids.size > 20);
  for (const [id, g] of Object.entries(DIALOGUES)) {
    assert.equal(g.npc, id);
    assert.ok(ids.has(id), id + " is an NPC");
    for (const n of Object.values(g.nodes)) for (const e of [n.effect, ...(n.choices ?? []).map((c) => c.effect)]) {
      for (const [item] of [...(e?.give ?? []), ...(e?.take ?? [])]) assert.ok(ITEMS[item], `${id}: ${item}`);
    }
  }
});

test("conditions: flags, memories, the hour, the bag, kills, all and any", () => {
  assert.equal(holds({ night: true }, ctx({ night: true })), true);
  assert.equal(holds({ night: true }, ctx({ night: false })), false);
  assert.equal(holds({ killed: [["warg", "gravewolf"], 2] }, ctx({ k: { warg: 1, gravewolf: 1 } })), true);
  assert.equal(holds({ killed: [["warg"], 2] }, ctx({ k: { warg: 1 } })), false);
  assert.equal(holds({ has: ["mat_bear_claw", 1] }, ctx({ bag: { mat_bear_claw: 1 } })), true);
  assert.equal(holds({ notSaid: "x" }, ctx({ mem: new Set(["x"]) })), false);
  assert.equal(holds({ any: [{ flag: "a" }, { flag: "b" }] }, ctx({ flags: ["b"] })), true);
  assert.equal(holds({ all: [{ flag: "a" }, { flag: "b" }] }, ctx({ flags: ["b"] })), false);
});

test("Sera's hunt: offered once, waits on the warg, pays once, then remembers", () => {
  const g = DIALOGUES.sera;
  const mem = new Set<string>();
  // a realm without night foes has no warg to hunt, so she does not ask
  assert.ok(!show(g, "night_ask", ctx({ mem, night: true }))!.choices.some((c) => /hunt the warg/.test(c.text)));
  let x = ctx({ mem, night: true, flags: ["night_foes"] });
  assert.equal(startOf(g, x), "night");
  const ask = show(g, "night_ask", x)!;
  const take = ask.choices.find((c) => /hunt the warg/.test(c.text))!;
  const r = choose(g, "night_ask", take.i, x)!;
  assert.equal(r.to, "warg_take");
  for (const m of show(g, "warg_take", x)!.effect!.remember!) mem.add(m);
  assert.equal(startOf(g, x), "warg_wait");
  // the offer is not made again
  assert.ok(!show(g, "night_ask", x)!.choices.some((c) => /hunt the warg/.test(c.text)));
  x = ctx({ mem, k: { warg: 1 } });
  assert.equal(startOf(g, x), "warg_done");
  const paid = show(g, "warg_done", x)!.effect!;
  assert.deepEqual(paid.give, [["coin_crown", 40], ["cons_nightwatch", 1]]);
  for (const m of paid.remember!) mem.add(m);
  assert.equal(startOf(g, x), "after");
});

test("people speak to what you have done: a trophy, a kill, a world flag", () => {
  assert.equal(startOf(DIALOGUES.mara, ctx({ bag: { mat_warg_fang: 1 } })), "trophy");
  assert.equal(startOf(DIALOGUES.mara, ctx({ k: { bat: 1 } })), "seen");
  assert.equal(startOf(DIALOGUES.mara, ctx()), "hello");
  assert.equal(startOf(DIALOGUES.ivo, ctx({ k: { wraith: 1 } })), "slain");
  assert.equal(startOf(DIALOGUES.ivo, ctx({ k: { skel_archer: 2 } })), "met");
  assert.equal(startOf(DIALOGUES.odo, ctx({ flags: ["finlay"] })), "after");
  assert.equal(startOf(DIALOGUES.bramble, ctx({ night: true })), "night");
});

test("ambient talk is picked from a list, so it varies", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) seen.add(show(DIALOGUES.odo, "rumour", ctx(), () => i / 5)!.lines.join());
  assert.equal(seen.size, 5);
});

test("a reply that is not open cannot be chosen", () => {
  const g = DIALOGUES.sera;
  const x = ctx({ mem: new Set(["sera_warg"]) });
  const i = g.nodes.night_ask.choices!.findIndex((c) => /hunt the warg/.test(c.text));
  assert.equal(choose(g, "night_ask", i, x), null);
});
