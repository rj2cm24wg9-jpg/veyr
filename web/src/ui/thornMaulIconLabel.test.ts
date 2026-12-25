import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { thornMaulIconLabel } from "./thornMaulIconLabel.ts";

// The thorn-maul drawing was a bare group of paths. It stands for one
// item, so hover and assistive tech get that item's name.
test("the thorn maul icon is named for the item it draws", () => {
  assert.equal(PLAY_ITEMS["wpn_bram_maul"].name, "Bram's Thorn Maul");
  assert.equal(thornMaulIconLabel(), "Bram's Thorn Maul");
  assert.equal(thornMaulIconLabel(), PLAY_ITEMS["wpn_bram_maul"].name);
});

test("the drawing shares one name for the hover title and the accessible name", () => {
  const src = readFileSync(new URL("./ThornMaulIcon.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { thornMaulIconLabel } from "./thornMaulIconLabel";'), "drawing does not use the label helper");
  assert.equal(src.split("thornMaulIconLabel(").length - 1, 1, "thorn maul name is computed more than once");
  assert.ok(src.includes("const label = thornMaulIconLabel();"), "name is not computed once");
  assert.ok(
    src.includes('<g role="img" aria-label={label} focusable="false" fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">'),
    "drawing is not a named image, or the strokes changed",
  );
  assert.ok(src.includes("<title>{label}</title>"), "hover title does not use the shared name");
  assert.equal(src.includes("aria-hidden"), false, "the maul drawing is hidden from assistive tech");
  assert.ok(src.includes('d="M6 42 L20 28"'), "haft was dropped");
  assert.ok(src.includes('fill="#66752a"'), "moss was dropped");
  assert.ok(src.includes('stroke="#e0b04e"'), "gold collar was dropped");
});
