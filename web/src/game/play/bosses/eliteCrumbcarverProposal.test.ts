import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  BREADBOARD, CRUMBCARVER, CRUMBCARVER_BONE, CRUMBCARVER_VICTORY, crumbcarverDamage, crumbcarverDefense,
  crumbcarverInArc, crumbcarverMaxHp, crumbcarverMove, crumbcarverOrders, crumbcarverPreviewAllowed,
  crumbcarverSlamOutcome, crumbcarverSlamTarget,
} from "./eliteCrumbcarverProposal.ts";

test("Crumbcarver is an optional western Bun Hills proposal, away from the lane and Griddle", () => {
  assert.match(CRUMBCARVER.name, /\(PROPOSAL\)$/);
  assert.match(CRUMBCARVER.lore, /^PROPOSAL:/);
  assert.match(CRUMBCARVER.arena.name, /Western Bun Hills \(PROPOSAL\)/);
  const { x, z, zone, radius } = CRUMBCARVER.arena, stevie = BOSSES.stevie;
  assert.equal(zone, "burger");
  const lane = Math.sin(z * 0.07) * 3;
  assert.ok(x + radius < lane - 3.4);
  assert.ok(Math.hypot(x - stevie.x, z - stevie.z) > stevie.r + radius);
  assert.equal(Object.values(BOSSES).some(b => b.name === CRUMBCARVER.name), false);
  assert.equal(CRUMBCARVER.trophy.id, "key_elite_crumbcarver_toothpick");
  assert.match(CRUMBCARVER_VICTORY, /nothing awarded/);
});

test("party HP scales from one to four and stays below Stevie", () => {
  assert.deepEqual([1, 2, 3, 4].map(crumbcarverMaxHp), [136, 178, 220, 262]);
  assert.ok(crumbcarverMaxHp(4) < BOSSES.stevie.hp);
  for (const count of [0, 5, 1.5, NaN]) assert.throws(() => crumbcarverMaxHp(count), RangeError);
});

test("phase two repeats Board Flip sooner; time or low health enrages", () => {
  assert.equal(crumbcarverOrders(56, 100, 0).phase, 1);
  assert.equal(crumbcarverOrders(55, 100, 0).phase, 2);
  assert.equal(crumbcarverMove(1, 0), "jab");
  assert.equal(crumbcarverMove(1, 1), "slam");
  assert.equal(crumbcarverMove(2, 0), "slam");
  assert.equal(crumbcarverMove(2, 2), "slam");
  assert.equal(crumbcarverOrders(21, 100, 74.9).enraged, false);
  assert.equal(crumbcarverOrders(20, 100, 0).enraged, true);
  assert.equal(crumbcarverOrders(100, 100, 75).damageScale, 1.35);
});

test("directional attacks check range and heading, and guard timing distinguishes dodge, block and parry", () => {
  const arc = { reach: 4, angle: 0.5 };
  assert.equal(crumbcarverInArc(0, 3, 0, arc), true);
  assert.equal(crumbcarverInArc(3, 0, 0, arc), false);
  assert.equal(crumbcarverInArc(0, 4.1, 0, arc), false);
  assert.equal(crumbcarverDefense("jab", false, null).result, "hit");
  assert.equal(crumbcarverDefense("jab", true, 0.1).result, "dodge");
  assert.equal(crumbcarverDefense("jab", false, 0.2).result, "parried");
  assert.equal(crumbcarverDefense("jab", false, 0.21).result, "blocked");
  assert.equal(crumbcarverDefense("slam", false, 0.03).result, "blocked");
});

test("only a slam landing on the board after the player leaves the impact area tips it", () => {
  const { dx, dz } = BREADBOARD;
  const target = crumbcarverSlamTarget(dx, dz);
  assert.deepEqual(target, { dx, dz });
  assert.deepEqual(crumbcarverSlamTarget(0, 0), { dx: 0, dz: 0 });
  assert.equal(crumbcarverSlamTarget(0, -9).dz, -4.4);
  assert.equal(crumbcarverSlamOutcome(target.dx, target.dz, dx, dz), "contact");
  assert.equal(crumbcarverSlamOutcome(target.dx, target.dz, dx + 1.6, dz), "flipped");
  assert.equal(crumbcarverSlamOutcome(dx + 1.1, dz, dx + 3, dz), "miss");
  assert.equal(crumbcarverDamage(15, false), 15);
  assert.equal(crumbcarverDamage(15, true), 23);
  for (const damage of [0, -1, NaN, Infinity]) assert.equal(crumbcarverDamage(damage, true), 0);
});

test("the shipped Minion C has an embedded attack that animates the right arm", () => {
  const glb = readFileSync(new URL(`../../../../public${CRUMBCARVER.model}`, import.meta.url));
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  assert.deepEqual(json.animations.map((clip: { name: string }) => clip.name), ["idle", "attack", "dead"]);
  const [, attack] = json.animations;
  assert.equal(attack.channels.length, 12);
  assert.ok(attack.channels.some((c: { target: { node: number; path: string } }) =>
    json.nodes[c.target.node].name === CRUMBCARVER_BONE && c.target.path === "rotation"));
});

test("the preview requires an explicit loopback opt-in", () => {
  const on = new URLSearchParams("crumbcarverPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(crumbcarverPreviewAllowed(host, on));
  for (const host of ["example.org", "localhost.example.org", "0.0.0.0"]) assert.equal(crumbcarverPreviewAllowed(host, on), false);
  for (const query of ["", "crumbcarverPreview=0", "crumbcarverPreview=true"]) {
    assert.equal(crumbcarverPreviewAllowed("localhost", new URLSearchParams(query)), false);
  }
});
