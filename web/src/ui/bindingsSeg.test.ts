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
