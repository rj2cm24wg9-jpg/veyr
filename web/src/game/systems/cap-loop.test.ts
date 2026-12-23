import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../data/items.ts";
import { QUESTS } from "../data/quests.ts";
import { capLoop, capTime, seraSays, sparePiece, wornPiece, type CapView } from "./cap-loop.ts";
import { firstTen } from "./first-ten.ts";

const FIND = "Find Cookie's Castle", bag = (b: Record<string, number> = {}) => (id: string) => b[id] ?? 0;
const at = (v: Partial<CapView> = {}, b: Record<string, number> = {}) => capLoop({ objective: FIND, solo: true, level: 3, count: bag(b), atBench: false, state: "read", ...v });
const piece = (id: string, equipped = false) => ({ uid: id, id, name: ITEMS[id].name, kind: ITEMS[id].kind, slot: ITEMS[id].slot, def: ITEMS[id].defence, equipped });

test("Sera, the fibre, the bench, and on it goes", () => {
  const line = [at({ state: "new" }), at({}, { mat_leather: 2 }), at({}, { mat_leather: 2, mat_fibre: 1 }), at({ atBench: true }, { mat_leather: 2, mat_fibre: 1 }), at({ spare: "Leather Cap" }), at({ state: "done", worn: { name: "Leather Cap", def: 2 } })].map((c) => c!);
  assert.deepEqual(line.map((c) => [c.title, c.step, c.mark, c.act ?? "", ...c.needs.map((n) => `${n.name} ${n.have}/${n.n}`)]), [
    ["Speak to Sera", 1, "sera", ""], ["Gather fibre", 2, "mat_fibre", "", "Leather 2/2", "Fibre 0/1"],
    ["Make a Leather Cap", 3, "bench", "", "Leather 2/2", "Fibre 1/1"], ["Make a Leather Cap", 3, null, "craft", "Leather 2/2", "Fibre 1/1"],
    ["Put on your armour", 3, null, "wear"], ["Dressed for the road", 3, "goal", ""],
  ]);
  assert.equal(line[5].pay, "Leather Cap: +2 defence");
  assert.match(line[5].where, /^Next: Find Cookie's Castle,/);
});
test("the hides Sera pays are the hides it takes; spent ones can be had from Corrin", () => {
  assert.deepEqual(QUESTS.find((q) => q.id === "q_wolves")!.rewards.items, [["mat_leather", 2]]);
  assert.deepEqual([at()!.title, at()!.mark], ["Gather leather", "corrin"]);
  assert.match(seraSays(bag({ mat_leather: 2 }))[1], /I paid you/);
  assert.match(seraSays(bag())[1], /Corrin sells/);
});
test("it gives way: to other work, to the player's own way up the road, and with experience", () => {
  assert.equal(at({ objective: "Speak to Old Penn" }), null);
  assert.equal(at({ objective: "Move the brass weight" }), null, "alone, they walked there themselves");
  assert.equal(at({ objective: "Defeat Cookie", solo: false, state: "new" })!.title, "Speak to Sera", "friends opened the castle");
  assert.equal(at({ level: 5 }), null);
  assert.equal(at({ state: "over" }), null);
  assert.equal(capTime(1, true, 0), false, "the bench will not take the order yet");
});
test("village wool and a shield are not armour on the body", () => {
  assert.equal(wornPiece([piece("arm_cloth", true), piece("arm_stump_shield", true)]), undefined);
  assert.equal(sparePiece([piece("arm_cloth"), piece("arm_leather_head"), piece("arm_leather_chest")])!.id, "arm_leather_chest");
  assert.equal(wornPiece([piece("arm_leather_head", true)])!.id, "arm_leather_head");
});
test("the castle's notice asks for the cap only once the sword is made, and only of a bare head", () => {
  const read = (b: Record<string, number>, bare: boolean) => firstTen({
    journal: [...["q_bell", "q_wolves", "q_mara"].map((id) => ({ id, done: true, tracked: false, stepN: 1, progress: "" })), { id: "q_cookie", done: false, tracked: true, stepN: 1, progress: "" }],
    level: 3, solo: true, bare, count: bag(b),
  }).find((n) => n.id === "q_cookie")!;
  assert.equal(read({ wpn_stone_pick: 1 }, true).arm, "sword");
  const n = read({ wpn_copper_sword: 1, mat_leather: 2 }, true);
  assert.deepEqual([n.arm, n.steps[0].text, n.steps[0].state, ...n.needs.map((i) => `${i.name} ${i.have}/${i.n}`)], ["cap", "Make a Leather Cap", "now", "Leather 2/2", "Fibre 0/1"]);
  assert.deepEqual([read({ wpn_copper_sword: 1 }, false).arm, read({ wpn_copper_sword: 1 }, false).steps[0].text], ["", FIND]);
});
