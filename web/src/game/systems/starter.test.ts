import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTER_LEVEL_CAP, craftLines, craftNeeds, firstStep, starterBeat } from "./starter.ts";
import { EDGE_ITEMS, QUESTS } from "../data/quests.ts";
import type { QuestBook, QuestCtx } from "./quests.ts";

const done = { s: 0, b: 0, done: true }, live = (s = 0) => ({ s, b: 0, done: false });
function ctx(over: Partial<QuestCtx> & { items?: Record<string, number> } = {}): QuestCtx {
  const items = over.items ?? {};
  return {
    level: 1, content: 2, zone: "over", x: 0, z: 0, count: (id) => items[id] ?? 0, charFlag: () => true, worldFlag: () => false,
    kills: () => 0, boss: () => false, act1Missions: true, ...over,
  };
}
const afterBell: QuestBook = { q_bell: done, q_cookie: live() };

test("before the bell is done the starter flow speaks only for the knife Tanic asked for", () => {
  assert.equal(starterBeat({}, ctx()), null);
  assert.equal(starterBeat({ q_bell: live(0) }, ctx()), null, "Tanic has not asked yet");
  const knife = starterBeat({ q_bell: live(1) }, ctx());
  assert.deepEqual([knife?.id, knife?.kind === "craft" && knife.recipe], ["knife", "recipe_stone_knife"]);
  assert.equal(starterBeat({ q_bell: live(1) }, ctx({ zone: "castle" })), null, "no materials to point at elsewhere");
  for (const edge of EDGE_ITEMS) assert.equal(starterBeat({ q_bell: live(1) }, ctx({ items: { [edge]: 1 } })), null, `${edge} already meets the step`);
  assert.equal(starterBeat({ q_bell: live(2) }, ctx()), null, "Tanic waits to see it");
});

test("the first knife: both materials stay on the list, then it says how to make it", () => {
  const lines = (items: Record<string, number>) => {
    const b = starterBeat({ q_bell: live(1) }, ctx({ items }));
    assert.ok(b?.kind === "craft");
    return craftLines(b, "the bench");
  };
  assert.deepEqual(lines({}), { text: "Gather for a Stone Knife", sub: "Flint 0/2 · Wood 0/1" });
  assert.deepEqual(lines({ mat_flint: 5 }), { text: "Gather for a Stone Knife", sub: "Flint 2/2 · Wood 0/1" });
  assert.deepEqual(lines({ mat_flint: 2, mat_wood: 1 }), { text: "Make a Stone Knife", sub: "Open your bag and choose Craft. No bench needed." });
});

test("the tracker reads counted materials, and leaves other lines as words", () => {
  assert.deepEqual(craftNeeds("Flint 2/2 · Wood 0/1"), [{ name: "Flint", have: 2, n: 2 }, { name: "Wood", have: 0, n: 1 }]);
  for (const s of ["", "Workshop lane", "Workbench · you have everything", "Kneel by the carcass. The kill counts once it is dressed · 1/5"]) assert.equal(craftNeeds(s), null, s);
  for (const q of QUESTS) for (const s of q.steps) assert.equal(craftNeeds(`${s.sub} · 1/4`), null, `${q.id}: ${s.sub}`);
});

test("the first steps run one to four and nothing later counts as one", () => {
  const [meet, , show] = QUESTS.find((q) => q.id === "q_bell")!.steps;
  assert.deepEqual([firstStep(meet.text, meet.sub), firstStep("Gather for a Stone Knife", ""), firstStep("Make a Stone Knife", ""), firstStep(show.text, show.sub)], [1, 2, 3, 4]);
  assert.equal(firstStep("Speak to Tanic", "Hearthfen · they have work for you"), null, "later work of his");
  for (const q of QUESTS) if (q.id !== "q_bell") for (const s of q.steps) assert.equal(firstStep(s.text, s.sub), null, q.id);
});

