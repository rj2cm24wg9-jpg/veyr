import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTER_LEVEL_CAP, craftLines, starterBeat } from "./starter.ts";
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

test("starter flow is silent until Tanic has seen the knife", () => {
  assert.equal(starterBeat({}, ctx()), null);
  assert.equal(starterBeat({ q_bell: live(1) }, ctx()), null);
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
  assert.equal(starterBeat({ q_bell: done, q_cookie: live(1) }, ctx({ entered: true })), null);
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

test("friends opening the castle do not end a newcomer's guidance; walking in does", () => {
  for (const s of [1, 2, 3]) assert.equal(starterBeat({ q_bell: done, q_cookie: live(s) }, ctx({ entered: false }))?.id, "sera", `carried to step ${s}`);
  assert.equal(starterBeat({ q_bell: done, q_cookie: done }, ctx({ entered: false })), null, "the quest itself is over");
});
