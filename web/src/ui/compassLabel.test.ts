import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compassLabel } from "./compassLabel.ts";

// The compass strip was purely visual: cardinal letters and an
// objective diamond with a distance, none of it announced. Positive
// bearing renders right of centre, so it reads as "to the right".
test("compass label says where the objective lies", () => {
  assert.equal(compassLabel(null, 0), "Compass");
  assert.equal(compassLabel(0, 42), "Compass. Objective 42m ahead");
  assert.equal(compassLabel(1.2, 42), "Compass. Objective 42m to the right");
  assert.equal(compassLabel(-1.2, 42), "Compass. Objective 42m to the left");
  assert.equal(compassLabel(Math.PI, 42), "Compass. Objective 42m behind you");
  assert.equal(compassLabel(-Math.PI + 0.1, 42), "Compass. Objective 42m behind you");
  // the strip hides the distance at 3m or closer; the label matches
  assert.equal(compassLabel(0, 2), "Compass. Objective ahead");
});

test("compass strip carries the label", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes("aria-label={compassLabel(bearing, dist)}"),
    "compass strip has no accessible label",
  );
});

// Compass walked hud.bearing four times per render (label, gate,
// edge check, clamp), hud.camYaw twice per mark and hud.dist three
// times; resolve each once.
test("compass resolves bearing, camYaw and dist once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes("const { bearing, camYaw, dist } = hud;"), "compass fields not resolved once");
  for (const field of ["hud.bearing", "hud.camYaw", "hud.dist"]) {
    assert.equal(compass.split(field).length - 1, 0, `${field} still walked in Compass`);
  }
});

// Compass recomputed span / 2 four times per render (mark gate,
// objective edge check, both clamp bounds).
test("compass resolves half-span once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes("const halfSpan = span / 2;"), "half-span not resolved once");
  assert.equal(compass.split("span / 2").length - 1, 1, "span / 2 still recomputed outside the const");
});

// Compass recomputed the strip position 50 + (v / span) * 100 for
// every cardinal mark and again for the objective diamond.
test("compass resolves strip position once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes("const left = (v: number) => `${50 + (v / span) * 100}%`;"), "strip position not resolved once");
  assert.equal(compass.split("/ span) * 100").length - 1, 1, "strip position still recomputed outside the helper");
});

// Compass re-derived each cardinal's minor/north class from its label
// on every render; the memoised marks carry their class once.
test("compass marks resolve their class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes('l.length > 1 ? "minor" : l === "N" ? "north" : ""'), "mark class not resolved in the memo");
  assert.ok(compass.includes("marks.map(([l, a, cls])"), "mark class not destructured per row");
  assert.ok(compass.includes("className={markClass}"), "mark class not read from the row");
  assert.equal(compass.split("l.length").length - 1, 1, "label length still walked outside the memo");
});

// Compass mark rows built their vm-cmark class inline in JSX with a
// leading-space suffix in the memo; resolve the mark class once per
// row via filter/join.
test("compass marks resolve mark class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes('const markClass = ["vm-cmark", cls].filter(Boolean).join(" ");'), "mark class not resolved once");
  assert.ok(compass.includes("className={markClass}"), "mark row does not read markClass");
  assert.equal(compass.split("vm-cmark${").length - 1, 0, "mark class still built inline");
});
