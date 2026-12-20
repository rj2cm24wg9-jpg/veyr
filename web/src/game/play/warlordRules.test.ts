import assert from "node:assert/strict";
import test from "node:test";
import { insideWarlordSweep, WARLORD_SWEEP, warlordAttackAllowed } from "./warlordRules.ts";

test("the Warlord swaps slam for iron sweep at exactly half HP and keeps chop", () => {
  for (const [hp, slam, sweep] of [[300, true, false], [151, true, false], [150, false, true], [1, false, true]] as const) {
    assert.equal(warlordAttackAllowed("slam", hp / 300), slam);
    assert.equal(warlordAttackAllowed(WARLORD_SWEEP.name, hp / 300), sweep);
    assert.equal(warlordAttackAllowed("chop", hp / 300), true);
  }
});

test("the stationary sweep hits only inside the displayed circle", () => {
  assert.equal(WARLORD_SWEEP.shape, 0);
  assert.equal(WARLORD_SWEEP.lunge, 0);
  assert.equal(insideWarlordSweep(0), true);
  assert.equal(insideWarlordSweep(WARLORD_SWEEP.size - 0.01), true);
  assert.equal(insideWarlordSweep(WARLORD_SWEEP.size), false);
  assert.equal(insideWarlordSweep(WARLORD_SWEEP.size + 0.01), false);
});
