import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPASS_NEAR_M, compassNear } from "./compassNear.ts";

// The objective diamond looked the same at 200 m and at 5 m.
test("the objective is near only at 10 m and closer, with a bearing", () => {
  assert.equal(COMPASS_NEAR_M, 10);
  assert.equal(compassNear(0, 5), true);
  assert.equal(compassNear(0.4, 5), true);
  assert.equal(compassNear(-0.4, 5), true);
  assert.equal(compassNear(Math.PI, 5), true);
  assert.equal(compassNear(0, 0), true);
  assert.equal(compassNear(0, 10), true);
  assert.equal(compassNear(0, 9.999), true);
  assert.equal(compassNear(0, 10.001), false);
  assert.equal(compassNear(0, 11), false);
  assert.equal(compassNear(0, 200), false);
  assert.equal(compassNear(1.2, 200), false);
});

test("no bearing is not near, even inside 10 m", () => {
  assert.equal(compassNear(null, 0), false);
  assert.equal(compassNear(null, 5), false);
  assert.equal(compassNear(null, 10), false);
  assert.equal(compassNear(null, 200), false);
});

test("a bearing with a nonsense distance is not near", () => {
  assert.equal(compassNear(0, -0.01), false);
  assert.equal(compassNear(0, -10), false);
  assert.equal(compassNear(0, Number.NaN), false);
  assert.equal(compassNear(0, Number.POSITIVE_INFINITY), false);
  assert.equal(compassNear(0, Number.NEGATIVE_INFINITY), false);
});

test("the compass marker uses the near helper for its class", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { compassNear } from "./ui/compassNear";'), "compass does not use the near helper");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("function Minimap"));
  assert.ok(compass.includes("const { bearing, camYaw, dist } = hud;"), "compass fields not resolved once");
  assert.ok(compass.includes("const near = compassNear(bearing, dist);"), "near state is not the helper");
  assert.equal(compass.split("compassNear(").length - 1, 1, "near check is not a single call");
  assert.ok(compass.includes("bearing !== null &&"), "marker is no longer gated on a bearing");
  assert.ok(
    compass.includes('className={`vm-cobj ${Math.abs(bearing) > span / 2 ? "edge" : ""}${near ? " is-near" : ""}`}'),
    "marker does not take is-near from the helper, or the edge class was dropped",
  );
  assert.ok(compass.includes("aria-label={compassLabel(bearing, dist)}"), "compass label was dropped");
  for (const field of ["hud.bearing", "hud.camYaw", "hud.dist"]) {
    assert.equal(compass.split(field).length - 1, 0, `${field} still walked in Compass`);
  }
});

test("a near objective marker is an antique-gold pulse that reduced motion holds still", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const start = css.indexOf(".vm-cobj.is-near {");
  assert.ok(start >= 0, "near compass marker rule missing");
  const end = css.indexOf(".vm-cobj.is-near { animation: none;", start);
  assert.ok(end > start, "reduced motion does not stop the near compass pulse");
  const block = css.slice(start, css.indexOf("}", end) + 1);
  assert.ok(block.includes("color: var(--gold);"), "near marker is not antique gold");
  assert.ok(block.includes("rgba(var(--gold-rgb)"), "near glow is not the gold channel token");
  assert.ok(block.includes("@keyframes vm-compass-near"), "near marker does not pulse");
  assert.ok(block.includes("animation: vm-compass-near"), "near marker does not run the pulse");
  const reducedAt = block.indexOf("@media (prefers-reduced-motion: reduce)");
  assert.ok(reducedAt > 0, "reduced motion rule missing");
  const reduced = block.slice(reducedAt);
  assert.ok(reduced.includes("animation: none"), "reduced motion still animates");
  assert.ok(reduced.includes("color: var(--gold)"), "reduced motion drops the antique gold");
  assert.equal(/animation:\s*vm-compass-near/.test(reduced), false, "reduced motion still runs the pulse");
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(block), false, "near compass rule uses a raw hex");
  assert.equal(/\brgba?\(\s*\d/.test(block), false, "near compass rule uses a raw rgb");
  assert.equal(/\bhsla?\(/.test(block), false, "near compass rule uses a raw hsl");
});
