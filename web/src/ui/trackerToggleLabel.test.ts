import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackerToggleLabel } from "./trackerToggleLabel.ts";

// The tracker fold button named the quest for assistive tech and said
// whether it was expanded, but a pointer had no tooltip, and the toggle
// did not expose a pressed state. The journal Follow pin already does
// both of those and lives in App.tsx, so this covers the tracker toggle.

test("the tracker toggle names the quest and whether its details are open", () => {
  assert.deepEqual(trackerToggleLabel("The Bell", true), {
    title: "The Bell. Hide the quest details",
    pressed: true,
  });
  assert.deepEqual(trackerToggleLabel("Find the rib causeway", false), {
    title: "Find the rib causeway. Show the quest details",
    pressed: false,
  });
  assert.deepEqual(trackerToggleLabel("A: B", true), {
    title: "A: B. Hide the quest details",
    pressed: true,
  });
  assert.deepEqual(trackerToggleLabel("Show the quest details", false), {
    title: "Show the quest details. Show the quest details",
    pressed: false,
  });
  assert.equal(trackerToggleLabel("", false).pressed, false);
  assert.equal(trackerToggleLabel("", true).title, ". Hide the quest details");
});

test("pressed follows only whether the details are open", () => {
  for (const quest of ["The Bell", "", "Pin", "unpinned"]) {
    assert.equal(trackerToggleLabel(quest, true).pressed, true, quest);
    assert.equal(trackerToggleLabel(quest, false).pressed, false, quest);
    assert.match(trackerToggleLabel(quest, true).title, /Hide the quest details$/);
    assert.match(trackerToggleLabel(quest, false).title, /Show the quest details$/);
    assert.ok(trackerToggleLabel(quest, true).title.startsWith(quest), quest);
  }
});

test("the tracker head shares one helper for its hover title and pressed state", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { trackerToggleLabel } from "./trackerToggleLabel";'), "tracker does not use the label helper");
  assert.ok(src.includes("const toggleLabel = trackerToggleLabel(title, shown);"), "toggle label is not computed once");
  assert.equal(src.split("trackerToggleLabel(").length - 1, 1, "toggle label is computed more than once");
  assert.ok(src.includes("aria-pressed={toggleLabel.pressed}"), "pressed state is not the helper");
  assert.ok(src.includes("aria-label={toggleLabel.title}"), "accessible name is not the helper");
  assert.ok(src.includes("title={toggleLabel.title}"), "hover title is not the helper");
  assert.ok(src.includes("aria-expanded={shown}"), "expanded state changed");
  assert.ok(
    src.includes('aria-controls={open && sub ? "vm-tracker-details" : undefined}'),
    "toggle no longer names the detail line it folds",
  );
  assert.ok(src.includes('<span id="vm-tracker-details">{sub}</span>'), "detail line lost its id");
  assert.ok(src.includes("<b>{title}</b>"), "visible quest title changed");
});
