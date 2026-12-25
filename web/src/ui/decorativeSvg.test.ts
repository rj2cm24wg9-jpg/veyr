import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DECORATIVE_SVG } from "./decorativeSvg.ts";

test("decorative svg props hide the graphic and keep it out of the tab order", () => {
  assert.deepEqual(DECORATIVE_SVG, { "aria-hidden": "true", focusable: "false" });
  assert.equal(Object.keys(DECORATIVE_SVG).length, 2, "decorative props must not add or replace an accessible name");
});

// icons.tsx is JSX, so node cannot import it. The only <svg> roots are
// IconDefs, ItemIcon and Glyph. Each is decorative: the filter svg is not
// content, and the item picture and control glyph sit beside a name the
// parent already exposes. Nested weapon art is a <g> inside ItemIcon.
// None of the three carries its own accessible name, and this must not add one.
test("item icons and glyphs use the decorative svg props and keep no name of their own", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { DECORATIVE_SVG } from "./decorativeSvg";'), "icons do not use the shared decorative props");
  assert.equal(src.split("<svg").length - 1, 3, "a new svg root was added without classifying it");
  assert.equal(src.split("{...DECORATIVE_SVG}").length - 1, 3, "a decorative svg does not use the shared props");
  assert.equal(src.split("aria-hidden").length - 1, 0, "an svg sets aria-hidden on its own instead of the shared props");
  assert.equal(src.split("focusable").length - 1, 0, "an svg sets focusable on its own instead of the shared props");
  assert.equal(src.split("aria-label").length - 1, 0, "an icon's accessible name was added or left on the svg");
  assert.equal(src.split("role=").length - 1, 0, "an icon role was added");
});
