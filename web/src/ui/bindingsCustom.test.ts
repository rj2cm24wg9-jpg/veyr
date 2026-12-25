import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindingChangeLabel, bindingCustomMark, bindingIsCustom, bindingKeyTitle } from "./bindingsCustom.ts";

// A rebound key looked the same as a default key. Reset was the only clue,
// and it has no visible word for what changed.

test("only a stored override counts as a custom binding", () => {
  assert.equal(bindingIsCustom(undefined), false);
  assert.equal(bindingIsCustom(""), false);
  assert.equal(bindingIsCustom("KeyU"), true);
  assert.equal(bindingIsCustom("Space"), true);
});

test("the visible mark is the word custom, and a default has none", () => {
  assert.equal(bindingCustomMark(true), "custom");
  assert.equal(bindingCustomMark(false), "");
});

test("the change button says custom only when the binding was rebound", () => {
  assert.equal(bindingChangeLabel("Attack", ["J"], false), "Change Attack: J");
  assert.equal(bindingChangeLabel("Attack", ["U"], true), "Change Attack: U, custom");
  assert.equal(bindingChangeLabel("Move forward", ["W", "Arrow Up"], false), "Change Move forward: W or Arrow Up");
  assert.equal(bindingChangeLabel("Move forward", ["U"], true), "Change Move forward: U, custom");
  assert.equal(bindingChangeLabel("Attack", [], true), "Change Attack, custom");
  assert.equal(bindingChangeLabel("Attack", [], false), "Change Attack");
});

test("the tooltip names a custom binding and the default it replaced", () => {
  assert.equal(bindingKeyTitle(["J"], false), "Default binding.");
  assert.equal(bindingKeyTitle(["J"], true), "Custom binding. Default is J.");
  assert.equal(bindingKeyTitle(["W", "Arrow Up"], true), "Custom binding. Default is W / Arrow Up.");
  assert.equal(bindingKeyTitle([], true), "Custom binding.");
  assert.equal(bindingKeyTitle([], false), "Default binding.");
});

test("the bindings editor shows the custom mark and speaks it", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { bindingChangeLabel, bindingCustomMark, bindingIsCustom, bindingKeyTitle } from "./bindingsCustom";'), "editor does not use the custom-binding helper");
  assert.ok(src.includes("const rebound = bindingIsCustom(custom[action]);"), "a row does not ask the helper whether it is custom");
  assert.ok(src.includes("const mark = bindingCustomMark(rebound);"), "the visible word is not the helper's mark");
  assert.ok(src.includes("{!isEditing && mark ? <small>{mark}</small> : null}"), "a rebound key does not show the word custom");
  assert.ok(src.includes("title={bindingKeyTitle(defaults, rebound)}"), "the key has no custom-versus-default tooltip");
  assert.ok(src.includes(": bindingChangeLabel(name, keys, rebound)"), "the change button does not say when the binding is custom");
  assert.ok(src.includes("isEditing ? `Press a key for ${name}, or Escape to cancel`"), "editing label no longer announces press-a-key");
  assert.equal(src.includes("`Change ${name}: ${keys.join(\" or \")}`"), false, "change label still omits custom");
});
