import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Talk trade buttons disable when the give side is short (tr.ok), but
// the label still promised the trade with no reason.
// App.tsx is JSX, so pin the label in source.
test("trade button announces materials short when disabled", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes("aria-label={`${tr.label}${tr.ok ? \"\" : \", not enough materials\"}`}"),
    "trade label does not announce materials short",
  );
});
