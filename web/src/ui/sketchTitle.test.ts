import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sketchTitle } from "./sketchTitle.ts";

// The cave-journal drawing is an svg with role="img" and an aria-label.
// Hover had no tooltip, because the svg had no title child.

const ALTS = [
  "A sketch of tall glowing caps round a pool, and stone dripping into it",
  "A sketch of a curtain of icicles across a cave, long at the sides, with a small figure and a lamp beneath it",
  "A sketch of an open chest in a small round cave, ringed by tall leaning mushrooms, with little ones leading out along a low passage",
  "A sketch of a great frozen waterfall broken off above a dark pool, with small frost blooms leading up to it",
  "A sketch of a lift cage hanging on a cable over a fenced pit, with lanterns along the cable and a tally board in front",
  "A sketch of a small lamp burning low beside an open wage box, a lamp-helm propped against it, and daylight in the way out behind",
];

test("a cave drawing's title is its alt, with nothing added or removed", () => {
  for (const alt of ALTS) assert.equal(sketchTitle({ alt }), alt, alt);
  assert.equal(sketchTitle({ alt: "" }), "");
  assert.equal(sketchTitle({ alt: "  A sketch  " }), "  A sketch  ");
  assert.equal(sketchTitle({ alt: "A sketch of a pool — and the drops" }), "A sketch of a pool — and the drops");
});

test("the cave sketch svg's first child is a title of that alt, and the aria-label stays the alt", () => {
  const src = readFileSync(new URL("./CaveSketch.tsx", import.meta.url), "utf8");
  const found = [...src.matchAll(/^\s*alt: "([^"]*)",?$/gm)].map((m) => m[1]);
  assert.deepEqual(found, ALTS, "a drawing's alt changed, or a drawing was added without a title");
  for (const alt of found) assert.equal(sketchTitle({ alt }), alt);

  assert.ok(src.includes('import { sketchTitle } from "./sketchTitle";'), "sketch does not use the title helper");
  assert.equal(src.split("sketchTitle(").length - 1, 1, "sketch title is computed more than once");

  const svgAt = src.indexOf("<svg ");
  const svgEnd = src.indexOf("</svg>", svgAt);
  assert.ok(svgAt >= 0 && svgEnd > svgAt, "svg missing");
  const svg = src.slice(svgAt, svgEnd);
  assert.ok(svg.includes('role="img" aria-label={drawing.alt}>'), "aria-label is no longer the drawing alt");
  assert.equal(svg.includes("aria-label={sketchTitle"), false, "aria-label now goes through the title helper");
  assert.equal(svg.includes("title="), false, "svg uses a title attribute instead of a title child");

  const afterOpen = svg.slice(svg.indexOf(">") + 1);
  assert.match(
    afterOpen,
    /^\s*<title>\{sketchTitle\(drawing\)\}<\/title>\s*\{drawing\.lines\}/,
    "title is not the first child, or it is not the drawing's alt",
  );
});
