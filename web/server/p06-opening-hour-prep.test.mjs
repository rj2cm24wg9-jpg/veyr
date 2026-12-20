import assert from "node:assert/strict";
import test from "node:test";

// Proposed minutes, including navigation and learning. No measured playtime is implied.
const minutes = { spawn: 3, gather: 9, ordinary: 6, hidden: 9, refine: 6, upgrade: 5, shelter: 10, return: 5 };
const route = Object.keys(minutes);
function schedule(times, recovery = 0) {
  let elapsed = 0;
  const checkpoints = route.map(step => {
    const duration = times[step];
    assert.ok(Number.isFinite(duration) && duration > 0, step);
    return elapsed += duration;
  });
  assert.ok(Number.isFinite(recovery) && recovery >= 0);
  return { checkpoints, slack: 60 - elapsed - recovery };
}

test("the proposed route reserves seven minutes and reports overruns without dropping a step", () => {
  assert.deepEqual(schedule(minutes), { checkpoints: [3, 12, 18, 27, 33, 38, 48, 53], slack: 7 });
  assert.equal(schedule(minutes, 7).slack, 0);
  assert.equal(schedule({ ...minutes, hidden: 17 }).slack, -1);
  assert.throws(() => schedule({ ...minutes, refine: 0 }), /refine/);
});
