import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BAG_CATS } from "./bagCategory.ts";
import { bagCategoryLabel } from "./bagCategoryLabel.ts";
import { countLabel } from "./countLabel.ts";

// Category filters show the name and a bare count. Hover had nothing
// to say, so the title names the category and how many items it holds.
test("a category title names the category and its item count", () => {
  for (const [, label] of BAG_CATS) {
    assert.equal(bagCategoryLabel(label, 0), `${label}, 0 items`, label);
    assert.equal(bagCategoryLabel(label, 1), `${label}, 1 item`, label);
    assert.equal(bagCategoryLabel(label, 8), `${label}, 8 items`, label);
    for (const n of [0, 1, 2, 12]) {
      assert.equal(bagCategoryLabel(label, n), `${label}, ${countLabel(n, "item")}`, `${label} ×${n}`);
    }
  }
});

test("category buttons keep their pressed state and item count, and title from the helper", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes('import { bagCategoryLabel } from "./ui/bagCategoryLabel";'), "category buttons do not use the title helper");
  assert.equal(app.split("bagCategoryLabel(").length - 1, 1, "category title is computed more than once");
  assert.ok(
    app.includes('aria-pressed={cat === c} aria-label={`${label}, ${countLabel(n, "item")}`} title={bagCategoryLabel(label, n)}'),
    "category button lost its pressed state, item count, or hover title",
  );
  assert.ok(app.includes("<span>{label}</span>"), "category name is no longer visible");
  assert.ok(app.includes("<em>{n}</em>"), "category count is no longer visible");
});
