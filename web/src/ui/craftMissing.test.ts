import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftMissing } from "./craftMissing.ts";

// Each row already showed have/need and −missing. Nothing added those gaps,
// so a recipe short 3 wood and 2 stone never said 5. The label is that total.
// kinds is how many of the inputs are short.

test("a shortfall adds the gaps and counts the inputs that are short", () => {
  assert.deepEqual(
    craftMissing([{ n: 4, have: 1 }, { n: 2, have: 0 }, { n: 1, have: 5 }], 1),
    { kinds: 2, units: 5, label: "Still missing 5 materials" },
  );
  assert.deepEqual(
    craftMissing([{ n: 5, have: 2 }], 1),
    { kinds: 1, units: 3, label: "Still missing 3 materials" },
  );
  assert.deepEqual(
    craftMissing([{ n: 2, have: 1 }], 1),
    { kinds: 1, units: 1, label: "Still missing 1 material" },
  );
});

test("nothing short, including a surplus, reads as ready", () => {
  assert.deepEqual(craftMissing([], 3), { kinds: 0, units: 0, label: "All materials ready" });
  assert.deepEqual(
    craftMissing([{ n: 2, have: 2 }, { n: 1, have: 4 }], 1),
    { kinds: 0, units: 0, label: "All materials ready" },
  );
  assert.deepEqual(craftMissing([{ n: 0, have: 0 }], 4), { kinds: 0, units: 0, label: "All materials ready" });
  // one input's surplus does not fill another
  assert.deepEqual(
    craftMissing([{ n: 1, have: 50 }, { n: 2, have: 0 }], 1),
    { kinds: 1, units: 2, label: "Still missing 2 materials" },
  );
});

test("quantity multiplies each input before the gap is counted", () => {
  const inputs = [{ n: 2, have: 3 }, { n: 1, have: 1 }];
  assert.deepEqual(craftMissing(inputs, 1), { kinds: 0, units: 0, label: "All materials ready" });
  assert.deepEqual(craftMissing(inputs, 2), { kinds: 2, units: 2, label: "Still missing 2 materials" });
  // 2×3 − 3 = 3 wood, and 1×3 − 1 = 2 stone
  assert.deepEqual(craftMissing(inputs, 3), { kinds: 2, units: 5, label: "Still missing 5 materials" });
  assert.deepEqual(craftMissing([{ n: 2, have: 0 }]), { kinds: 1, units: 2, label: "Still missing 2 materials" });
});

test("a quantity that is not a positive finite number does not invent a shortfall", () => {
  const inputs = [{ n: 2, have: 0 }];
  assert.deepEqual(craftMissing(inputs, 0), { kinds: 0, units: 0, label: "All materials ready" });
  assert.deepEqual(craftMissing(inputs, -2), { kinds: 0, units: 0, label: "All materials ready" });
  assert.deepEqual(craftMissing(inputs, Number.NaN), { kinds: 1, units: 2, label: "Still missing 2 materials" });
  assert.deepEqual(craftMissing(inputs, Number.POSITIVE_INFINITY), { kinds: 1, units: 2, label: "Still missing 2 materials" });
});

test("Needs states the total still missing under Required materials", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  const needs = src.slice(src.indexOf("function Needs"));
  assert.ok(src.includes('import { craftMissing } from "./craftMissing";'), "Needs does not use the missing helper");
  assert.ok(needs.includes("const missing = craftMissing(inputs, quantity);"), "the total is not computed once for this quantity");
  assert.equal(src.split("craftMissing(").length - 1, 1, "craftMissing is called more than once");
  const title = needs.indexOf('<p className="vm-needs-title">Required materials</p>');
  const live = needs.indexOf('<p className={missing.kinds > 0 ? "vm-craft-where need" : "vm-craft-where"} aria-live="polite" aria-atomic="true">{missing.label}</p>');
  const list = needs.indexOf("<ul>");
  assert.ok(title >= 0 && live > title && list > live, "the total is not under Required materials, or it is not a polite live region");
  assert.ok(needs.includes("−${i.n - i.have}"), "per-material gap was removed");
});
