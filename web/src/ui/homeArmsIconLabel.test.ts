import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { homeArmsIconLabel } from "./homeArmsIconLabel.ts";

// The drawings are <g> groups, not svg roots. ItemIcon already hides that
// svg, so aria-hidden and focusable are not this file's gap. None of the
// groups named the weapon it is. The title element is the hover name. The
// paths stay untitled parts of the drawing, and no group grows an aria-label.

test("home arm hover names are the weapons the drawings are", () => {
  assert.equal(homeArmsIconLabel("hearthforged"), "Hearthforged Blade");
  assert.equal(homeArmsIconLabel("riveted"), "Riveted War Axe");
  assert.equal(homeArmsIconLabel("ember"), "Ember-Tip Spear");
  assert.equal(homeArmsIconLabel("hearthforged"), PLAY_ITEMS.wpn_home_forged_blade.name);
  assert.equal(homeArmsIconLabel("riveted"), PLAY_ITEMS.wpn_home_forged_axe.name);
  assert.equal(homeArmsIconLabel("ember"), PLAY_ITEMS.wpn_home_tongspear.name);
});

test("the drawings title the weapon and keep the picture unnamed for assistive tech", () => {
  const src = readFileSync(new URL("./HomeArmsIcons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { homeArmsIconLabel } from "./homeArmsIconLabel";'), "drawings do not use the label helper");
  assert.equal(src.split("homeArmsIconLabel(").length - 1, 3, "a drawing names itself more than once");
  assert.ok(src.includes("<title>{homeArmsIconLabel(\"hearthforged\")}</title>"), "hearthforged blade has no hover name");
  assert.ok(src.includes("<title>{homeArmsIconLabel(\"riveted\")}</title>"), "riveted axe has no hover name");
  assert.ok(src.includes("<title>{homeArmsIconLabel(\"ember\")}</title>"), "ember-tip spear has no hover name");
  assert.equal(src.split("<title").length - 1, 3, "a path or a fourth drawing gained a title");
  assert.equal(src.includes("aria-label"), false, "a drawing gained an accessible name");
  assert.equal(src.includes("role="), false, "a drawing gained a role");
  assert.ok(src.includes('d="M43 5 Q42 15 35 21 L19 35 L13 29 L27 13 Q33 6 43 5 Z"'), "hearthforged blade changed");
  assert.ok(src.includes('d="M17.6 9.6 L22.4 4.8 L28.4 10.8 L23.6 15.6 Z"'), "riveted axe changed");
  assert.ok(src.includes('d="M44 4 L38.6 17 Q34 22 26 22 Q26 14 31 9.4 Z"'), "ember-tip spear changed");
});
