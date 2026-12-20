import assert from "node:assert/strict";
import { test } from "node:test";
import { planExtraction, type ExtractionSnapshot } from "./w13-extraction.ts";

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
