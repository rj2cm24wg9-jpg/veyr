import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the swatch labels in source.
// Creator swatches announced zero-based ("skin 0") with no selected state.
test("creator swatches are labelled from 1 and announce selection", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [field, label] of [["skin", "skin"], ["hairColor", "hair colour"], ["coat", "coat"]] as const) {
    assert.ok(app.includes(`aria-label={"${label} " + (i + 1)}`), `${label} swatches still zero-based`);
    assert.ok(app.includes(`aria-pressed={look.${field} === i}`), `${label} swatches do not announce selection`);
  }
});
