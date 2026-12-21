import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// TitleBackdrop.tsx is JSX, so node cannot import it; pin in source.
// resize() read surface.clientWidth/clientHeight twice each (ratio,
// then scaled size) — layout reads for one measurement.
test("title backdrop resize resolves client size once", () => {
  const src = readFileSync(new URL("./TitleBackdrop.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const clientWidth = surface.clientWidth;"), "clientWidth not resolved once");
  assert.ok(src.includes("const clientHeight = surface.clientHeight;"), "clientHeight not resolved once");
  assert.equal(src.split("surface.clientWidth").length - 1, 1, "clientWidth read more than once");
  assert.equal(src.split("surface.clientHeight").length - 1, 1, "clientHeight read more than once");
});

// The ember loop walked ember.phase/lifetime/x/size inline per
// frame; destructure the fields once per ember.
test("title backdrop ember loop resolves ember fields once", () => {
  const src = readFileSync(new URL("./TitleBackdrop.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("EMBERS.forEach(({ x: emberX, phase, lifetime, size: emberSize }, i) => {"), "ember fields not destructured once");
  for (const walk of ["ember.phase", "ember.lifetime", "ember.x", "ember.size"]) {
    assert.equal(src.split(walk).length - 1, 0, `${walk} still walked inline`);
  }
});
