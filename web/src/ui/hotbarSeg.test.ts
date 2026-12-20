import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Selecting a hotbar slot by number key or wheel showed the item
// name in a label marked aria-hidden, so the change was never
// announced unless focus happened to be on the slot button.
// Hotbar.tsx is JSX, so pin the wiring in source.
test("hotbar selection label is a live region, not aria-hidden", () => {
  const src = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<div className="vm-hot-label" role="status"'), "selection label is not announced");
  assert.ok(!src.includes('className="vm-hot-label" aria-hidden'), "selection label is still aria-hidden");
});
