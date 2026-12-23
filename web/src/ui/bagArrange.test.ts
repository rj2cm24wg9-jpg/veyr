import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { arrangeBag, BAG_SORTS, bagCountText, bagEmptyText, bagPrefsKey, decodeBagPrefs, NO_PREFS, togglePin } from "./bagArrange.ts";
import { BAG_CATS } from "./bagCategory.ts";

const it = (id: string, uid = id) => ({ uid, id, name: PLAY_ITEMS[id].name, kind: PLAY_ITEMS[id].kind });
const pack = ["mat_wood", "cons_bandage", "wpn_iron_pick", "mat_steel", "arm_gi_head", "wpn_copper_sword", "mat_flint"].map((id) => it(id));
const ids = (l: { id: string }[]) => l.map((i) => i.id);

test("found keeps the order the pack came in; name sorts by name", () => {
  assert.deepEqual(ids(arrangeBag(pack, NO_PREFS)), ids(pack));
  const names = arrangeBag(pack, { sort: "name", pins: [] }).map((i) => i.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en")));
});

test("type follows the category tabs, then name inside each", () => {
  assert.deepEqual(ids(arrangeBag(pack, { sort: "type", pins: [] })), ["wpn_copper_sword", "wpn_iron_pick", "arm_gi_head", "cons_bandage", "mat_steel", "mat_flint", "mat_wood"]);
});

test("pinned items lead in pin order under every sort", () => {
  for (const [sort] of BAG_SORTS) assert.deepEqual(ids(arrangeBag(pack, { sort, pins: ["mat_flint", "cons_bandage"] })).slice(0, 2), ["mat_flint", "cons_bandage"], sort);
});

test("arranging never adds, drops or changes an item, and leaves the pack itself alone", () => {
  const two = [...pack, it("mat_wood", "second")], before = JSON.stringify(two);
  for (const [sort] of BAG_SORTS) {
    const out = arrangeBag(two, { sort, pins: ["mat_wood", "not_carried"] });
    assert.deepEqual(new Set(out), new Set(two));
    assert.equal(out.length, two.length);
    assert.deepEqual(out.slice(0, 2).map((i) => i.uid), ["mat_wood", "second"], "both stacks of a pinned item lead, in found order");
  }
  assert.equal(JSON.stringify(two), before);
});

test("pin toggles, and survives a save and load even while the item is not carried", () => {
  const on = togglePin(togglePin(NO_PREFS, "cons_bandage"), "mat_wood");
  assert.deepEqual(decodeBagPrefs(JSON.stringify(on)), on);
  assert.deepEqual(togglePin(on, "cons_bandage").pins, ["mat_wood"]);
  assert.deepEqual(NO_PREFS.pins, [], "the default is never written to");
  assert.notEqual(bagPrefsKey("Ann"), bagPrefsKey("Bram"));
});

test("damaged preferences fall back instead of breaking the backpack", () => {
  for (const raw of [null, "", "{", "null", "7", "[]", '{"sort":"weight","pins":"mat_wood"}']) assert.deepEqual(decodeBagPrefs(raw), NO_PREFS, String(raw));
  assert.deepEqual(decodeBagPrefs('{"sort":"name","pins":["a",3,"","a",null,"b"]}'), { sort: "name", pins: ["a", "b"] });
});

test("counts and empty states are written out", () => {
  assert.equal(bagCountText(19, 19, 0), "19 items");
  assert.equal(bagCountText(1, 1, 1), "1 item · 1 pinned");
  assert.equal(bagCountText(6, 19, 2), "6 of 19 items · 2 pinned");
  for (const [cat] of BAG_CATS) assert.ok(bagEmptyText(cat, 5).length > 10, cat);
  assert.equal(bagEmptyText("weapons", 0), bagEmptyText("all", 0), "an empty backpack says so in every category");
});

test("the grid names its controls and only writes the layout, never the inventory", () => {
  const src = readFileSync(new URL("./BagGrid.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('role="group" aria-label="Sort backpack"'));
  assert.ok(src.includes('aria-label={selected ? `${isPinned ? "Unpin" : "Pin"} ${selected.name}` : "Pin, select an item first"}'));
  assert.ok(src.includes('className="vm-bagcount" role="status"'));
  assert.doesNotMatch(src, /\bapi\b/);
});
