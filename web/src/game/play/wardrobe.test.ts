import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../content.ts";
import type { ItemDef } from "../data/items.ts";
import { SUITS } from "../engine/people-cut.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { suitCode } from "./wardrobe.ts";

const SLOTS = ["head", "chest", "hands", "legs", "feet"], NONE = "-----";
// the wearer's own wool: the person's own clothes are what it looks like
const PLAIN = new Set(["arm_cloth"]);
const items = Object.values(ITEMS), old = (worn: ItemDef[]) => armourCode(armourLook(worn));
const armour = items.filter((d) => d.kind === "armour" && SLOTS.includes(d.slot)), drawn = armour.filter((d) => !PLAIN.has(d.id));
// worn, but no part of the body: shields hang on the arm and trinkets are not drawn
const beside = items.filter((d) => d.kind === "armour" && !SLOTS.includes(d.slot));

/**
 * The letter each set has in the code that clients from before the five people send and read, and the suit it is drawn as now.
 * The first letters are what those clients put on other players, so they must never change.
 */
const SETS = { arm_leather: "ll", arm_iron: "ii", arm_steel: "ss", arm_hound: "hh", arm_bk: "bb", arm_gi: "gg", arm_home_bronze: "iz", arm_home_silver: "sv", arm_home_gold: "so" };
const SINGLE = {
  arm_hunter_hands: "ll", arm_delver_head: "ll", arm_silk_hands: "ll", arm_emberwarden_chest: "bb", arm_rimeglass_chest: "sv",
  arm_home_hardened_vest: "ll", arm_home_rivet_legs: "ii", arm_home_hound_boots: "hh", arm_home_gold_circlet: "sc", arm_cloth: "--",
};
const LETTERS: Record<string, string> = { ...Object.fromEntries(Object.entries(SETS).flatMap(([set, l]) => SLOTS.map((s) => [`${set}_${s}`, l]))), ...SINGLE };
const alone = (slot: string, letter: string) => SLOTS.map((s) => (s === slot ? letter : "-")).join("");

test("every piece of armour in the game is drawn as a suit there is, in its own slot and no other", () => {
  assert.ok(drawn.length >= 54, "the item list was read");
  for (const it of drawn) {
    const code = suitCode([it]), letter = code[SLOTS.indexOf(it.slot)];
    assert.equal(code, alone(it.slot, letter), it.id);
    assert.ok(letter in SUITS || (letter === "c" && it.slot === "head"), `${it.id} is drawn as "${letter}", which is no suit`);
  }
});

test("each piece is the suit it always was, and tells older clients exactly what it always told them", () => {
  for (const [id, [before, now]] of Object.entries(LETTERS)) {
    const it = ITEMS[id];
    assert.ok(it, `${id} is still in the game: bags hold it`);
    assert.equal(old([it]), alone(it.slot, before), `${id}, older code`);
    assert.equal(suitCode([it]), alone(it.slot, now), id);
  }
});

test("older clients can draw every piece: their code never carries a letter they do not know", () => {
  for (const it of items) {
    const code = old([it]);
    assert.match(code, /^[-lishbg]{5}$/, it.id);
    assert.equal(armourCode(armourFromCode(code)), code, it.id);
  }
});

test("an empty slot is a dash", () => {
  assert.equal(suitCode([]), NONE);
  assert.equal(old([]), NONE);
  for (const it of armour) for (const code of [suitCode([it]), old([it])]) for (const [i, s] of SLOTS.entries()) if (s !== it.slot) assert.equal(code[i], "-", `${it.id}, ${s}`);
  for (const id of PLAIN) assert.equal(suitCode([ITEMS[id]]), NONE, "the wool everyone starts in shows the clothes they chose");
});

test("a mixed set is its pieces side by side, whatever they were put on over", () => {
  const over = (a: string, b: string) => [...a].map((l, i) => (l === "-" ? b[i] : l)).join("");
  for (const a of armour) for (const b of armour) {
    if (a.slot === b.slot) continue;
    assert.equal(suitCode([a, b]), over(suitCode([a]), suitCode([b])), `${a.id} and ${b.id}`);
    assert.equal(old([a, b]), over(old([a]), old([b])), `${a.id} and ${b.id}, older code`);
  }
  // whole outfits: every third piece of each slot, so that sets meet each other in every slot
  const by = SLOTS.map((s) => armour.filter((d) => d.slot === s));
  for (let n = 0; n < 200; n++) {
    const outfit = by.map((list, i) => list[(n * (2 * i + 1) + i) % list.length]), code = outfit.map((it, i) => suitCode([it])[i]).join("");
    assert.equal(suitCode(outfit), code);
    assert.equal(suitCode([...outfit].reverse()), code, "in any order");
  }
});

test("shields, rings, weapons and everything else in the bag make no difference", () => {
  const rest = items.filter((d) => d.kind !== "armour"), set = ["arm_home_gold_circlet", "arm_rimeglass_chest", "arm_home_bronze_hands", "arm_gi_legs", "arm_home_hound_boots"].map((id) => ITEMS[id]);
  assert.ok(beside.length >= 12 && rest.length > 100);
  assert.equal(suitCode(set), "cvzgh");
  assert.equal(old(set), "ssigh");
  for (const it of [...beside, ...rest]) for (const worn of [[], set]) {
    assert.equal(suitCode([...worn, it]), suitCode(worn), it.id);
    assert.equal(suitCode([it, ...worn]), suitCode(worn), it.id);
    assert.equal(old([it, ...worn]), old(worn), it.id);
  }
});
