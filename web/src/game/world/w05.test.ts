import assert from "node:assert/strict";
import test from "node:test";
import { ORES, SEAMS, seamDrops } from "../data/mining.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { GATE_HITS, W05_GATES, atGate, gateRefusal, gateStrike, gateX, readCaveDepths, seamRevealed } from "./w05.ts";

test("Lanternvein descent has two ordered and traversable pick gates", () => {
  const [upper, deep] = W05_GATES;
  for (const gate of W05_GATES) {
    const x = gateX(gate);
    assert.ok(mineInside(x, gate.z - 1) && mineInside(x, gate.z + 1));
    assert.ok(mineFloor(x, gate.z + 1) < mineFloor(x, gate.z - 1));
    assert.ok(atGate(gate, gate.z));
    assert.ok(!atGate(gate, gate.z + 1));
    assert.equal(gateStrike(gate, GATE_HITS, 0), GATE_HITS);
    assert.match(gateRefusal(gate, ORES[gate.ore].tier - 1)!, new RegExp(gate.tool));
    assert.equal(gateRefusal(gate, ORES[gate.ore].tier), null);
  }
  assert.equal(gateStrike(upper, GATE_HITS, 2), 2);
  assert.equal(gateStrike(deep, GATE_HITS, 2), GATE_HITS);
  assert.equal(gateStrike(deep, 1, 3), 0);
  assert.equal(gateStrike(deep, 2, 4), 0);
});

test("clearing the second seal reveals the existing coal seam with its existing mining drops", () => {
  const copper = SEAMS.find((s) => s.id === "seam_mine_copper_0")!;
  const coal = SEAMS.find((s) => s.id === "seam_mine_coal_0")!;
  assert.ok(copper.z > W05_GATES[0].z && copper.z < W05_GATES[1].z);
  assert.ok(coal.z > W05_GATES[1].z);
  assert.ok(seamRevealed(copper.id, readCaveDepths(undefined)));
  assert.ok(!seamRevealed(coal.id, { upper: 0, deep: 1 }));
  assert.ok(seamRevealed(coal.id, { upper: 0, deep: 0 }));
  assert.ok(seamRevealed(coal.id));
  assert.deepEqual(seamDrops(coal.ore, 2), []);
  assert.deepEqual(seamDrops(coal.ore, 3), [["mat_coal", 3], ["mat_stone", 1]]);
});

test("cave save is additive and restores valid partial and cleared seals", () => {
  assert.deepEqual(readCaveDepths(undefined), { upper: 3, deep: 3 });
  assert.deepEqual(readCaveDepths({ upper: -1, deep: 1.5 }), { upper: 3, deep: 3 });
  assert.deepEqual(readCaveDepths({ upper: 2, deep: 3 }), { upper: 2, deep: 3 });
  assert.deepEqual(readCaveDepths({ deep: 1 }), { upper: 0, deep: 1 });
  assert.deepEqual(readCaveDepths({ upper: 0, deep: 0 }), { upper: 0, deep: 0 });
});
