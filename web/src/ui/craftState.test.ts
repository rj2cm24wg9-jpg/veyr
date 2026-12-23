import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { carriedCounts, carriedText, craftState } from "./craftState.ts";

const recipe = { ok: false, can: true, locked: false, inputs: [{ n: 2, have: 6 }, { n: 1, have: 4 }] };

test("a recipe the game says can be made is craftable now, with how many times", () => {
  assert.deepEqual(craftState({ ...recipe, ok: true }), { kind: "ready", text: "Craftable now ×3" });
  assert.equal(craftState({ ...recipe, ok: true, limit: 1 }).text, "Craftable now", "the healing limit caps it");
  assert.equal(craftState({ ...recipe, ok: true, limit: 2 }).text, "Craftable now ×2");
});

test("a recipe that cannot be made says which kind of thing is in the way", () => {
  const short = [{ n: 2, have: 1 }, { n: 1, have: 0 }, { n: 1, have: 1 }];
  assert.deepEqual(craftState({ ...recipe, inputs: short }), { kind: "missing", text: "Missing 2 materials" });
  assert.equal(craftState({ ...recipe, inputs: [{ n: 2, have: 1 }] }).text, "Missing 1 material");
  assert.deepEqual(craftState({ ...recipe, can: false }), { kind: "station", text: "Materials ready" });
  assert.equal(craftState({ ...recipe, can: false, inputs: short }).kind, "missing");
  assert.equal(craftState({ ...recipe, limit: 0 }).kind, "full");
  assert.equal(craftState({ ...recipe, can: false, locked: true, inputs: short }).kind, "locked");
});

test("only the game's own ok makes a recipe craftable", () => {
  for (const can of [true, false]) for (const locked of [true, false]) for (const limit of [undefined, 0, 3])
    assert.notEqual(craftState({ ...recipe, can, locked, limit }).kind, "ready");
});

test("carried counts add up stacks and keep equipped ones apart", () => {
  const of = carriedCounts([
    { id: "cons_bandage", count: 20, equipped: false }, { id: "cons_bandage", count: 3, equipped: false },
    { id: "wpn_iron_pick", count: 1, equipped: true }, { id: "wpn_copper_sword", count: 1, equipped: true }, { id: "wpn_copper_sword", count: 1, equipped: false },
  ]);
  assert.equal(carriedText(of("cons_bandage")), "Carrying 23");
  assert.equal(carriedText(of("wpn_iron_pick")), "Equipped");
  assert.equal(carriedText(of("wpn_copper_sword")), "Carrying 2, 1 equipped");
  assert.equal(carriedText(of("mat_wood")), "None carried");
});

test("the list keeps the recipe being made in place when its materials run out", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("canMake(r) || r.key === selKey"), "the craftable filter must not swap the recipe under the player's finger");
  assert.match(src, /const craft = async[^}]*?setSelKey\(id\);/s);
});
