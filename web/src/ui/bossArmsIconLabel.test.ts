import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { bossArmsIconLabel } from "./bossArmsIconLabel.ts";

// The drawings are <g> groups, not svg roots. ItemIcon already hides that
// svg, so aria-hidden and focusable are not this file's gap. Neither group
// named the weapon it is. The title element is the hover name. The paths
// stay untitled parts of the drawing, and neither group grows an aria-label.

test("boss arm hover names are the weapons the drawings are", () => {
  assert.equal(bossArmsIconLabel("flipper"), "Stevie's Flipper");
  assert.equal(bossArmsIconLabel("longsword"), "Finlay's Longsword");
  assert.equal(bossArmsIconLabel("flipper"), PLAY_ITEMS.wpn_stevie_flipper.name);
  assert.equal(bossArmsIconLabel("longsword"), PLAY_ITEMS.wpn_finlay_longsword.name);
});

test("the drawings title the weapon and keep the picture unnamed for assistive tech", () => {
  const src = readFileSync(new URL("./BossArmsIcons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { bossArmsIconLabel } from "./bossArmsIconLabel";'), "drawings do not use the label helper");
  assert.equal(src.split("bossArmsIconLabel(").length - 1, 2, "a drawing names itself more than once");
  assert.ok(src.includes("<title>{bossArmsIconLabel(\"flipper\")}</title>"), "flipper has no hover name");
  assert.ok(src.includes("<title>{bossArmsIconLabel(\"longsword\")}</title>"), "longsword has no hover name");
  assert.equal(src.split("<title").length - 1, 2, "a path or a third drawing gained a title");
  assert.equal(src.includes("aria-label"), false, "a drawing gained an accessible name");
  assert.equal(src.includes("role="), false, "a drawing gained a role");
  assert.ok(src.includes('d="M22 18.6 L29.4 26 L37.6 24.4 L45 17 L31 3 L23.6 10.4 Z"'), "flipper plate changed");
  assert.ok(src.includes('d="M13.6 31 L38 6.6 L45 3 L41.4 10 L17 34.4 Z"'), "longsword blade changed");
});
