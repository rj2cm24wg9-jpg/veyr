import assert from "node:assert/strict";
import test from "node:test";
import { pieceKinds } from "../game/systems/homestead.ts";
import { BUILD_GLYPHS } from "./homesteadGlyphs.ts";

test("every buildable piece has its own picker glyph (no hammer fallback)", () => {
  const missing = pieceKinds().filter((kind) => !BUILD_GLYPHS[kind]);
  assert.deepEqual(missing, []);
});

test("station pieces do not all share one glyph", () => {
  const stations = ["base_forge", "base_anvil", "base_alchemy", "base_furnace", "base_sawmill", "base_jeweller", "base_rack"];
  const glyphs = new Set(stations.map((kind) => BUILD_GLYPHS[kind]));
  assert.equal(glyphs.size, stations.length);
});

test("no two buildable pieces share a picker glyph", () => {
  const kinds = pieceKinds();
  const glyphs = new Set(kinds.map((kind) => BUILD_GLYPHS[kind]));
  assert.equal(glyphs.size, kinds.length, "duplicate glyphs make pieces indistinguishable in the picker");
});
