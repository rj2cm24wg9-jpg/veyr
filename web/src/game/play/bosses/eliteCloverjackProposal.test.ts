import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  CLOVERJACK, CLOVERJACK_BONE, CLOVERJACK_VICTORY, CROSSWIND, cloverjackDamage, cloverjackDefense,
  cloverjackMaxHp, cloverjackMove, cloverjackOrders, cloverjackPreviewAllowed, crosswindClear, crosswindOutcome, inCloverjackLane,
} from "./eliteCloverjackProposal.ts";

test("Cloverjack is an optional western North Meadows proposal with a proposed-only trophy", () => {
  const { x, z, radius, zone } = CLOVERJACK.arena;
  assert.match(CLOVERJACK.name, /\(PROPOSAL\)$/);
  assert.match(CLOVERJACK.lore, /^PROPOSAL:/);
  assert.match(CLOVERJACK.arena.name, /Western Edge of the North Meadows \(PROPOSAL\)/);
  assert.equal(zone, "kingdom");
  assert.ok(x + radius < -90 && z - radius > 40);
  assert.ok(Object.values(BOSSES).every(b => b.name !== CLOVERJACK.name
    && (b.zone !== zone || Math.hypot(b.x - x, b.z - z) > b.r + radius)));
  assert.equal(CLOVERJACK.trophy.id, "key_elite_cloverjack_spur");
  assert.match(CLOVERJACK_VICTORY, /nothing awarded/);
});

test("one to four players scale below the main bosses; invalid parties are rejected", () => {
  assert.deepEqual([1, 2, 3, 4].map(cloverjackMaxHp), [156, 206, 256, 306]);
  assert.ok(Object.values(BOSSES).every(b => cloverjackMaxHp(4) < b.hp));
  for (const party of [0, 1.5, 5, NaN]) assert.throws(() => cloverjackMaxHp(party), RangeError);
});

test("phase two feints more often and either enrage trigger increases pressure", () => {
  assert.equal(cloverjackOrders(56, 100, 0).phase, 1);
  assert.equal(cloverjackOrders(55, 100, 0).phase, 2);
  assert.equal([0, 1, 2].map(i => cloverjackMove(1, i)).join(), "cut,crosswind,cut");
  assert.equal([0, 1, 2].map(i => cloverjackMove(2, i)).join(), "crosswind,cut,crosswind");
  assert.equal(cloverjackOrders(21, 100, 69.9).enraged, false);
  assert.equal(cloverjackOrders(20, 100, 0).enraged, true);
  const timed = cloverjackOrders(100, 100, 70);
  assert.ok(timed.enraged && timed.damage > 1 && timed.speed > 1);
});

test("only the marked real lane can hit; decoy lanes are harmless", () => {
  const yaw = 0.39;
  const [left, real, right] = CROSSWIND.offsets;
  for (const offset of [left, real, right]) {
    const dx = 2.4 * Math.sin(yaw + offset), dz = 2.4 * Math.cos(yaw + offset);
    assert.equal(inCloverjackLane(dx, dz, yaw, CROSSWIND), offset === real);
  }
  assert.equal(inCloverjackLane(0, -1, 0, CROSSWIND), false);
  assert.equal(inCloverjackLane(0, 4, 0, CROSSWIND), false);
  assert.equal(inCloverjackLane(CROSSWIND.width, 1, 0, CROSSWIND), true);
});

test("only a dodge crossing out of the real lane while staying clear earns the 1.5× punish", () => {
  const dodgeClear = crosswindClear(true, false, true);
  assert.equal(dodgeClear, true);
  assert.equal(crosswindOutcome(false, dodgeClear), "opening");
  assert.equal(crosswindOutcome(true, dodgeClear), "contact");
  assert.equal(crosswindOutcome(false, crosswindClear(false, false, true)), "miss");
  assert.equal(crosswindOutcome(false, crosswindClear(true, false, false)), "miss");
  assert.equal(crosswindClear(true, true, true), false);
  assert.equal(cloverjackDamage(15, true), 23);
  assert.equal(cloverjackDamage(15, false), 15);
  for (const n of [-1, 0, NaN, Infinity]) assert.equal(cloverjackDamage(n, true), 0);
});

test("dodge, block and a timed Meadow Cut parry have distinct results", () => {
  assert.equal(cloverjackDefense(false, false, null).result, "hit");
  assert.equal(cloverjackDefense(true, true, 0.1).multiplier, 0);
  assert.equal(cloverjackDefense(false, false, 0.2).result, "parried");
  assert.equal(cloverjackDefense(false, false, 0.21).result, "blocked");
  assert.equal(cloverjackDefense(true, false, 0.03).result, "blocked");
});

test("the shipped Bloodiron Grunt embeds joint motion for both attack clips", () => {
  const glb = readFileSync(new URL(`../../../../public${CLOVERJACK.model}`, import.meta.url));
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  for (const name of ["Attack", "Special"]) {
    const clip = json.animations.find((a: { name: string }) => a.name === name);
    assert.equal(clip.channels.length, 39);
    const rotation = clip.channels.find((c: { target: { node: number; path: string } }) =>
      json.nodes[c.target.node].name === CLOVERJACK_BONE && c.target.path === "rotation");
    assert.ok(rotation);
    assert.ok(json.accessors[clip.samplers[rotation.sampler].output].count > 2);
  }
});

test("preview requires an explicit loopback opt-in", () => {
  const yes = new URLSearchParams("cloverjackPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.equal(cloverjackPreviewAllowed(host, yes), true);
  for (const host of ["localhost.example.org", "example.org", "0.0.0.0"]) assert.equal(cloverjackPreviewAllowed(host, yes), false);
  for (const query of ["", "cloverjackPreview=0", "cloverjackPreview=true"]) {
    assert.equal(cloverjackPreviewAllowed("localhost", new URLSearchParams(query)), false);
  }
});
