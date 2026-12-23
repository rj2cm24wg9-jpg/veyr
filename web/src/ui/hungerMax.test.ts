import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx hard-coded the hunger meter's 100 in four places (bar max,
// aria text, two "x/100" readouts) while systems/hunger.ts owns
// HUNGER_MAX — retuning the meter would leave the UI lying.
test("hunger readouts derive from HUNGER_MAX, not a literal 100", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("HUNGER_MAX"), "App.tsx does not use HUNGER_MAX");
  assert.ok(!/hunger[^}\n]*\/100/.test(src), "hunger readout still hard-codes /100");
  assert.ok(!src.includes("max={100} kind={`food"), "hunger bar still hard-codes max 100");
});
