import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { heartwoodHatchetIconLabel } from "./heartwoodHatchetIconLabel.ts";

// The drawing is a <g> group, not an svg root. ItemIcon already hides that
// svg, so aria-hidden and focusable are not this file's gap. The group did
// not name the weapon it is. The title element is the hover name. The paths
// stay untitled parts of the drawing, and the group grows no aria-label.

test("the hatchet hover name is the weapon the drawing is", () => {
  assert.equal(heartwoodHatchetIconLabel("hatchet"), "Heartwood Hatchet");
  assert.equal(heartwoodHatchetIconLabel("hatchet"), PLAY_ITEMS.wpn_heartwood_axe.name);
});

test("the drawing titles the weapon and keeps the picture unnamed for assistive tech", () => {
  const src = readFileSync(new URL("./HeartwoodHatchetIcon.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { heartwoodHatchetIconLabel } from "./heartwoodHatchetIconLabel";'), "drawing does not use the label helper");
  assert.equal(src.split("heartwoodHatchetIconLabel(").length - 1, 1, "the drawing names itself more than once");
  assert.ok(src.includes("<title>{heartwoodHatchetIconLabel(\"hatchet\")}</title>"), "hatchet has no hover name");
  assert.equal(src.split("<title").length - 1, 1, "a path gained a title");
  assert.equal(src.includes("aria-label"), false, "the drawing gained an accessible name");
  assert.equal(src.includes("role="), false, "the drawing gained a role");
  assert.equal(src.includes("aria-hidden"), false, "the drawing hides a name the title is there to give");
  assert.equal(src.includes("focusable"), false, "the group is not an svg root that can take focus");
  assert.ok(src.includes('d="M8 42 L30 15"'), "hatchet haft changed");
  assert.ok(src.includes('<circle cx={30.5} cy={14.5} r={2.7} fill="#ffa446" strokeWidth={1.3} />'), "hatchet coal changed");
});
