import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftQtyStepLabel } from "./craftQtyStepLabel.ts";

// Minus and plus said "One fewer" / "One more" and had no tooltip.
// Hover says that. A disabled step says why it cannot move. The enabled
// name stays exactly "One more", which the crafting harness clicks.

test("a step that can move says one fewer or one more", () => {
  assert.deepEqual(craftQtyStepLabel("fewer", 2, 5, false), { ariaLabel: "One fewer", title: "One fewer" });
  assert.deepEqual(craftQtyStepLabel("more", 2, 5, false), { ariaLabel: "One more", title: "One more" });
  assert.deepEqual(craftQtyStepLabel("fewer", 1.5, 5, false), { ariaLabel: "One fewer", title: "One fewer" });
  assert.deepEqual(craftQtyStepLabel("more", 1, 2, false), { ariaLabel: "One more", title: "One more" });
  assert.deepEqual(craftQtyStepLabel("more", 4, Infinity, false), { ariaLabel: "One more", title: "One more" });
});

test("a step at a stop says already at 1 or already at max", () => {
  assert.deepEqual(craftQtyStepLabel("fewer", 1, 5, false), { ariaLabel: "One fewer, already at 1", title: "One fewer, already at 1" });
  assert.deepEqual(craftQtyStepLabel("fewer", 0, 5, false), { ariaLabel: "One fewer, already at 1", title: "One fewer, already at 1" });
  assert.deepEqual(craftQtyStepLabel("fewer", 1, 1, false), { ariaLabel: "One fewer, already at 1", title: "One fewer, already at 1" });
  assert.deepEqual(craftQtyStepLabel("more", 5, 5, false), { ariaLabel: "One more, already at max", title: "One more, already at max" });
  assert.deepEqual(craftQtyStepLabel("more", 6, 5, false), { ariaLabel: "One more, already at max", title: "One more, already at max" });
  assert.deepEqual(craftQtyStepLabel("more", 1, 1, false), { ariaLabel: "One more, already at max", title: "One more, already at max" });
});

test("a busy step says busy, including when the count is also at a stop", () => {
  assert.deepEqual(craftQtyStepLabel("fewer", 3, 5, true), { ariaLabel: "One fewer, busy", title: "One fewer, busy" });
  assert.deepEqual(craftQtyStepLabel("more", 3, 5, true), { ariaLabel: "One more, busy", title: "One more, busy" });
  assert.deepEqual(craftQtyStepLabel("fewer", 1, 1, true), { ariaLabel: "One fewer, busy", title: "One fewer, busy" });
  assert.deepEqual(craftQtyStepLabel("more", 5, 5, true), { ariaLabel: "One more, busy", title: "One more, busy" });
});

test("the craft stepper buttons take title and name from the step helper", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftQtyStepLabel } from "./craftQtyStepLabel";'), "stepper does not use the step helper");
  assert.ok(src.includes('const fewerStep = craftQtyStepLabel("fewer", n, max, busy);'), "fewer step is not computed once");
  assert.ok(src.includes('const moreStep = craftQtyStepLabel("more", n, max, busy);'), "more step is not computed once");
  assert.ok(
    src.includes('<button type="button" aria-label={fewerStep.ariaLabel} title={fewerStep.title} disabled={n <= 1 || busy} onClick={() => setQty(n - 1)}><CraftingIcon name="minus" size={20} /></button>'),
    "fewer button lost its handler, icon, or disabled rule",
  );
  assert.ok(
    src.includes('<button type="button" aria-label={moreStep.ariaLabel} title={moreStep.title} disabled={n >= max || busy} onClick={() => setQty(n + 1)}><CraftingIcon name="plus" size={20} /></button>'),
    "more button lost its handler, icon, or disabled rule",
  );
  assert.equal(src.includes('aria-label="One fewer"'), false, "fewer button still has a static name");
  assert.equal(src.includes('aria-label="One more"'), false, "more button still has a static name");
  assert.equal(src.split("craftQtyStepLabel(").length - 1, 2, "step helper is not called once per button");
});
