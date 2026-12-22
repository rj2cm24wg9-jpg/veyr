import assert from "node:assert/strict";
import test from "node:test";
import { GRAVES, NAMEABLE, NAME_ALL, NAME_CROWNS, canName, graveLabel, laid, namesLeft } from "./naming.ts";
import { ITEMS } from "./items.ts";

// Integrity checks distinct from naming.test.ts (which covers Wasteland bounds,
// clearance from FINDS, NAMEABLE membership in UNDEAD_KINDS/BEASTS, and the
// basic graveLabel/laid/namesLeft flow): here the grave records' internal
// consistency, reward references, and save-list edge cases.

test("each grave record is internally consistent: id slug, kind, quoted epitaph naming the dead", () => {
  assert.ok(GRAVES.length > 0);
  for (const g of GRAVES) {
    assert.equal(g.kind, "grave", g.id);
    // Id is g_waste_<first name, lowercased> so save entries stay readable.
    const first = g.name.split(" ")[0].toLowerCase();
    assert.equal(g.id, `g_waste_${first}`, g.id);
    assert.match(g.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/, g.id);
    // The epitaph is a quoted inscription that actually names this grave's dead,
    // and the reaction line is present prose, not a copy of the epitaph.
    assert.ok(g.text.startsWith('"') && g.text.endsWith('"'), g.id);
    assert.ok(g.text.includes(g.name), g.id);
    assert.ok(g.said.trim().length > 0, g.id);
    assert.notEqual(g.said, g.text, g.id);
    assert.ok(Number.isFinite(g.x) && Number.isFinite(g.z), g.id);
  }
  // No two graves share an epitaph or a reaction line.
  assert.equal(new Set(GRAVES.map((g) => g.text)).size, GRAVES.length);
  assert.equal(new Set(GRAVES.map((g) => g.said)).size, GRAVES.length);
});

test("graves are spread apart from each other, not clustered on one spot", () => {
  for (let i = 0; i < GRAVES.length; i++)
    for (let j = i + 1; j < GRAVES.length; j++) {
      const a = GRAVES[i], b = GRAVES[j];
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 20, `${a.id} too close to ${b.id}`);
    }
});

test("naming rewards reference real items with positive whole quantities", () => {
  assert.ok(Number.isInteger(NAME_CROWNS) && NAME_CROWNS > 0);
  assert.ok(ITEMS["coin_crown"], "per-name crown reward item exists");
  assert.ok(NAME_ALL.length > 0);
  const seen = new Set<string>();
  for (const [id, n] of NAME_ALL) {
    assert.ok(ITEMS[id], `NAME_ALL item ${id} exists`);
    assert.ok(Number.isInteger(n) && n > 0, id);
    assert.ok(!seen.has(id), `duplicate NAME_ALL entry ${id}`);
    seen.add(id);
  }
  // The completion thanks is worth more crowns than a single name.
  const crowns = NAME_ALL.find(([id]) => id === "coin_crown");
  assert.ok(crowns && crowns[1] > NAME_CROWNS);
});

test("NAMEABLE has no duplicates and canName is exact, not fuzzy", () => {
  assert.equal(new Set(NAMEABLE).size, NAMEABLE.length);
  for (const k of NAMEABLE) assert.equal(canName(k), true, k);
  assert.equal(canName(""), false);
  assert.equal(canName("Skeleton"), false);
  assert.equal(canName(" skeleton"), false);
  assert.equal(canName("skeletons"), false);
  for (const g of GRAVES) assert.equal(canName(g.id), false, g.id);
});

test("laid/namesLeft tolerate stale, duplicate and unknown save entries", () => {
  const ids = GRAVES.map((g) => g.id);
  assert.equal(namesLeft([]), GRAVES.length);
  assert.equal(namesLeft(["g_waste_gone", "not_a_grave"]), GRAVES.length);
  assert.equal(namesLeft([ids[0], ids[0]]), GRAVES.length - 1);
  assert.equal(namesLeft([...ids, "g_waste_gone"]), 0);
  assert.equal(namesLeft(ids.slice(0, 2)), GRAVES.length - 2);
  assert.equal(laid([], ids[0]), false);
  assert.equal(laid([ids[1]], ids[0]), false);
  assert.equal(laid([ids[0]], ids[0]), true);
});

test("graveLabel wording is exact and only the carried/laid grave is silenced", () => {
  for (const g of GRAVES) {
    assert.equal(graveLabel(g, undefined, ""), `Take up the name: ${g.name}`);
    assert.equal(graveLabel(g, [], "some_other_id"), `Take up the name: ${g.name}`);
    // Another grave being laid does not silence this stone.
    const other = GRAVES.find((x) => x.id !== g.id)!;
    assert.equal(graveLabel(g, [other.id], ""), `Take up the name: ${g.name}`);
  }
});
