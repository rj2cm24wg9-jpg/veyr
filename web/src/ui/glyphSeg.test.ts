import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const icons = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
const sheet = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");

// The design sheet kept its own glyph list, which had already
// drifted: map and steed exist in Glyph but never showed on the
// sheet. One GLYPH_NAMES const in icons.tsx now owns the list,
// the GlyphName type derives from it, and the sheet reads it.
test("glyph names are owned once in icons and read by the sheet", () => {
  assert.ok(icons.includes("export const GLYPH_NAMES = ["), "GLYPH_NAMES const missing");
  assert.ok(icons.includes("export type GlyphName = (typeof GLYPH_NAMES)[number];"), "GlyphName must derive from GLYPH_NAMES");
  assert.ok(icons.includes("name: GlyphName"), "Glyph must take GlyphName");
  assert.ok(!sheet.includes("const GLYPHS"), "sheet must not keep its own glyph list");
  assert.ok(sheet.includes("GLYPH_NAMES.map"), "sheet must render GLYPH_NAMES");
});

// ItemIcon branched the rarity glow gate and built its fill inline
// in JSX beside resolved rar; resolve showGlow/glowFill once.
test("item icon resolves rarity glow once", () => {
  assert.ok(icons.includes('const showGlow = rar && rar !== "common";'), "showGlow const missing");
  assert.ok(icons.includes("const glowFill = `url(#vm-glow-${rar})`;"), "glowFill const missing");
  assert.ok(icons.includes("{showGlow && <circle"), "glow circle does not read showGlow");
  assert.ok(icons.includes("fill={glowFill}"), "glow circle does not read glowFill");
});
