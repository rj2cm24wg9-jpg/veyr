import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Detail-pane actions were bare "Eat"/"Use"/"Equip"/"Set", so a
// screen reader (or a tab through the pane) never said which item
// or rune they act on. App.tsx is JSX, so pin the labels in source.
test("detail actions name the item or rune they act on", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-label={`${selected.food > 0 ? (selected.raw ? \"Eat raw\" : \"Eat\") : \"Use\"} ${selected.name}`}"), "eat/use label does not name the item");
  assert.ok(src.includes("aria-label={`Equip ${selected.name}`}"), "equip label does not name the item");
  assert.ok(src.includes("aria-label={`Set ${e.name} on ${selected.name}:"), "enchant label does not name rune and item");
});

test("enchant Set button announces its cost", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("on ${selected.name}: ${e.cost}`"), "enchant label hides cost");
});
