import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { SLOT6_PRESSURE, beginPressure, pressurePhase, resolvePressure } from "./slot6-pressure.ts";

test("the Bellows Warden stays between Boe and Finlay on HP for every party size", () => {
  assert.equal(SLOT6_PRESSURE.hp, 1100);
  for (const fighters of [1, 2, 3, 4]) {
    const proposed = bossHp({ ...BOSSES.boe, ...SLOT6_PRESSURE }, fighters);
    assert.ok(bossHp(BOSSES.boe, fighters) < proposed);
    assert.ok(proposed < bossHp(BOSSES.finlay, fighters));
  }
});

test("the tell locks a directional lane; sidestepping before release avoids the hit", () => {
  const move = beginPressure({ x: 10, z: 5 }, Math.PI / 2, 0);
  const bait = { id: "bait", x: 13, z: 5 };
  assert.equal(pressurePhase(move, 0), "tell");
  const early = resolvePressure(move, move.releaseAt - 0.01, [bait]);
  assert.deepEqual([...early.hits], []);
  assert.equal(early.move, move);
  const release = resolvePressure(move, move.releaseAt, [
    { ...bait, z: 6.2 },
    { id: "stayed", x: 15, z: 5 },
    { id: "behind", x: 9, z: 5 },
    { id: "out-of-range", x: 15.1, z: 5 },
    { id: "downed", x: 12, z: 5, dead: true },
  ]);
  assert.deepEqual([...release.hits], ["stayed"]);
});

test("release hits each target at most once and opens a recovery window", () => {
  const move = beginPressure({ x: 0, z: 0 }, 0, 3);
  const target = { id: "target", x: 0, z: 2 };
  const release = resolvePressure(move, move.releaseAt, [target, target]);
  assert.deepEqual([...release.hits], ["target"]);
  assert.equal(pressurePhase(release.move, move.releaseAt), "recovery");
  assert.deepEqual([...resolvePressure(release.move, move.readyAt, [target]).hits], []);
  assert.equal(pressurePhase(release.move, move.readyAt - 0.01), "recovery");
  assert.equal(pressurePhase(release.move, move.readyAt), "ready");
});
