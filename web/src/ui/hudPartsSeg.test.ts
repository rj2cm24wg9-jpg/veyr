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

// Play already derived hasParty for the boss/top layout classes but
// re-derived the same online-solo check for the Party readout, and
// walked hud.home?.building three times (hotbar gate, top class,
// toast class).
test("play reuses hasParty and resolves building once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("{hasParty && <Party hud={hud} />}"), "party readout re-derives hasParty");
  assert.ok(src.includes("const building = !!hud.home?.building;"), "building not resolved once");
  // Rotate hint (App shell) + station busy + the const; Play walks no more.
  assert.equal(src.split("hud.home?.building").length - 1, 2, "building still walked in Play");
});
