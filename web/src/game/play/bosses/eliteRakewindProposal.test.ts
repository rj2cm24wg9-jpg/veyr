import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  RAKEWIND, RAKEWIND_ATTACKS, RAKEWIND_POSE_BONE, RAKEWIND_VICTORY, WINDMILL_TURN,
  rakewindDamage, rakewindDefense, rakewindInArc, rakewindInTurn, rakewindLaneYaw, rakewindMaxHp,
  rakewindMove, rakewindOrders, rakewindPreviewAllowed, rakewindTurnYaw,
} from "./eliteRakewindProposal.ts";

test("Rakewind is an optional Millcross proposal tuned below main bosses", () => {
  const { zone, x, z } = RAKEWIND.arena;
  assert.equal(zone, "kingdom");
  assert.ok(x > -96 && z < -60 && Math.hypot(x + 96, z + 60) < 30);
  for (const value of [RAKEWIND.name, RAKEWIND.lore, RAKEWIND.arena.name]) assert.match(value, /PROPOSAL/);
  assert.deepEqual([1, 2, 3, 4].map(rakewindMaxHp), [158, 207, 256, 305]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > rakewindMaxHp(4)));
  for (const bad of [0, 5, 1.5, NaN]) assert.throws(() => rakewindMaxHp(bad), RangeError);
  assert.equal(RAKEWIND.trophy.id, "key_elite_rakewind_vane");
  assert.match(RAKEWIND_VICTORY, /Rakewind's Vane \(nothing awarded\)/);
});

test("phase two rotates faster and casts more Turns; enrage is timed or low HP", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => rakewindMove(1, n)), ["thrust", "turn", "hook", "thrust"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => rakewindMove(2, n)), ["turn", "hook", "turn", "thrust", "turn"]);
  const p1 = rakewindOrders(57, 100, 55.9);
  const p2 = rakewindOrders(56, 100, 55.9);
  assert.equal(p1.phase, 1);
  assert.equal(p2.phase, 2);
  assert.ok(p2.turnSpeed > p1.turnSpeed);
  assert.equal(rakewindOrders(23, 100, 55.9).enraged, false);
  for (const order of [rakewindOrders(22, 100, 0), rakewindOrders(100, 100, 56)]) {
    assert.ok(order.enraged && order.recovery < p2.recovery && order.damageScale > p2.damageScale && order.turnSpeed > p2.turnSpeed);
  }
});

test("Windmill Turn has exactly three radial lanes and three continuous rotating safe gaps", () => {
  const hits = (heading: number, yaw: number, r = 3) => rakewindInTurn(Math.sin(heading) * r, Math.cos(heading) * r, yaw);
  assert.equal(WINDMILL_TURN.lanes, 3);
  const period = Math.PI * 2 / WINDMILL_TURN.lanes;
  const yaw = -Math.PI - 0.3;
  for (let lane = 0; lane < WINDMILL_TURN.lanes; lane++) {
    const center = rakewindLaneYaw(yaw, lane);
    assert.ok(hits(center, yaw));
    assert.ok(hits(center + WINDMILL_TURN.angle - 0.01, yaw));
    assert.equal(hits(center + WINDMILL_TURN.angle + 0.01, yaw), false);
    assert.equal(hits(center + period / 2, yaw), false);
  }
  assert.equal(hits(yaw, yaw, WINDMILL_TURN.reach + 0.01), false);
  assert.equal(rakewindInTurn(0, 0, yaw), true);
  const speed = rakewindOrders(100, 100, 0).turnSpeed;
  const gap = yaw + period / 2;
  const rotated = rakewindTurnYaw(yaw, period / 2 / speed, speed);
  assert.equal(hits(gap, yaw), false);
  assert.equal(hits(gap, rotated), true);
  assert.equal(hits(rotated + period / 2, rotated), false);
});

test("directional melee, block, dodge, parry and opening damage have separate rules", () => {
  const thrust = RAKEWIND_ATTACKS.thrust;
  assert.ok(rakewindInArc(0, thrust.reach, 0, thrust));
  assert.equal(rakewindInArc(0, thrust.reach + 0.01, 0, thrust), false);
  assert.equal(rakewindInArc(2, 0, 0, thrust), false);
  assert.deepEqual(rakewindDefense("thrust", false, 0.2), { result: "parried", multiplier: 0 });
  assert.deepEqual(rakewindDefense("thrust", false, 0.201), { result: "blocked", multiplier: 0.25 });
  assert.deepEqual(rakewindDefense("turn", false, 0.1), { result: "blocked", multiplier: 0.25 });
  assert.deepEqual(rakewindDefense("turn", true, null), { result: "dodged", multiplier: 0 });
  for (const bad of [null, NaN, -1]) assert.equal(rakewindDefense("turn", false, bad).result, "hit");
  assert.equal(rakewindDamage(15, false), 15);
  assert.equal(rakewindDamage(15, true), 23);
  assert.equal(rakewindDamage(24, true), 36);
  for (const bad of [0, -1, NaN, Infinity]) assert.equal(rakewindDamage(bad, true), 0);
});

test("the shipped Halberdier has animated Attack and Special clips", () => {
  const bytes = readFileSync(new URL(`../../../../public${RAKEWIND.model}`, import.meta.url));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of ["Attack", "Special"]) {
    const clip = gltf.animations.find(a => a.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 39);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation"
      && gltf.nodes[target.node].name === RAKEWIND_POSE_BONE && gltf.accessors[clip.samplers[sampler].input].count > 5));
  }
});

test("Rakewind needs an explicit loopback opt-in", () => {
  const on = new URLSearchParams("rakewindPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(rakewindPreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(rakewindPreviewAllowed(host, on), false);
  for (const off of ["", "rakewindPreview=0"]) assert.equal(rakewindPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
