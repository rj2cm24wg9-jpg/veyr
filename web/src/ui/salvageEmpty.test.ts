import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SALVAGE_EMPTY_TEXT, salvageEmptyText } from "./salvageEmpty.ts";

// Salvage shows each returned material. Half of a cost of 1 rounds
// down to nothing and is dropped, so a torch post (1 wood, 1 coal)
// leaves the row with only the word Salvage.

test("an empty salvage list says nothing comes back", () => {
  assert.equal(SALVAGE_EMPTY_TEXT, "Nothing comes back");
  assert.equal(salvageEmptyText(true, 0), "Nothing comes back");
  assert.equal(salvageEmptyText(true, 0.0), "Nothing comes back");
  assert.equal(salvageEmptyText(true, -1), "Nothing comes back");
});

test("a salvage that returns materials, and any place cost, stays quiet", () => {
  assert.equal(salvageEmptyText(true, 1), "");
  assert.equal(salvageEmptyText(true, 2), "");
  assert.equal(salvageEmptyText(true, 4), "");
  assert.equal(salvageEmptyText(false, 0), "");
  assert.equal(salvageEmptyText(false, 1), "");
  assert.equal(salvageEmptyText(false, 2), "");
});

test("a non-finite return count is not an empty list", () => {
  assert.equal(salvageEmptyText(true, Number.NaN), "");
  assert.equal(salvageEmptyText(true, Number.POSITIVE_INFINITY), "");
  assert.equal(salvageEmptyText(true, Number.NEGATIVE_INFINITY), "");
  assert.equal(salvageEmptyText(false, Number.NaN), "");
});

test("the salvage row shows the empty guidance as text, not only a title", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { salvageEmptyText } from "./salvageEmpty";'), "panel does not use the salvage-empty helper");
  assert.ok(src.includes("const emptySalvage = salvageEmptyText(removing, cost.length);"), "empty salvage is not computed once from the return list");
  assert.equal(src.split("salvageEmptyText(").length - 1, 1, "salvageEmptyText is called more than once");
  assert.ok(src.includes("{emptySalvage && <span>{emptySalvage}</span>}"), "empty salvage is not a visible chip in the return row");
  const row = src.indexOf('className="vm-build-pricing"');
  const chip = src.indexOf("{emptySalvage && <span>{emptySalvage}</span>}");
  const status = src.indexOf('className={`vm-build-status');
  assert.ok(row >= 0 && chip > row && status > chip, "the chip is not in the salvage return row");
});
