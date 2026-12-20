import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Crown balances showed as a coin icon plus a bare number in the HUD,
// bag and shop, so they announced as just the number. App.tsx is JSX,
// so pin the labels in source.
test("crown balances announce as crowns, not a bare number", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const labelled = src.split("aria-label={countLabel(hud.crowns, \"crown\")}").length - 1;
  assert.equal(labelled, 3, "HUD, bag and shop crown readouts must all be labelled");
});
