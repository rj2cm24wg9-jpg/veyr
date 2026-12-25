import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { titlePaintingLabel } from "./titlePaintingLabel.ts";

// The ember canvas is paint. The backdrop root is aria-hidden, so the
// canvas is not exposed, and this layer has no control. The painting
// was the other picture and had no title. Its hover name matches the
// tagline. Haze, scrim and embers stay unnamed.

test("title painting name matches the tagline and does not name the effects", () => {
  assert.equal(titlePaintingLabel(), "The Sealed Continent");
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('<div className="vm-tagline">The Sealed Continent</div>'), "tagline text changed");
});

test("the painting uses the helper and the ember canvas stays unnamed paint", () => {
  const src = readFileSync(new URL("./TitleBackdrop.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { titlePaintingLabel } from "./titlePaintingLabel";'), "painting does not use the label helper");
  assert.equal(src.split("titlePaintingLabel(").length - 1, 1, "painting label is computed more than once");
  assert.ok(src.includes('<div className="vm-title-backdrop" aria-hidden="true">'), "backdrop is no longer hidden from assistive tech");
  assert.ok(
    src.includes('<div ref={art} className="vm-title-painting" title={titlePaintingLabel()} />'),
    "painting lost its ref, class or hover name",
  );
  assert.ok(src.includes('<div ref={haze} className="vm-title-haze" />'), "haze layer changed");
  assert.ok(src.includes('<div className="vm-title-scrim" />'), "scrim layer changed");
  assert.ok(src.includes('<canvas ref={canvas} className="vm-title-embers" />'), "ember canvas changed");
  assert.equal(src.includes("aria-label"), false, "a decorative layer gained an accessible name");
  assert.equal(src.split("title=").length - 1, 1, "a second layer gained a title");
});
