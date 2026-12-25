import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { kingArmsIconLabel } from "./kingArmsIconLabel.ts";

// The drawing is a <g> group, not an svg root. ItemIcon already hides that
// svg, so aria-hidden and focusable are not this file's gap. The group did
// not name the weapon it is. The title element is the hover name. The paths
// stay untitled parts of the drawing, and the group grows no aria-label.

test("the king arm hover name is the weapon the drawing is", () => {
  assert.equal(kingArmsIconLabel("crownbreaker"), "Crownbreaker Axe");
  assert.equal(kingArmsIconLabel("crownbreaker"), PLAY_ITEMS.wpn_crownbreaker_axe.name);
});

test("the drawing titles the weapon and keeps the picture unnamed for assistive tech", () => {
  const src = readFileSync(new URL("./KingArmsIcons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { kingArmsIconLabel } from "./kingArmsIconLabel";'), "drawing does not use the label helper");
  assert.equal(src.split("kingArmsIconLabel(").length - 1, 1, "the drawing names itself more than once");
  assert.ok(src.includes("<title>{kingArmsIconLabel(\"crownbreaker\")}</title>"), "crownbreaker has no hover name");
  assert.equal(src.split("<title").length - 1, 1, "a path gained a title");
  assert.equal(src.includes("aria-label"), false, "the drawing gained an accessible name");
  assert.equal(src.includes("role="), false, "the drawing gained a role");
  assert.ok(src.includes('d="M32 16 L10 38"'), "crownbreaker haft changed");
  assert.ok(src.includes('d="M28 7.6 L31.6 8.6 L32.6 4 L35.6 7.4 L39.6 5.4 L39.4 9.6 L43 11.6 L38.6 13.4 L39.4 17 Z"'), "crownbreaker crown changed");
});
