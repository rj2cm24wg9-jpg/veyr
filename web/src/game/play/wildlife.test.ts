import assert from "node:assert/strict";
import test from "node:test";
import { companyTint, shadeTint, wildlifeVariant } from "./wildlife.ts";

test("wildlife variants are seeded: the same animal always looks the same", () => {
  assert.deepEqual(wildlifeVariant("wolf", 7), wildlifeVariant("wolf", 7));
  assert.deepEqual(wildlifeVariant("deer", 7), wildlifeVariant("deer", 7));
  assert.deepEqual(wildlifeVariant("horse", 7), wildlifeVariant("horse", 7));
});

test("wildlife variants differ between individuals", () => {
  const shades = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => wildlifeVariant("wolf", s).shade));
  assert.ok(shades.size > 1, "seeded coats should vary");
});

test("wildlife variants stay in their visual-only bounds", () => {
  for (const kind of ["wolf", "deer", "horse"] as const) {
    for (let s = 0; s < 50; s++) {
      const v = wildlifeVariant(kind, s);
      assert.ok(v.shade >= 0.85 && v.shade <= 1.15, `${kind}#${s} shade ${v.shade}`);
      assert.ok(v.size >= 0.92 && v.size <= 1.08, `${kind}#${s} size ${v.size}`);
    }
  }
  // deer antlers vary, other kinds never grow them
  const antlered = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((s) => wildlifeVariant("deer", s).antlers).length;
  assert.ok(antlered > 0 && antlered < 10, "some deer have antlers, some do not");
  assert.equal(wildlifeVariant("wolf", 3).antlers, false);
  assert.equal(wildlifeVariant("horse", 3).antlers, false);
});

test("non-wildlife kinds get the neutral variant", () => {
  assert.deepEqual(wildlifeVariant("goblin", 5), { shade: 1, size: 1, antlers: false });
  assert.deepEqual(wildlifeVariant("hound", 5), { shade: 1, size: 1, antlers: false });
});

test("shadeTint scales a coat without going black or blown out", () => {
  assert.equal(shadeTint(0x808080, 1), 0x808080);
  assert.equal(shadeTint(0xffffff, 0.85), 0xd9d9d9);
  assert.equal(shadeTint(0xffffff, 1.15), 0xffffff);
  assert.equal(shadeTint(0x000000, 1.15), 0x000000);
});

test("five of a kind are not cast in one mould: each foe's coat is its own, the same every time, and never far from the painted one", () => {
  const at = (hex: number, c: number) => (hex >> (16 - 8 * c)) & 0xff, looks = [0, 1, 2, 3, 4].map((id) => companyTint(0xffffff, id));
  assert.equal(new Set(looks).size, 5);
  assert.deepEqual([5, 6, 7, 8, 9].map((id) => companyTint(0xffffff, id)), looks);
  for (const look of looks) for (const c of [0, 1, 2]) assert.ok(at(look, c) >= 0.8 * 255, look.toString(16));
  assert.equal(companyTint(0x9cc4c0, 0), 0x9cc4c0);
  for (const c of [0, 1, 2]) assert.ok(at(companyTint(0x9cc4c0, 4), c) <= at(0x9cc4c0, c), "a kind's own tint stays under it");
});
