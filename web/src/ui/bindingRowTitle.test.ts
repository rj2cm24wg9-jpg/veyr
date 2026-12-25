import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindingCancelTitle, bindingResetTitle } from "./bindingRowTitle.ts";

// The per-row Reset and Cancel buttons named the action for a screen
// reader and said nothing on hover. The tooltip is that same name.

const CANCEL_WORDS = "`Cancel changing ${name}`";
const RESET_WORDS = "`Reset ${name} to ${defaults.join(\" or \")}`";

test("reset title names the action and the defaults it restores", () => {
  assert.equal(bindingResetTitle("Attack", ["J"]), "Reset Attack to J");
  assert.equal(bindingResetTitle("Block", ["F"]), "Reset Block to F");
  assert.equal(bindingResetTitle("Move forward", ["W", "Arrow Up"]), "Reset Move forward to W or Arrow Up");
  assert.equal(bindingResetTitle("Use / Eat", ["E", "F", "G"]), "Reset Use / Eat to E or F or G");
  assert.equal(bindingResetTitle("Attack", []), "Reset Attack to ");
  assert.equal(bindingResetTitle("", ["J"]), "Reset  to J");
});

test("cancel title names the action being changed", () => {
  assert.equal(bindingCancelTitle("Attack"), "Cancel changing Attack");
  assert.equal(bindingCancelTitle("Move forward"), "Cancel changing Move forward");
  assert.equal(bindingCancelTitle("Use / Eat"), "Cancel changing Use / Eat");
  assert.equal(bindingCancelTitle(""), "Cancel changing ");
});

test("the helper is the same words as each button's accessible name", () => {
  const name = "Dodge";
  const defaults = ["V", "Shift"];
  assert.equal(bindingResetTitle(name, defaults), `Reset ${name} to ${defaults.join(" or ")}`);
  assert.equal(bindingCancelTitle(name), `Cancel changing ${name}`);
});

test("row reset and cancel share the helper for the tooltip and the name", () => {
  const ui = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  const helper = readFileSync(new URL("./bindingRowTitle.ts", import.meta.url), "utf8");
  assert.ok(ui.includes('import { bindingCancelTitle, bindingResetTitle } from "./bindingRowTitle";'), "row buttons do not use the title helper");
  assert.ok(ui.includes("const resetLabel = bindingResetTitle(name, defaults);"), "reset tooltip is not the helper");
  assert.ok(ui.includes("const cancelLabel = bindingCancelTitle(name);"), "cancel tooltip is not the helper");
  assert.ok(helper.includes(`return ${RESET_WORDS};`), "reset helper drifted from the reset name");
  assert.ok(helper.includes(`return ${CANCEL_WORDS};`), "cancel helper drifted from the cancel name");
  assert.equal(ui.split(RESET_WORDS).length - 1, 0, "reset name is copied in the button instead of shared");
  assert.equal(ui.split(CANCEL_WORDS).length - 1, 1, "cancel name is not the one aria-label");
  assert.equal(helper.split(RESET_WORDS).length - 1, 1, "reset name is defined more than once");
  assert.equal(helper.split(CANCEL_WORDS).length - 1, 1, "cancel name is defined more than once");

  const reset = ui.slice(ui.indexOf("vm-binding-reset"), ui.indexOf("vm-binding-cancel"));
  assert.ok(reset.includes("title={resetLabel} aria-label={resetLabel}"), "reset tooltip and name can drift");
  assert.ok(reset.includes(">Reset</button>"), "reset visible word changed");
  assert.ok(reset.includes("restoreIssue(action, custom)"), "reset no longer checks the conflict");
  assert.ok(ui.includes("custom[action] && !isEditing"), "reset still shows on a row that is not being changed");

  const cancel = ui.slice(ui.indexOf("vm-binding-cancel"));
  assert.ok(cancel.includes(`title={cancelLabel} aria-label={${CANCEL_WORDS}}`), "cancel tooltip is not its name");
  assert.ok(cancel.includes("onPointerDown={event => event.preventDefault()}"), "cancel no longer keeps the key from landing");
  assert.ok(cancel.includes('onClick={() => { setEditing(null); setMessage(""); }}>Cancel</button>'), "cancel no longer stops the edit");

  const resetAll = ui.slice(ui.lastIndexOf("<button"), ui.indexOf(">Reset to defaults</button>"));
  assert.equal(resetAll.includes("title="), false, "reset-all was given a tooltip on this branch");
  assert.ok(resetAll.includes('aria-label={noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults"}'), "reset-all name changed");
});
