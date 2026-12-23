import assert from "node:assert/strict";
import test from "node:test";
import { planW10Placement, type W10Request, type W10Site } from "./w10-placement.ts";

const volume = { min: [0, 0, 0], max: [2, 0.5, 2] } as const;
const site: W10Site = { volume, protectedBounds: [], occupiedBounds: [], actor: [3, 0, 1], reach: 2, available: () => 2 };
const fill = { kind: "fill", block: [0, 0, 0], removed: [[0, 0, 0], [1, 0, 3]], cost: { id: "approved-fixture", n: 1 } } as const;
const floor = { kind: "floor", heights: [0.25, 0, 0.5, 0, 0.5], supported: [true, true, true, true, true] } as const;

function refused(request: W10Request, reason: string, overrides: Partial<W10Site> = {}) {
  assert.deepEqual(planW10Placement({ ...site, ...overrides }, request), { kind: "refused", reason, debit: [], refund: [] });
}

test("fill produces a deterministic edit plan without changing the excavation or inventory", () => {
  const before = structuredClone(fill);
  const expected = { kind: "fill", removed: [[1, 0, 3]], debit: [{ id: "approved-fixture", n: 1 }], refund: [] };
  assert.deepEqual(planW10Placement(site, fill), expected);
  assert.deepEqual(planW10Placement(site, fill), expected);
  assert.deepEqual(fill, before);
  refused({ ...fill, removed: [[1, 0, 3]] }, "That block is not excavated.");
  refused({ ...fill, removed: [[0, 0, 0], [0, 0, 1]] }, "Fill from the bottom up.");
  refused({ ...fill, cost: { ...fill.cost, n: 0 } }, "Invalid fill material cost.");
});

test("protection, actor reach, occupied space and stock each refuse with an empty ledger", () => {
  const adjacent = { min: [2, 0, 0], max: [4, 1, 2] } as const;
  for (const request of [fill, floor]) {
    refused(request, "This ground is protected.", { protectedBounds: [adjacent] });
    refused(request, "That spot is occupied.", { occupiedBounds: [volume] });
    refused(request, "That spot is out of reach.", { reach: 0.99 });
    refused(request, "Not enough materials.", { available: () => 0 });
    assert.notEqual(planW10Placement({ ...site, occupiedBounds: [adjacent] }, request).kind, "refused");
  }
});

test("a wooden floor reuses the W10 slope fit and requires five solid samples", () => {
  const plan = planW10Placement(site, floor);
  assert.equal(plan.kind, "floor");
  if (plan.kind !== "floor") return;
  assert.equal(plan.fit.top, 0.66);
  assert.deepEqual(plan.debit, [{ id: "mat_wood", n: 2 }]);
  assert.deepEqual(plan.refund, []);
  refused({ ...floor, heights: [0, 0, 0.81, 0, 0] }, "Ground is too uneven here.");
  refused({ ...floor, heights: [0, 0, 0.5, 0] }, "Terrain check missing.");
  refused({ ...floor, supported: [true, true, false, true, true] }, "A floor needs solid ground beneath its footprint.");
});
