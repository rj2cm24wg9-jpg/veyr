import assert from "node:assert/strict";
import { test } from "node:test";
import { planExtraction, planPilotCycle, type ExtractionSnapshot, type PilotCycleSnapshot } from "./w13-extraction.ts";

const snapshot: ExtractionSnapshot = Object.freeze({
  recorded: false, loaded: true, unlocked: true, permitted: true, materialsReady: true,
  toolTier: 3, ore: "copper", hitsLeft: 4, fitsOutput: () => true,
});

for (const [fields, reason] of [
  [{ recorded: true }, "duplicate"],
  [{ loaded: false }, "unloaded"],
  [{ unlocked: false }, "locked"],
  [{ permitted: false }, "permission"],
  [{ materialsReady: false }, "materials"],
  [{ toolTier: 1 }, "tool"],
  [{ toolTier: Infinity }, "tool"],
  [{ hitsLeft: 0 }, "seam"],
  [{ hitsLeft: 5 }, "seam"],
] as const) {
  test(`W13 refuses ${reason} without planning a seam or storage change`, () => {
    assert.deepEqual(planExtraction({ ...snapshot, ...fields, fitsOutput: () => assert.fail("unexpected storage check") }),
      { ok: false, reason });
  });
}

test("W13 advances only one shipped mining step, with no output until depletion", () => {
  const expected = { ok: true, hitsLeft: 2, output: [] };
  assert.deepEqual(planExtraction(snapshot), expected);
  assert.deepEqual(planExtraction(snapshot), expected);
  assert.equal(snapshot.hitsLeft, 4);
});

test("W13 checks the entire finishing batch before allowing either change", () => {
  const output = [["mat_copper", 3], ["mat_stone", 1]];
  const finishing = { ...snapshot, hitsLeft: 1 };
  assert.deepEqual(planExtraction({ ...finishing, fitsOutput: (batch) => {
    assert.deepEqual(batch, output);
    return false;
  } }), { ok: false, reason: "output-full" });
  assert.deepEqual(planExtraction(finishing), { ok: true, hitsLeft: 0, output });
  assert.equal(finishing.hitsLeft, 1);
});

const cycle: PilotCycleSnapshot = Object.freeze({
  recorded: false, loaded: true, unlocked: true, permitted: true,
  bit: "wpn_iron_pick", ore: "silver", hitsLeft: 5, fuel: 5, service: 1, fitsOutput: () => true,
});

test("W13 pilot matches the fresh silver fixture and rounds over-tier strike cost up", () => {
  const result = { ok: true, hitsLeft: 0, output: [["mat_silver", 2], ["mat_stone", 1]], fuelCost: 5, serviceCost: 1 };
  assert.deepEqual(planPilotCycle(cycle), result);
  assert.deepEqual(planPilotCycle({ ...cycle, bit: "wpn_soulbreaker_pick", fuel: 3 }), { ...result, fuelCost: 3 });
  assert.equal(cycle.hitsLeft, 5);
});

for (const [fields, reason] of [
  [{ recorded: true }, "duplicate"],
  [{ loaded: false }, "unloaded"],
  [{ unlocked: false }, "locked"],
  [{ permitted: false }, "permission"],
  [{ bit: "wpn_cookie_blade" }, "tool"],
  [{ bit: "wpn_copper_pick" }, "tool"],
  [{ hitsLeft: 4 }, "partial-seam"],
  [{ hitsLeft: 0 }, "seam"],
  [{ fuel: 4 }, "materials"],
  [{ service: 0 }, "materials"],
] as const) {
  test(`W13 pilot refuses ${reason} before reserving output`, () => {
    assert.deepEqual(planPilotCycle({ ...cycle, ...fields, fitsOutput: () => assert.fail("unexpected storage check") }),
      { ok: false, reason });
  });
}

test("W13 pilot refuses a bin with room for the ore but not the secondary drop", () => {
  assert.deepEqual(planPilotCycle({ ...cycle, fitsOutput: (batch) => {
    assert.deepEqual(batch, [["mat_silver", 2], ["mat_stone", 1]]);
    return batch.reduce((units, [, quantity]) => units + quantity, 0) <= 2;
  } }), { ok: false, reason: "output-full" });
});
