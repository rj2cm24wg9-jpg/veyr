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

// The bag stats line read "Crowns 1" — noun never agrees in number.
test("bag stats crowns line agrees in number", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /<span>Crowns \{hud\.crowns\}<\/span>/, "bag stats still read Crowns N");
  assert.match(src, /<span>\{countLabel\(hud\.crowns, "Crown"\)\}<\/span>/);
});
