import assert from "node:assert/strict";
import test from "node:test";
import { PORTALS, ZONES } from "../data/zones.ts";
import { LAKE, mineFloor } from "./mineLayout.ts";
import { HOLLOW_ROUTE, hollowLanding, mineSupportFrames, protectedMineVolume } from "./w14-w06.ts";

const X = ZONES.mine.ox;
const open = { upper: 0, deep: 0 };

test("W14/W06 only offers dry, open, unprotected landings in both directions", () => {
  for (const { x, z } of HOLLOW_ROUTE) {
    assert.deepEqual(hollowLanding(x, z, open), { zone: "mine", x: X + x, z });
    for (const depths of [undefined, { upper: 1, deep: 0 }, { upper: 0, deep: 1 }])
      assert.equal(hollowLanding(x, z, depths), null);
    assert.equal(hollowLanding(x, z, open, () => true), null);
  }
  for (const [x, z] of [[-15, 86], [LAKE.x, LAKE.z], [NaN, 30], [-8, Infinity]])
    assert.equal(hollowLanding(x, z, open), null);
});

test("W14/W06 protects the adit, support foundations and overhead beams without blanketing the mine", () => {
  const exit = PORTALS.find((p) => p.id === "mine_kingdom")!;
  const arrival = PORTALS.find((p) => p.id === "kingdom_mine")!;
  assert.equal(hollowLanding(exit.x, exit.z, open), null);
  assert.equal(hollowLanding(arrival.tx, arrival.tz, open), null);
  for (const { x, z, w } of mineSupportFrames) {
    const y = mineFloor(x, z);
    assert.equal(protectedMineVolume({ min: [X + x + w + 0.2, y - 0.4, z], max: [X + x + w + 0.8, y, z] }), true);
    assert.equal(protectedMineVolume({ min: [X + x, y + 3.72, z], max: [X + x, y + 3.72, z] }), true);
    if (z > 5) assert.equal(protectedMineVolume({ min: [X + x, y, z], max: [X + x, y + 1.9, z] }), false);
  }
});
