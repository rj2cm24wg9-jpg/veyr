import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftQtyLabel } from "./craftQtyLabel.ts";

// The stepper showed only the chosen count, so "3" never said that 12
// could be made. One possible stays the old bare count and label.

test("more than one possible shows the count against how many can be made", () => {
  assert.deepEqual(craftQtyLabel(1, 2), { text: "1 / 2", label: "Quantity, 1 of 2 possible" });
  assert.deepEqual(craftQtyLabel(3, 12), { text: "3 / 12", label: "Quantity, 3 of 12 possible" });
  assert.deepEqual(craftQtyLabel(12, 12), { text: "12 / 12", label: "Quantity, 12 of 12 possible" });
});

test("one or fewer possible keeps the bare count and the plain quantity label", () => {
  assert.deepEqual(craftQtyLabel(1, 1), { text: "1", label: "Quantity" });
  assert.deepEqual(craftQtyLabel(0, 1), { text: "0", label: "Quantity" });
  assert.deepEqual(craftQtyLabel(0, 0), { text: "0", label: "Quantity" });
  assert.deepEqual(craftQtyLabel(1, 0), { text: "1", label: "Quantity" });
  assert.deepEqual(craftQtyLabel(1, -1), { text: "1", label: "Quantity" });
});

test("the craft stepper uses the quantity helper once for its readout and name", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftQtyLabel } from "./craftQtyLabel";'), "stepper does not use the quantity helper");
  assert.ok(src.includes("const qtyLabel = craftQtyLabel(n, max);"), "quantity label is not computed once");
  assert.ok(src.includes("aria-label={qtyLabel.label}"), "group name is not the helper label");
  assert.ok(src.includes("{qtyLabel.text}"), "output is not the helper text");
  assert.equal(src.split("craftQtyLabel(").length - 1, 1, "craftQtyLabel is called more than once");
  assert.ok(!src.includes('aria-label="Quantity"'), "group label is still the bare Quantity string");
});
