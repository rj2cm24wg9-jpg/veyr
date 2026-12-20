import { strict as assert } from "node:assert";
import { it } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { SLOT7_PREVIEW } from "./slot7Identity.ts";
import { SLOT7_POOL, SLOT7_THRUST, slot7Orders, slot7PoolHits, slot7ThrustHits } from "./slot7Rules.ts";

it("slot 7 is a proposal between Bellows Warden and Finlay, not a production boss or payout", () => {
  assert.ok(SLOT7_PREVIEW.hp > 1100 && SLOT7_PREVIEW.hp < BOSSES.finlay.hp);
  assert.match(SLOT7_PREVIEW.name, /PROPOSAL/);
  assert.equal(BOSSES[SLOT7_PREVIEW.id], undefined);
  assert.deepEqual(SLOT7_PREVIEW.rewards, []);
});

it("slot 7 locks a forward rectangle and marks a full circular flood", () => {
  const { length, halfWidth } = SLOT7_THRUST;
  assert.ok(slot7ThrustHits(halfWidth, length, 0));
  assert.ok(slot7ThrustHits(length - 0.01, halfWidth - 0.01, Math.PI / 2));
  assert.ok(!slot7ThrustHits(0, -0.01, 0));
  assert.ok(!slot7ThrustHits(0, length + 0.01, 0));
  assert.ok(!slot7ThrustHits(halfWidth + 0.01, length / 2, 0));
  assert.ok(slot7PoolHits(SLOT7_POOL.radius, 0));
  assert.ok(!slot7PoolHits(SLOT7_POOL.radius, 0.01));
});

it("slot 7 starts waves at 70%, floods at 36%, and quickens at 15% without shortening warnings", () => {
  assert.deepEqual([701, 700, 361, 360].map(hp => slot7Orders(hp, 1000, 1).phase), [1, 2, 2, 3]);
  const normal = slot7Orders(151, 1000, 1), enrage = slot7Orders(150, 1000, 1);
  assert.equal(normal.enrage, false);
  assert.equal(enrage.enrage, true);
  assert.ok(enrage.rest < normal.rest);
  assert.ok(enrage.poolInterval < normal.poolInterval);
  assert.ok(enrage.poolInterval > SLOT7_POOL.tell);
  assert.equal(slot7Orders(0, 1000, 1).enrage, false);
});

it("slot 7 sizes health via normal party HP and scales the wave from one to two", () => {
  const parties = [1, 2, 3, 4];
  const sized = parties.map(n => slot7Orders(1, 1, n));
  assert.deepEqual(sized.map(o => o.maxHp), parties.map(n => bossHp(SLOT7_PREVIEW, n)));
  assert.deepEqual(sized.map(o => o.maxHp), [1300, 2080, 2860, 3640]);
  assert.deepEqual(sized.map(o => o.adds), [1, 1, 2, 2]);
  assert.equal(slot7Orders(1, 1, NaN).maxHp, 1300);
  assert.equal(slot7Orders(1, 1, 8).maxHp, 3640);
});
