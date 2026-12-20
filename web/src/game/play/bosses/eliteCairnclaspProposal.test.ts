import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  BRAKE_PLATE, CAIRNCLASP, CAIRNCLASP_BONE, CAIRNCLASP_VICTORY, HAULER_CUT, WINCH_PULL,
  cairnclaspDamage, cairnclaspDefense, cairnclaspInLane, cairnclaspMaxHp, cairnclaspMove, cairnclaspOnPlate,
  cairnclaspOrders, cairnclaspPreviewAllowed,
} from "./eliteCairnclaspProposal.ts";

test("the proposal is off the Ash Road and outside main and Wasteland tower arenas", () => {
  const { x, z, radius, zone } = CAIRNCLASP.arena;
  assert.match(CAIRNCLASP.name, /\(PROPOSAL\)$/);
  assert.match(CAIRNCLASP.lore, /^PROPOSAL:/);
  assert.match(CAIRNCLASP.arena.name, /Southeastern Undead Wasteland/);
  assert.equal(zone, "waste");
  assert.ok(x - radius > 14 && z + radius < -100);
  for (const [tx, tz] of [[100, -76], [-100, 76], [96, 102]]) {
    assert.ok(Math.hypot(x - tx, z - tz) > radius + 26);
  }
  assert.ok(Object.values(BOSSES).every(b => b.name !== CAIRNCLASP.name
    && (b.zone !== zone || Math.hypot(b.x - x, b.z - z) > b.r + radius)));
  assert.equal(CAIRNCLASP.trophy.id, "key_elite_cairnclasp_chock");
  assert.match(CAIRNCLASP_VICTORY, /nothing awarded/);
});

test("each supported party size scales below main bosses; invalid sizes are rejected", () => {
  assert.deepEqual([1, 2, 3, 4].map(cairnclaspMaxHp), [172, 227, 282, 337]);
  assert.ok(Object.values(BOSSES).every(b => cairnclaspMaxHp(4) < b.hp));
  for (const party of [0, 1.5, 5, NaN]) assert.throws(() => cairnclaspMaxHp(party), RangeError);
});

test("phase two uses more pulls and both enrage triggers increase pressure", () => {
  assert.equal(cairnclaspOrders(56, 100, 0).phase, 1);
  assert.equal(cairnclaspOrders(55, 100, 0).phase, 2);
  assert.deepEqual([0, 1, 2].map(i => cairnclaspMove(1, i)), ["cut", "pull", "cut"]);
  assert.deepEqual([0, 1, 2].map(i => cairnclaspMove(2, i)), ["pull", "cut", "pull"]);
  assert.equal(cairnclaspOrders(21, 100, 74.9).enraged, false);
  const low = cairnclaspOrders(20, 100, 0), timed = cairnclaspOrders(100, 100, 75);
  assert.ok(low.enraged && timed.enraged && timed.speed > 1 && timed.damage > 1);
});

test("the lane excludes flanks, rear and out-of-range targets and the plate has defined edges", () => {
  assert.equal(cairnclaspInLane(2, 0, Math.PI / 2, WINCH_PULL), true);
  assert.equal(cairnclaspInLane(2, 1, Math.PI / 2, WINCH_PULL), false);
  assert.equal(cairnclaspInLane(-0.1, 0, Math.PI / 2, WINCH_PULL), false);
  assert.equal(cairnclaspInLane(5, 0, Math.PI / 2, WINCH_PULL), false);
  assert.equal(cairnclaspOnPlate(BRAKE_PLATE.half, BRAKE_PLATE.z), true);
  assert.equal(cairnclaspOnPlate(BRAKE_PLATE.half + 0.01, BRAKE_PLATE.z), false);
});

test("only a facing block on the plate during a live pull jams the winch", () => {
  assert.deepEqual(cairnclaspDefense("pull", true, false, 0.9, true), { result: "jammed", multiplier: 0 });
  assert.equal(cairnclaspDefense("pull", true, false, 0.9, false).result, "blocked");
  assert.equal(cairnclaspDefense("pull", true, false, null, true).result, "hit");
  assert.equal(cairnclaspDefense("pull", true, true, 0.9, true).result, "dodge");
  assert.equal(cairnclaspDefense("pull", false, false, 0.9, true).result, "miss");
  assert.equal(cairnclaspDamage(15, true), 23);
  assert.equal(cairnclaspDamage(15, false), 15);
  for (const n of [0, -1, NaN, Infinity]) assert.equal(cairnclaspDamage(n, true), 0);
});

test("the cut can be parried, guarded or dodged without activating the plate", () => {
  assert.equal(cairnclaspDefense("cut", true, false, HAULER_CUT.parry, true).result, "parried");
  assert.equal(cairnclaspDefense("cut", true, false, HAULER_CUT.parry + 0.01, true).result, "blocked");
  assert.equal(cairnclaspDefense("cut", true, true, null, true).result, "dodge");
});

test("both shipped attack clips animate the inspected Juggernaut joint", () => {
  const glb = readFileSync(new URL(`../../../../public${CAIRNCLASP.model}`, import.meta.url));
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  for (const name of ["Attack", "Special"]) {
    const clip = json.animations.find((a: { name: string }) => a.name === name);
    assert.equal(clip.channels.length, 39);
    const rotation = clip.channels.find((c: { target: { node: number; path: string } }) =>
      json.nodes[c.target.node].name === CAIRNCLASP_BONE && c.target.path === "rotation");
    assert.ok(rotation);
    assert.ok(json.accessors[clip.samplers[rotation.sampler].output].count > 2);
  }
});

test("the preview requires an explicit loopback opt-in", () => {
  const yes = new URLSearchParams("cairnclaspPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.equal(cairnclaspPreviewAllowed(host, yes), true);
  for (const host of ["localhost.example.org", "example.org", "0.0.0.0"]) assert.equal(cairnclaspPreviewAllowed(host, yes), false);
  for (const query of ["", "cairnclaspPreview=0", "cairnclaspPreview=true"]) {
    assert.equal(cairnclaspPreviewAllowed("localhost", new URLSearchParams(query)), false);
  }
});
