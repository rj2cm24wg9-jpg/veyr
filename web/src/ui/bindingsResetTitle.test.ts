import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindingCancelTitle, bindingDefaultsTitle, bindingResetTitle } from "./bindingsResetTitle.ts";

// Row Reset, Cancel, and Reset to defaults already have aria-labels.
// Hover said nothing. The key button already has its own tooltip.

test("a row reset tooltip names the action and the default it restores", () => {
  assert.equal(bindingResetTitle("Attack", ["J"]), "Reset Attack to J");
  assert.equal(bindingResetTitle("Block", ["F"]), "Reset Block to F");
  assert.equal(bindingResetTitle("Move forward", ["W", "Arrow Up"]), "Reset Move forward to W or Arrow Up");
  assert.equal(bindingResetTitle("Dodge", ["Space", "K"]), "Reset Dodge to Space or K");
  assert.equal(bindingResetTitle("Attack", []), "Reset Attack to ");
});

test("cancel tooltip names the action whose key change it stops", () => {
  assert.equal(bindingCancelTitle("Attack"), "Cancel changing Attack");
  assert.equal(bindingCancelTitle("Move forward"), "Cancel changing Move forward");
  assert.equal(bindingCancelTitle(""), "Cancel changing ");
});

test("reset to defaults says why it is disabled when nothing is custom", () => {
  assert.equal(bindingDefaultsTitle(true), "Reset to defaults, no custom bindings");
  assert.equal(bindingDefaultsTitle(false), "Reset to defaults");
});

test("the bindings editor shows those tooltips and keeps the accessible names", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('import { bindingCancelTitle, bindingDefaultsTitle, bindingResetTitle } from "./bindingsResetTitle";'),
    "editor does not use the reset title helper",
  );
  assert.ok(src.includes("title={bindingResetTitle(name, defaults)}"), "row reset has no tooltip");
  assert.ok(src.includes("aria-label={`Reset ${name} to ${defaults.join(\" or \")}`}"), "row reset accessible name changed");
  assert.ok(src.includes("title={bindingCancelTitle(name)}"), "cancel has no tooltip");
  assert.ok(src.includes("aria-label={`Cancel changing ${name}`}"), "cancel accessible name changed");
  assert.ok(src.includes("title={bindingDefaultsTitle(noCustoms)}"), "reset-to-defaults has no tooltip");
  assert.ok(
    src.includes('aria-label={noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults"}'),
    "reset-to-defaults accessible name changed",
  );
  assert.equal(src.split("title={bindingKeyTitle(defaults, rebound)}").length - 1, 1, "the key tooltip was dropped or duplicated");
  assert.ok(src.includes(">Reset</button>"), "row reset visible text changed");
  assert.ok(src.includes(">Cancel</button>"), "cancel visible text changed");
  assert.ok(src.includes(">Reset to defaults</button>"), "defaults button visible text changed");
  assert.ok(src.includes("disabled={noCustoms}"), "reset-to-defaults no longer disables with no customs");
});
