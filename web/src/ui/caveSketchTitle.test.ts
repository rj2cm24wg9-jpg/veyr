import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { caveSketchTitle } from "./caveSketchTitle.ts";

// The cave drawing named itself for a screen reader and showed nothing
// on hover. The title is that same alt text. A blank alt is not a tooltip.

const ALTS = [
  "A sketch of tall glowing caps round a pool, and stone dripping into it",
  "A sketch of a curtain of icicles across a cave, long at the sides, with a small figure and a lamp beneath it",
  "A sketch of an open chest in a small round cave, ringed by tall leaning mushrooms, with little ones leading out along a low passage",
  "A sketch of a great frozen waterfall broken off above a dark pool, with small frost blooms leading up to it",
  "A sketch of a lift cage hanging on a cable over a fenced pit, with lanterns along the cable and a tally board in front",
  "A sketch of a small lamp burning low beside an open wage box, a lamp-helm propped against it, and daylight in the way out behind",
];

test("a cave sketch title is the alt text, unchanged", () => {
  for (const alt of ALTS) assert.equal(caveSketchTitle(alt), alt);
  assert.equal(caveSketchTitle("A sketch"), "A sketch");
  assert.equal(caveSketchTitle("  A sketch  "), "  A sketch  ");
  assert.equal(caveSketchTitle("A: B — C"), "A: B — C");
});

test("a blank alt is not a title", () => {
  assert.equal(caveSketchTitle(""), undefined);
  assert.equal(caveSketchTitle(" "), undefined);
  assert.equal(caveSketchTitle("   "), undefined);
  assert.equal(caveSketchTitle("\n"), undefined);
  assert.equal(caveSketchTitle("\t"), undefined);
  assert.equal(caveSketchTitle(" \n\t "), undefined);
});

test("the drawing titles itself from the helper and keeps its accessible name", () => {
  const src = readFileSync(new URL("./CaveSketch.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { caveSketchTitle } from "./caveSketchTitle";'), "sketch does not use the title helper");
  assert.ok(src.includes("const title = caveSketchTitle(drawing.alt);"), "title is not computed once from the alt");
  assert.equal(src.split("caveSketchTitle(").length - 1, 1, "cave sketch title is computed more than once");
  assert.ok(
    src.includes('role="img" aria-label={drawing.alt}>'),
    "drawing lost its accessible name",
  );
  assert.ok(src.includes("{title && <title>{title}</title>}"), "drawing has no hover title");
  assert.ok(src.includes("<figcaption><b>{sketch.title}</b><span>{sketch.note}</span></figcaption>"), "caption changed");
  const alts = [...src.matchAll(/alt: "([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(alts, ALTS);
  for (const alt of alts) assert.equal(caveSketchTitle(alt), alt);
});
