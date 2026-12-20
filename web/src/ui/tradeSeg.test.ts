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

// The shop Trade button was bare "Trade"; the shopkeeper's name sits in the
// talk header, so tabbing to the button never said who you'd trade with.
test("shop trade button names the shopkeeper", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('aria-label={t.name ? `Trade with ${t.name}` : "Trade"}'),
    "shop trade label does not name the shopkeeper",
  );
});
