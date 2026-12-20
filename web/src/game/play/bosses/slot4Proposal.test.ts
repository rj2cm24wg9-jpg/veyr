import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { ITEMS } from "../../data/items.ts";
import {
  SLOT4_ATTACKS, SLOT4_DROP, SLOT4_ENRAGE_TIME, SLOT4_PARRY_WINDOW, SLOT4_PROPOSAL,
  slot4AttackAt, slot4Clip, slot4Defense, slot4LaneHits, slot4Orders, slot4PoolHits, slot4VictoryNotice,
} from "./slot4Proposal.ts";

const order = (hp: number, elapsed = 0, party = 1) => slot4Orders(hp, 100, elapsed, party);

test("proposal HP and rewards sit between A3's 660 HP / 800 XP slot 3 and B1's Boe for every party size", () => {
  // A3's separately developed slot 3 (7e8ab94) is not in the base catalog.
  for (const party of [1, 2, 3, 4]) {
    const hp = order(100, 0, party).maxHp;
    assert.ok(bossHp(BOSSES.bram, party) < Math.round(660 * (1 + 0.6 * (party - 1))));
    assert.ok(Math.round(660 * (1 + 0.6 * (party - 1))) < hp);
    assert.ok(hp < bossHp(BOSSES.boe, party));
  }
  assert.ok(800 < SLOT4_PROPOSAL.xp && SLOT4_PROPOSAL.xp < BOSSES.boe.xp);
  assert.ok(170 < SLOT4_PROPOSAL.crowns && SLOT4_PROPOSAL.crowns < BOSSES.boe.crowns);
});

test("HP boundaries change cadence and bring in a single pool from phase two", () => {
  assert.deepEqual([100, 69, 68, 33, 32].map(hp => order(hp).phase), [1, 1, 2, 2, 3]);
  assert.ok(order(100).rest > order(68).rest && order(68).rest > order(32).rest);
  assert.deepEqual([0, 1, 2, 3].map(i => slot4AttackAt(2, i)), ["pool", "sweep", "thrust", "pool"]);
  assert.deepEqual([0, 1, 2, 3].map(i => slot4AttackAt(3, i)), ["pool", "thrust", "pool", "sweep"]);
  assert.equal(slot4AttackAt(1, 9), "sweep");
});

test("desperation uses either threshold, modestly changes cadence and damage, and keeps full tells", () => {
  assert.equal(order(17, SLOT4_ENRAGE_TIME - 0.01).enraged, false);
  assert.equal(order(16).enraged, true);
  assert.equal(order(99, SLOT4_ENRAGE_TIME).enraged, true);
  assert.equal(order(0, SLOT4_ENRAGE_TIME).enraged, false);
  assert.equal(order(16).damage, 1.1);
  assert.equal(order(16).rest, order(17).rest * 0.84);
  assert.deepEqual(Object.values(SLOT4_ATTACKS).map(a => a.tell), [1, 0.88, 1.35]);
});

test("dodge iframes, directional guard, timed parry and unblockable pool", () => {
  assert.equal(slot4Defense("sweep", false, true, SLOT4_PARRY_WINDOW - 0.01), "parry");
  assert.equal(slot4Defense("sweep", false, true, SLOT4_PARRY_WINDOW), "block");
  assert.equal(slot4Defense("sweep", false, false, 0), "hit");
  assert.equal(slot4Defense("thrust", false, true, 0), "block");
  assert.equal(slot4Defense("pool", false, true, 0), "hit");
  for (const attack of ["sweep", "thrust", "pool"] as const)
    assert.equal(slot4Defense(attack, true, false, 0), "dodge");
});

test("lane shape follows locked facing; pool has an edge and no guard", () => {
  assert.equal(slot4LaneHits("sweep", 4, 1, Math.PI / 2), true);
  assert.equal(slot4LaneHits("thrust", 4, 1, Math.PI / 2), false);
  assert.equal(slot4LaneHits("sweep", -1, 0, Math.PI / 2), false);
  assert.equal(slot4PoolHits(0, SLOT4_ATTACKS.pool.radius), true);
  assert.equal(slot4PoolHits(0, SLOT4_ATTACKS.pool.radius + 0.01), false);
});

test("attack mappings exist in the shipped KayKit animation collection, with no Idle fallback", () => {
  const glb = readFileSync(new URL("../../../../public/models/adv_knight.glb", import.meta.url));
  const { animations } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { animations: { name: string }[] };
  const names = new Set(animations.map(a => a.name));
  for (const attack of ["sweep", "thrust", "pool"] as const)
    assert.match(slot4Clip(attack, names), /^1H_Melee_Attack_/);
  assert.throws(() => slot4Clip("pool", new Set(["Idle"])), /missing its pool clip/);
});

test("preview metadata is unique and unregistered, and has no real payout", () => {
  assert.equal(SLOT4_PROPOSAL.name, "Rusk, the Peatbound (Proposal)");
  assert.ok(!SLOT4_PROPOSAL.name.includes(BOSSES.bram.name.split(",")[0]));
  assert.equal(BOSSES[SLOT4_PROPOSAL.id], undefined);
  assert.equal(ITEMS[SLOT4_DROP.id], undefined);
  assert.equal(SLOT4_DROP.rarity, "unique");
  assert.deepEqual(SLOT4_PROPOSAL.rewards, [[SLOT4_DROP.id, 1]]);
  assert.equal(slot4VictoryNotice(), "Proposed reward: Peatkeeper's Seal (preview only; nothing awarded)");
});

test("co-op simulation clamps the party size and handles invalid input", () => {
  assert.deepEqual([1, 2, 3, 4].map(n => order(100, 0, n).maxHp), [690, 1104, 1518, 1932]);
  assert.equal(order(100, 0, 9).maxHp, 1932);
  assert.equal(order(100, 0, 0).maxHp, 690);
  assert.equal(order(100, 0, NaN).maxHp, 690);
});
