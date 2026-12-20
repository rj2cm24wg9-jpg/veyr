import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { MUSTER_ATTACKS, MUSTERER, MusterSchedule, musterHits, musterParty, musterPhase } from "./slot12Rules.ts";

test("Musterer is unregistered and uses the proposed bounded party curve", () => {
  assert.ok(!Object.values(BOSSES).some((boss) => boss.name === MUSTERER.name || boss.id === "slot12"));
  assert.ok(BOSSES.finlay.hp < MUSTERER.hp && MUSTERER.hp < BOSSES.grave_king.hp);
  assert.deepEqual([0, 2, 3, 7].map(musterParty), [
    { max: 1850, adds: 1 }, { max: 3053, adds: 1 }, { max: 4255, adds: 2 }, { max: 5458, adds: 2 },
  ]);
});

test("one wave precedes new pressure even when damage crosses both thresholds", () => {
  const s = new MusterSchedule();
  assert.equal(s.next(1850, 1850, false), "cut");
  assert.equal(s.next(1849, 1850, false), "thrust");
  assert.equal(musterPhase(1111, 1850), 1);
  assert.equal(musterPhase(1110, 1850), 2);
  assert.equal(musterPhase(371, 1850), 2);
  assert.equal(s.next(370, 1850, false), "wave");
  assert.equal(s.phase, 3);
  assert.equal(s.recovery(), 0.75);
  assert.equal(s.next(360, 1850, true), "cut");
  assert.equal(s.next(350, 1850, true), "add");
  assert.equal(s.next(340, 1850, true), "lane");
  assert.equal(s.next(330, 1850, false), "thrust");
  assert.equal(new MusterSchedule().recovery(), 0.95);
});

test("committed tells use the same damage footprint and leave an adjacent safe lane", () => {
  assert.deepEqual([MUSTER_ATTACKS.cut.tell, MUSTER_ATTACKS.thrust.tell, MUSTER_ATTACKS.lane.tell], [0.85, 1.05, 1.45]);
  assert.deepEqual([MUSTER_ATTACKS.cut.guard, MUSTER_ATTACKS.thrust.guard, MUSTER_ATTACKS.lane.guard], ["parry", "block", "dodge"]);
  const lane = { move: "lane", x: 0, z: -12, yaw: 0, remaining: 0 } as const;
  assert.ok(musterHits(lane, 2.15, 11));
  assert.ok(!musterHits(lane, 2.16, 11));
  assert.ok(!musterHits(lane, 0, 12.01));
  const thrust = { ...lane, move: "thrust", z: 0, yaw: Math.PI / 2 } as const;
  assert.ok(musterHits(thrust, 4, 0));
  assert.ok(!musterHits(thrust, -1, 0));
  assert.ok(!musterHits(thrust, 4, 1));
});
