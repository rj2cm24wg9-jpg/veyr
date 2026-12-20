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
