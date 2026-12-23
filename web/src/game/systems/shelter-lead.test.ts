import { test } from "node:test";
import assert from "node:assert/strict";
import { CACHES } from "../data/world.ts";
import { shelterCard, shelterNext } from "./shelter-lead.ts";

const ready = { ember: true, level: 1, open: false };

test("the card comes once, for a new character with a closed chest, and ends when the chest is open", () => {
  assert.equal(shelterNext("", ready), "read");
  assert.equal(shelterNext("", { ...ready, ember: false }), "");
  assert.equal(shelterNext("", { ...ready, level: 9 }), "");
  assert.equal(shelterNext("", { ...ready, open: true }), "", "a chest opened before is left alone");
  assert.equal(shelterNext("read", ready), "read");
  assert.equal(shelterNext("read", { ...ready, open: true }), "done");
  for (const s of ["done", "over"] as const) assert.equal(shelterNext(s, ready), s);
  assert.equal(shelterCard("over"), null);
});

test("what the card promises is in the chest", () => {
  const ids = CACHES.chest.map(([id]) => id);
  assert.ok(ids.includes("mat_fibre") && ids.includes("mat_wood"));
});
