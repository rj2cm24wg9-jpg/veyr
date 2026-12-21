import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Every binding row's Cancel button was bare "Cancel", so tabbing the
// list never said which action's rebind it cancels. Bindings.tsx is
// JSX, so pin the label in source.
test("binding cancel button names the action it cancels", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const cancelLabel = `Cancel changing ${name}`;"), "cancel label does not name the action");
  assert.ok(src.includes("aria-label={cancelLabel}"), "cancel button does not read cancelLabel");
});

// While editing, the button's visible text switches to "Press a key…" but
// its aria-label still promised "Change X: <key>", so a screen reader never
// heard that the next keypress rebinds (or that Escape cancels).
test("binding change button announces the press-a-key state while editing", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes("const changeLabel = isEditing ? `Press a key for ${name}, or Escape to cancel`"),
    "editing label does not announce press-a-key state",
  );
});

// "Reset to defaults" stayed enabled with no custom bindings, promising
// a reset that changes nothing.
test("reset to defaults disables when nothing is customised", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("disabled={noCustoms}"), "reset-to-defaults enabled with no customs");
});

// Disabled with no custom bindings, the button still promised
// "Reset to defaults" without saying why it cannot be used.
test("reset to defaults says why it is disabled", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const resetDefaultsLabel = noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults";') && src.includes("aria-label={resetDefaultsLabel}"),
    "disabled reset-to-defaults does not say why",
  );
});

// Each row recomputed its key labels for the change button's aria-label
// and again for its visible text, and the reset button counted the
// custom bindings twice (disabled + aria-label).
test("binding row labels and custom count are computed once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  for (const expr of [
    "codes(action, custom).map(keyLabel)",
    "defaultCodes.map(keyLabel)",
    "Object.keys(custom).length",
  ]) {
    assert.equal(src.split(expr).length - 1, 1, `${expr} computed more than once`);
  }
  assert.ok(src.includes("const keys = codes(action, custom).map(keyLabel);"), "row key labels not computed once");
  assert.ok(src.includes("const noCustoms = Object.keys(custom).length === 0;"), "custom count not computed once");
});

// Each row compared editing === action five times per render (label,
// keydown guard, visible text, reset gate, cancel gate).
test("binding row resolves its editing state once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.equal(src.split("editing === action").length - 1, 1, "editing state compared more than once");
  assert.ok(src.includes("const isEditing = editing === action;"), "row editing state not resolved once");
});

// Groups were derived once at module level, but every render still
// filtered the whole action list once per group, and each row walked
// BINDINGS[action] twice (name, defaults).
test("binding groups and row fields are resolved once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.equal(src.split("actions.filter").length - 1, 1, "actions filtered outside the one grouped build");
  assert.ok(src.includes("const grouped = groups.map"), "grouped actions not built once");
  assert.ok(!src.includes("BINDINGS[action][1]"), "row still walks BINDINGS[action] for its name");
  assert.ok(src.includes("const [, name, defaultCodes] = BINDINGS[action];"), "row fields not resolved once");
});

// The keydown handler walked event.code four times (Escape check,
// binding issue, save, message); it resolves once.
test("binding keydown resolves the pressed code once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.equal(src.split("event.code").length - 1, 1, "event.code walked more than once");
  assert.ok(src.includes("const code = event.code;"), "pressed code not resolved once");
});

// Binding row buttons built their accessible labels inline in JSX
// beside the resolved name/keys/defaults/editing state; resolve once.
test("binding row resolves change reset and cancel labels once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const changeLabel = isEditing ? `Press a key for ${name}, or Escape to cancel` : `Change ${name}: ${keys.join(\" or \")}`;"), "change label not resolved once");
  assert.ok(src.includes("aria-label={changeLabel}"), "change button does not read changeLabel");
  assert.ok(src.includes("const resetLabel = `Reset ${name} to ${defaults.join(\" or \")}`;"), "reset label not resolved once");
  assert.ok(src.includes("aria-label={resetLabel}"), "reset button does not read resetLabel");
  assert.ok(src.includes("const cancelLabel = `Cancel changing ${name}`;"), "cancel label not resolved once");
  assert.ok(src.includes("aria-label={cancelLabel}"), "cancel button does not read cancelLabel");
  assert.ok(!src.includes("aria-label={isEditing ?"), "change label still inline");
  assert.ok(!src.includes("aria-label={`Reset ${name}"), "reset label still inline");
  assert.ok(!src.includes("aria-label={`Cancel changing ${name}`}"), "cancel label still inline");
});

// Reset-to-defaults built its accessible label inline in JSX beside
// the resolved noCustoms gate; resolve once.
test("bindings resolves reset-to-defaults label once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const resetDefaultsLabel = noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults";'), "reset defaults label not resolved once");
  assert.ok(src.includes("aria-label={resetDefaultsLabel}"), "reset defaults button does not read resetDefaultsLabel");
  assert.ok(!src.includes("aria-label={noCustoms ?"), "reset defaults label still inline");
});

// Binding rows built their visible keys text inline in JSX beside
// resolved isEditing/keys; resolve once.
test("binding row resolves visible keys text once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const keysText = isEditing ? "Press a key…" : keys.join(" / ");'), "keys text not resolved once");
  assert.ok(src.includes("{keysText}"), "change button does not read keysText");
  assert.ok(!src.includes('{isEditing ? "Press a key…"'), "keys text still inline");
});

// Binding rows joined the default keys inline in the reset handler
// beside resolved defaults; resolve defaultsText once.
test("binding row resolves defaults text once", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const defaultsText = defaults.join(" / ");'), "defaults text not resolved once");
  assert.ok(src.includes("setMessage(`${name} reset to ${defaultsText}.`);"), "reset message does not read defaultsText");
  assert.ok(!src.includes('reset to ${defaults.join'), "reset message still joins inline");
});
