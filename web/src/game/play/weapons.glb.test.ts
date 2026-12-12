import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { GLB_HELD } from "./weapons.ts";

// Artwork 18: the CC0 seax and steel buckler stand in for existing items as held visuals.
test("every GLB-backed held item is a real item and its file ships", () => {
  const ids = Object.keys(GLB_HELD);
  assert.ok(ids.length >= 2);
  for (const id of ids) {
    assert.ok((ITEMS as Record<string, unknown>)[id], `${id} is not an item`);
    assert.ok(existsSync(new URL(`../../../public${GLB_HELD[id].url}`, import.meta.url)), `${GLB_HELD[id].url} missing`);
  }
});
