import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the gear-slot labels in source.
// Empty gear slots were focusable buttons that did nothing on click, and the
// selected slot was shown only by the "on" class.
test("gear slots announce their item and selection, empty slots are disabled", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("disabled={!it}"), "empty gear slot is still a live dead button");
  assert.ok(app.includes("aria-pressed={!!it && sel === it.uid}"), "selected gear slot does not announce selection");
  assert.ok(app.includes('aria-label={`${label}: ${it ? it.name : slot === "main" ? "Fists" : "Empty"}`}'), "gear slot does not announce slot and item together");
});
