import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");

test("map mark order is keyed by Kind so a new mark kind cannot sort first or miss the legend", () => {
  assert.ok(src.includes("Record<Kind, number>"), "mark rank must be Record<Kind, number>");
  assert.ok(!src.includes("order.indexOf"), "sort must not use indexOf on a copied list");
});
