import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../../data/bosses.ts";
import { GRAVE_KING_COURT, courtPosts, courtPulses } from "./graveKingCourt.ts";

test("the Grave King retains his base HP and unique blade", () => {
  assert.equal(BOSSES.grave_king.hp, 2600);
  assert.equal(BOSSES.grave_king.scale, 0.65);
  assert.ok(BOSSES.grave_king.rewards.some(([id, number]) => id === "wpn_grave_blade" && number === 1));
});

test("the court summons one solo guard, up to three in co-op, inside the arena", () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => courtPosts(n).length), [1, 2, 3, 3]);
  for (const [x, z] of courtPosts(4)) assert.ok(Math.hypot(x, z) + 2 < BOSSES.grave_king.r);
});

test("each fighter gets two distinct dodgeable court pulses", () => {
  const rules = GRAVE_KING_COURT;
  assert.deepEqual(courtPulses(0, rules), []);
  const pulses = courtPulses(4, rules);
  assert.equal(pulses.length, 8);
  for (let target = 0; target < 4; target++) {
    const [first, second] = pulses.filter((p) => p.target === target);
    assert.ok(first.at >= rules.raise);
    assert.ok(second.at > first.at + rules.hazardTell);
  }
  assert.ok(rules.hazardTell >= 2);
});
