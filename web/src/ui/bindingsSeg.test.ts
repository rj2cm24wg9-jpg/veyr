import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Every binding row's Cancel button was bare "Cancel", so tabbing the
// list never said which action's rebind it cancels. Bindings.tsx is
// JSX, so pin the label in source.
test("binding cancel button names the action it cancels", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`Cancel changing ${BINDINGS[action][1]}`}"), "cancel label does not name the action");
});

// While editing, the button's visible text switches to "Press a key…" but
// its aria-label still promised "Change X: <key>", so a screen reader never
// heard that the next keypress rebinds (or that Escape cancels).
test("binding change button announces the press-a-key state while editing", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes("editing === action ? `Press a key for ${BINDINGS[action][1]}, or Escape to cancel`"),
    "editing label does not announce press-a-key state",
  );
});

// "Reset to defaults" stayed enabled with no custom bindings, promising
// a reset that changes nothing.
test("reset to defaults disables when nothing is customised", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("disabled={Object.keys(custom).length === 0}"), "reset-to-defaults enabled with no customs");
});

// Disabled with no custom bindings, the button still promised
// "Reset to defaults" without saying why it cannot be used.
test("reset to defaults says why it is disabled", () => {
  const src = readFileSync(new URL("./Bindings.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('aria-label={Object.keys(custom).length === 0 ? "Reset to defaults, no custom bindings" : "Reset to defaults"}'),
    "disabled reset-to-defaults does not say why",
  );
});