test("starter flow walks Sera, the wolves, a pick, Mara, the copper, then the sword, in that order", () => {
  const seen: string[] = [];
  const step = (book: QuestBook, c: QuestCtx) => { const b = starterBeat(book, c); seen.push(b?.id ?? "castle"); return b; };
  const sera = step(afterBell, ctx());
  assert.deepEqual([sera?.kind, sera?.kind === "talk" && sera.npc], ["talk", "sera"]);
  const wolves = step({ ...afterBell, q_wolves: live() }, ctx());
  assert.equal(wolves?.kind === "quest" && wolves.quest.id, "q_wolves");
  const book2 = { ...afterBell, q_wolves: done };
  const pick = step(book2, ctx({ level: 2 }));
  assert.equal(pick?.kind === "craft" && pick.recipe, "recipe_stone_pick");
  step(book2, ctx({ level: 2, items: { wpn_stone_pick: 1 } }));
  const copper = step({ ...book2, q_mara: live() }, ctx({ level: 2, items: { wpn_stone_pick: 1 } }));
  assert.equal(copper?.kind === "quest" && copper.quest.id, "q_mara");
  const book3 = { ...book2, q_mara: done };
  const sword = step(book3, ctx({ level: 3, items: { wpn_stone_pick: 1 } }));
  assert.equal(sword?.kind === "craft" && sword.recipe, "recipe_copper_sword");
  step(book3, ctx({ level: 3, items: { wpn_stone_pick: 1, wpn_copper_sword: 1 } }));
  assert.deepEqual(seen, ["sera", "wolves", "pick", "mara", "copper", "sword", "castle"]);
});

test("starter flow does not point at the forge before the recipe's level, and asks for a pick only when copper is short", () => {
  const book = { ...afterBell, q_wolves: done, q_mara: done };
  assert.equal(starterBeat(book, ctx({ level: 2 })), null, "level 2: the Copper Sword needs 3");
  assert.equal(starterBeat(book, ctx({ level: 3 }))?.id, "pick", "no pick and no copper");
  assert.equal(starterBeat(book, ctx({ level: 3, items: { mat_copper: 5 } }))?.id, "sword", "copper in hand: no pick needed");
  // Mara's errand with the copper already carried needs no pick either
  assert.equal(starterBeat({ ...afterBell, q_wolves: done }, ctx({ level: 2, items: { mat_copper: 4 } }))?.id, "mara");
});

test("starter flow steps aside: castle found, away from Hearthfen, past the level cap, already armed, quests not on offer", () => {
  assert.equal(starterBeat({ q_bell: done, q_cookie: live(1) }, ctx()), null);
  assert.equal(starterBeat({ q_bell: done, q_cookie: done }, ctx()), null);
  assert.equal(starterBeat(afterBell, ctx({ zone: "castle" })), null);
  assert.equal(starterBeat(afterBell, ctx({ level: STARTER_LEVEL_CAP })), null);
  assert.equal(starterBeat(afterBell, ctx({ items: { wpn_iron_sword: 1 } })), null);
  assert.equal(starterBeat(afterBell, ctx({ items: { wpn_copper_pick: 1 } }))?.id, "sera", "a pick is not an edge");
  // Mara's work asks for level 2: at level 1 with the wolves done there is nothing to show yet
  assert.equal(starterBeat({ ...afterBell, q_wolves: done }, ctx({ level: 1 })), null);
});

test("craft lines name what is missing, then where to make it", () => {
  const book = { ...afterBell, q_wolves: done };
  const short = starterBeat(book, ctx({ level: 2, items: { mat_flint: 3, mat_wood: 1 } }));
  assert.ok(short?.kind === "craft");
  assert.deepEqual(craftLines(short, "Workbench"), { text: "Gather for a Stone Pick", sub: "Wood 1/2 · Fibre 0/1" });
  const ready = starterBeat(book, ctx({ level: 2, items: { mat_flint: 9, mat_wood: 2, mat_fibre: 1 } }));
  assert.ok(ready?.kind === "craft");
  assert.deepEqual(craftLines(ready, "Workbench"), { text: "Make a Stone Pick", sub: "Workbench · you have everything" });
});
