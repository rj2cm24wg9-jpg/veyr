import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackerHeadTitle } from "./trackerHeadTitle.ts";

// The tracker head already said "<title>. Show/Hide the quest details"
// to assistive tech. A pointer hover had no tooltip, so it never said
// that a tap shows or hides the details.

test("the tracker head title names the quest and whether the details show or hide", () => {
  assert.equal(trackerHeadTitle("Speak with the Warden", true), "Speak with the Warden. Hide the quest details");
  assert.equal(trackerHeadTitle("Speak with the Warden", false), "Speak with the Warden. Show the quest details");
  assert.equal(trackerHeadTitle("Find the well", true), "Find the well. Hide the quest details");
  assert.equal(trackerHeadTitle("Find the well", false), "Find the well. Show the quest details");
  assert.equal(trackerHeadTitle("A: B", true), "A: B. Hide the quest details");
  assert.equal(trackerHeadTitle("", false), ". Show the quest details");
});

test("the quest tracker head shares one title for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { trackerHeadTitle } from "./trackerHeadTitle";'), "tracker head does not use the title helper");
  assert.ok(src.includes("const headTitle = trackerHeadTitle(title, open);"), "title is not computed once from the quest and the fold");
  assert.equal(src.split("trackerHeadTitle(").length - 1, 1, "tracker head title is computed more than once");
  assert.ok(
    src.includes('aria-expanded={open} aria-controls={open && sub ? "vm-tracker-details" : undefined} title={headTitle} aria-label={headTitle} onClick={toggle}'),
    "toggle wiring, tooltip or name changed",
  );
  assert.equal(src.includes('aria-label={`${title}. ${open ? "Hide" : "Show"} the quest details`}'), false, "name is still inlined and can drift from the tooltip");
  assert.ok(src.includes("<b>{title}</b>"), "visible quest title changed");
  assert.ok(src.includes('<span id="vm-tracker-details">{sub}</span>'), "detail line changed");
});
