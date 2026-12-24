import test from "node:test";
import assert from "node:assert/strict";
import { BODY, SLOT_SECTIONS, SUITS, cutFor, type Cut } from "./people-cut.ts";

const B = BODY, LETTERS = Object.keys(SUITS), SLOTS = ["head", "chest", "hands", "legs", "feet"];
const HAIR_MESH = [B.hair, B.beard, B.brows, B.lashes] as number[], BODY_MESH = (Object.values(B) as number[]).filter((s) => !HAIR_MESH.includes(s));
/** Every outfit there can be: nine suits or nothing in each slot, and the circlet on the head. */
const EVERY: string[] = [];
for (const a of ["-", "c", ...LETTERS]) for (const b of ["-", ...LETTERS]) for (const c of ["-", ...LETTERS]) for (const d of ["-", ...LETTERS]) for (const e of ["-", ...LETTERS]) EVERY.push(a + b + c + d + e);
const each = (check: (cut: Cut, worn: (typeof SUITS)[string][], code: string) => boolean, says: string) => {
  const wrong = EVERY.filter((code) => !check(cutFor(code), [...code].map((l) => SUITS[l]), code));
  assert.deepEqual(wrong.slice(0, 5), [], `${says}: wrong for ${wrong.length} of ${EVERY.length} outfits`);
};
const same = (a: number[], b: number[]) => a.length === b.length && a.every((v) => b.includes(v));

test("every letter in every slot brings its own piece, whole, and no other", () => {
  for (const l of LETTERS) for (const [i, slot] of SLOTS.entries()) {
    const { suits } = cutFor("-".repeat(i) + l + "-".repeat(4 - i));
    assert.deepEqual(suits, [{ id: SUITS[l].id, sections: [...SLOT_SECTIONS[i]] }], `${l} on the ${slot}`);
  }
  assert.equal(new Set(LETTERS.map((l) => SUITS[l].id)).size, LETTERS.length, "no two letters are one suit");
});

test("nothing worn is ever left undrawn, whatever it is worn with", () => {
  each((cut, worn) => {
    const drawn = cut.suits.flatMap((s) => s.sections.map((n) => `${s.id}/${n}`)), want = worn.flatMap((s, i) => (s ? SLOT_SECTIONS[i].map((n) => `${s.id}/${n}`) : []));
    return drawn.length === want.length && want.every((w) => drawn.includes(w));
  }, "the pieces drawn are the pieces worn");
  each((cut) => new Set(cut.suits.map((s) => s.id)).size === cut.suits.length, "a suit worn in two slots is one draw");
});

test("no part of the body shows twice", () => {
  each((cut) => new Set(cut.body).size === cut.body.length && new Set(cut.hair).size === cut.hair.length, "a section is listed once");
  each((cut) => cut.body.every((s) => BODY_MESH.includes(s)) && cut.hair.every((s) => HAIR_MESH.includes(s)), "each section is asked of the mesh that has it");
  // what a piece takes the place of is gone with it, and only with it
  each((cut, [, chest]) => [B.tunic, B.sleeve, B.belt].every((s) => cut.body.includes(s) === !chest), "tunic or breastplate");
  each((cut, [, , hands]) => [B.hand, B.forearm].every((s) => cut.body.includes(s) === !hands), "hands or gloves");
  each((cut, [, , , legs]) => cut.body.includes(B.thigh) === !legs, "trousers or leg armour");
  each((cut, [, , , , feet]) => cut.body.includes(B.foot) === !feet, "shoes or boots");
});

test("a leg piece brings its own hose, and shafts, boots and greaves meet without a gap or a second layer", () => {
  each((cut) => cut.body.includes(B.cuffed), "the cuffs join sleeve and glove in every outfit");
  each((cut, [, , , legs]) => cut.body.includes(B.knee) === !legs, "own knees or the hose");
  each((cut, [, , , legs, feet]) => cut.body.includes(B.shin) === (!legs && !feet?.tall), "own shins unless the hose or a tall boot covers them");
  each((cut, [, , , legs, feet]) => cut.body.includes(B.shaft) === (!legs?.greaves && !feet?.tall), "own boot shafts unless greaves or a tall boot close over them");
});

test("the bare neck is left out only under a closed helm over a gorget", () => {
  each((cut, [head, chest]) => cut.body.includes(B.neck) === !(head?.closed && chest?.gorget), "the neck");
  const closed = LETTERS.filter((l) => SUITS[l].closed), gorget = LETTERS.filter((l) => SUITS[l].gorget);
  assert.deepEqual([closed.sort(), gorget.sort()], [["b", "g", "s"], ["b", "g", "s"]], "steel, grave and blackened close the face and the throat");
});

test("hair goes under any helm, a beard and a face only under a closed one", () => {
  each((cut, [head]) => cut.hair.includes(B.hair) === !head, "hair");
  each((cut, [head]) => [B.beard, B.brows, B.lashes].every((s) => cut.hair.includes(s) === !head?.closed), "beard, brows and lashes");
  each((cut, [head]) => [B.face, B.scalp, B.eyes].every((s) => cut.body.includes(s) === !head?.closed), "face, scalp and eyes");
});

test("the circlet sits on the hair of a bare head", () => {
  each((cut, _, code) => cut.circlet === (code[0] === "c"), "the circlet");
  const { circlet: on, ...with_ } = cutFor("cszgh"), { circlet: off, ...without } = cutFor("-szgh");
  assert.deepEqual([on, off], [true, false]);
  assert.deepEqual(with_, without);
});

test("an empty, short, long or senseless code is a person in their own clothes, never a hole", () => {
  const bare = cutFor("-----"), all = BODY_MESH;
  assert.ok(same(bare.body, all), "a person without armour is drawn whole");
  assert.ok(same(bare.hair, HAIR_MESH));
  assert.deepEqual([bare.suits, bare.circlet], [[], false]);
  for (const code of ["", "-", "?????", "SLIHB", "00000", "\u0000\u0000", "\u{1f600}\u{1f600}", "ccccc".replace("c", "-"), "     "]) assert.deepEqual(cutFor(code), bare, JSON.stringify(code));
  // what comes after a known part, and what is unknown beside it, makes no difference
  assert.deepEqual(cutFor("s"), cutFor("s----"));
  assert.deepEqual(cutFor("sssssiii"), cutFor("sssss"));
  assert.deepEqual(cutFor("?s#h!"), cutFor("-s-h-"));
});
