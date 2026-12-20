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
    src.includes('aria-label={compassLabel(hud.bearing, hud.dist)}'),
    "compass strip has no accessible label",
  );
});
