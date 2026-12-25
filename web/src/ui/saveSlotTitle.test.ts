import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { saveSlotTitle } from "./saveSlotTitle.ts";

// Character cards on the select screen are the save slots. They showed the
// name and level as text and had no tooltip, so a hover did not name the
// slot or say occupied or empty. The spoken card stays its own text.

test("an occupied slot names the slot, the character and the level", () => {
  assert.equal(saveSlotTitle(1, { name: "Bram", level: 4 }), "Slot 1 — occupied, Bram, level 4");
  assert.equal(saveSlotTitle(2, { name: "Mara", level: 1 }), "Slot 2 — occupied, Mara, level 1");
  assert.equal(saveSlotTitle(6, { name: "Wren", level: 12 }), "Slot 6 — occupied, Wren, level 12");
  assert.equal(saveSlotTitle(1, { name: "Empty", level: 2 }), "Slot 1 — occupied, Empty, level 2");
  assert.equal(saveSlotTitle(3, { name: "  Bram  ", level: 4 }), "Slot 3 — occupied, Bram, level 4");
});

test("name or level is left off when that data is absent, and the slot stays occupied", () => {
  assert.equal(saveSlotTitle(1, { name: "Bram" }), "Slot 1 — occupied, Bram");
  assert.equal(saveSlotTitle(2, { name: "Bram", level: null }), "Slot 2 — occupied, Bram");
  assert.equal(saveSlotTitle(4, { level: 0 }), "Slot 4 — occupied, level 0");
  assert.equal(saveSlotTitle(5, { name: "", level: 7 }), "Slot 5 — occupied, level 7");
  assert.equal(saveSlotTitle(1, { name: "   ", level: 3 }), "Slot 1 — occupied, level 3");
  assert.equal(saveSlotTitle(1, { name: "Bram", level: -1 }), "Slot 1 — occupied, Bram");
  assert.equal(saveSlotTitle(1, { name: "Bram", level: Number.NaN }), "Slot 1 — occupied, Bram");
  assert.equal(saveSlotTitle(1, { name: "Bram", level: Number.POSITIVE_INFINITY }), "Slot 1 — occupied, Bram");
});

test("a slot with no character data says it is empty", () => {
  assert.equal(saveSlotTitle(1, null), "Slot 1 — empty");
  assert.equal(saveSlotTitle(2, undefined), "Slot 2 — empty");
  assert.equal(saveSlotTitle(3, {}), "Slot 3 — empty");
  assert.equal(saveSlotTitle(4, { name: "", level: null }), "Slot 4 — empty");
  assert.equal(saveSlotTitle(5, { name: "   ", level: -1 }), "Slot 5 — empty");
  assert.equal(saveSlotTitle(6, { name: "   ", level: Number.NaN }), "Slot 6 — empty");
  assert.notEqual(saveSlotTitle(1, null), saveSlotTitle(1, { name: "Bram", level: 1 }));
});

test("the slot number is the whole index, and a bad index is slot 0", () => {
  assert.equal(saveSlotTitle(1.9, { name: "Bram", level: 4.8 }), "Slot 1 — occupied, Bram, level 4");
  assert.equal(saveSlotTitle(0, { name: "Bram", level: 1 }), "Slot 0 — occupied, Bram, level 1");
  assert.equal(saveSlotTitle(-2, null), "Slot -2 — empty");
  assert.equal(saveSlotTitle(Number.NaN, null), "Slot 0 — empty");
  assert.equal(saveSlotTitle(Number.POSITIVE_INFINITY, { level: 2 }), "Slot 0 — occupied, level 2");
});

test("character cards take the hover title from the helper once, and the visible lines stay", () => {
  const src = readFileSync(new URL("./Online.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { saveSlotTitle } from "./saveSlotTitle";'), "character cards do not use the title helper");
  const cards = src.slice(src.indexOf("phase === \"chars\""), src.indexOf("return (\n    <div className=\"vm-panel-screen\">"));
  assert.ok(cards.includes("const slotTitle = saveSlotTitle(i + 1, c);"), "slot title is not computed once from the character");
  assert.equal(cards.split("saveSlotTitle(").length - 1, 1, "slot title is computed more than once");
  assert.ok(
    cards.includes("tabIndex={0}\n                  title={slotTitle}\n                  onClick={() => select(c)}"),
    "character card has no hover title, or select moved",
  );
  assert.equal(cards.includes("aria-label={slotTitle}"), false, "the card's spoken name was replaced by the tooltip");
  assert.ok(cards.includes("<b>{c.name}</b>"), "visible character name changed");
  assert.ok(cards.includes("Level {c.level} · {c.weapon} · {c.place ?? \"Hearthfen\"}"), "visible level line changed");
  assert.ok(cards.includes(">\n                      Play\n"), "Play visible text changed");
  assert.ok(cards.includes("Really delete"), "confirm visible text changed");
  assert.ok(cards.includes(">\n                        Delete\n"), "Delete visible text changed");
  assert.ok(cards.includes('aria-label={"Delete " + c.name}'), "character delete name changed");
  assert.equal(cards.split("onClick={() => select(c)}").length - 1, 1, "a card no longer selects that character");
  assert.equal(cards.split("select(c);").length - 1, 1, "keyboard select changed");
  assert.equal(cards.split("pick(c)").length - 1, 1, "Play no longer picks that character");
  assert.equal(cards.split("del(c.id)").length - 1, 1, "confirm no longer deletes that character");
});
