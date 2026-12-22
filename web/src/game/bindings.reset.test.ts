import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BINDINGS, actions, bindingIssue, restoreIssue, type Overrides } from "./bindings.ts";

test("with no overrides every action can go back to its defaults", () => {
  for (const action of actions) assert.equal(restoreIssue(action, {}), "", action);
});

test("an action whose default key was taken by another override cannot be reset until that one moves", () => {
  // Attack moved off J, then Block moved onto J: Attack's default is no longer free
  const custom: Overrides = { attack: "KeyU", block: "KeyJ" };
  assert.equal(bindingIssue("block", "KeyJ", { attack: "KeyU" }), "", "the setup itself is a legal pair of overrides");
  assert.match(restoreIssue("attack", custom), /Already used by Block/);
  // the other way round is fine: Block's default F is still free
  assert.equal(restoreIssue("block", custom), "");
  // once Block is back on F, Attack can return to J
  assert.equal(restoreIssue("attack", { attack: "KeyU" }), "");
});

test("resetting does not read the action's own override as a conflict, and keeps the build/play sharing", () => {
  assert.equal(restoreIssue("dodge", { dodge: "KeyV" }), "");
  // Place (build only) and Interact (play only) both default to E and may share it
  assert.equal(restoreIssue("place", { place: "KeyP" }), "");
  assert.deepEqual([...BINDINGS.place[2]], [...BINDINGS.interact[2]]);
});

test("the editor offers Reset only on a changed row and checks the conflict before saving", () => {
  const ui = readFileSync(new URL("../ui/Bindings.tsx", import.meta.url), "utf8");
  const reset = ui.slice(ui.indexOf("vm-binding-reset"), ui.indexOf("vm-binding-cancel"));
  assert.ok(ui.includes("const isEditing = editing === action;"), "row capture state is not resolved once");
  assert.ok(ui.includes("custom[action] && !isEditing"), "Reset shows only for an overridden row that is not being captured");
  assert.ok(reset.indexOf("restoreIssue(action, custom)") !== -1 && reset.indexOf("restoreIssue(action, custom)") < reset.indexOf("update(next)"), "the conflict is checked before the save");
});

test("the title menu returns focus to the button of the screen just left, and Settings focuses its Back button", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('autoFocus={focus === "settings"}'));
  assert.ok(app.includes('autoFocus={focus === "solo"}'));
  assert.ok(app.includes('autoFocus={focus === "main" || focus === "online"}'));
  assert.ok(app.includes("const backRef = usePanelFocus<HTMLButtonElement>();"), "Settings does not focus via usePanelFocus");
  assert.match(app, /<button ref=\{backRef\}[^>]*aria-label="Back">/);
});
