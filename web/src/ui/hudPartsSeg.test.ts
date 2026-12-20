import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The quest tracker toggle announced expanded/collapsed but pointed
// at nothing: the detail line it folds had no id, so a screen
// reader could not jump from the toggle to the details.
// HudParts.tsx is JSX, so pin the wiring in source.
test("quest tracker toggle controls the detail line it folds", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('aria-controls={open && sub ? "vm-tracker-details" : undefined}'), "toggle does not name what it controls, or names it while the detail line is not rendered");
  assert.ok(src.includes('<span id="vm-tracker-details">{sub}</span>'), "detail line has no id to control");
});
