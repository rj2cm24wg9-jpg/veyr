import assert from "node:assert/strict";
import test from "node:test";
import { CONFESSOR_VERDICT, confessorAttackAllowed, insideConfessorVerdict } from "./confessorRules.ts";

test("at half HP the Grave Confessor swaps absolution for verdict and retains censer", () => {
  for (const [hp, phaseTwo] of [[1100, false], [551, false], [550, true], [1, true]] as const) {
    const fraction = hp / 1100;
    assert.equal(confessorAttackAllowed("censer", fraction), true);
    assert.equal(confessorAttackAllowed("absolution", fraction), !phaseTwo);
    assert.equal(confessorAttackAllowed(CONFESSOR_VERDICT.name, fraction), phaseTwo);
  }
});

test("verdict's stationary hit rectangle matches the displayed line bounds", () => {
  const { size, width, shape, lunge } = CONFESSOR_VERDICT;
  assert.equal(shape, 2);
  assert.equal(lunge, 0);
  assert.equal(insideConfessorVerdict(0, 0), true);
  assert.equal(insideConfessorVerdict(-0.01, 0), false);
  assert.equal(insideConfessorVerdict(size - 0.01, width - 0.01), true);
  assert.equal(insideConfessorVerdict(size, 0), false);
  assert.equal(insideConfessorVerdict(6, width), false);
  assert.equal(insideConfessorVerdict(6, -width), false);
});
