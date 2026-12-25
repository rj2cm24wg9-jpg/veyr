import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { earthworksCellTitle } from "./earthworksCellTitle.ts";

// Surface is depth 0. One layer is half a metre. West and south sit
// on the negative axes, so the tooltip has to keep the sign.
test("cell title names coordinates and depth in metres", () => {
  assert.equal(earthworksCellTitle({ x: 0, z: 0, depth: 0 }), "Cell 0, 0, depth 0 m");
  assert.equal(earthworksCellTitle({ x: 4, z: 2, depth: 1 }), "Cell 4, 2, depth 0.5 m");
  assert.equal(earthworksCellTitle({ x: -3, z: -1, depth: 2 }), "Cell -3, -1, depth 1 m");
});

test("every earth-grid cell uses the same title for the tooltip and the spoken name", () => {
  const src = readFileSync(new URL("./Earthworks.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { earthworksCellTitle } from "./earthworksCellTitle"'), "cell title helper is not used");
  assert.ok(src.includes("aria-label={earthworksCellTitle(c)}"), "cell button does not speak the helper");
  assert.ok(src.includes("title={earthworksCellTitle(c)}"), "cell button has no hover title");
});
