import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  RATCHETUSK, RATCHETUSK_ATTACKS, RATCHETUSK_POSE_BONE, RATCHETUSK_VICTORY,
  ratchetuskDamage, ratchetuskDefense, ratchetuskInArc, ratchetuskJammed, ratchetuskMaxHp, ratchetuskMove,
  ratchetuskOrders, ratchetuskPreviewAllowed,
} from "./eliteRatchetuskProposal.ts";

test("Ratchetusk is an optional eastern outcrop proposal below main-boss health", () => {
  assert.deepEqual([RATCHETUSK.arena.zone, RATCHETUSK.arena.x, RATCHETUSK.arena.z], ["hunt", 93, 65]);
  for (const value of [RATCHETUSK.name, RATCHETUSK.lore, RATCHETUSK.arena.name]) assert.match(value, /PROPOSAL/);
  assert.deepEqual([1, 2, 3, 4].map(ratchetuskMaxHp), [154, 205, 256, 306]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > ratchetuskMaxHp(4)));
  for (const bad of [0, 5, 1.5, NaN]) assert.throws(() => ratchetuskMaxHp(bad), RangeError);
  assert.equal(RATCHETUSK.trophy.id, "key_elite_ratchetusk_ratchet");
  assert.match(RATCHETUSK_VICTORY, /Ratchetusk's Ratchet \(nothing awarded\)/);
});

test("phase two brings Ratchet Reset forward and enrage is timed or low HP", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => ratchetuskMove(1, n)), ["jab", "chain1", "sweep", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => ratchetuskMove(2, n)), ["chain1", "sweep", "chain1", "jab", "chain1"]);
  assert.equal(ratchetuskOrders(59, 100, 55.9).phase, 1);
  assert.equal(ratchetuskOrders(58, 100, 55.9).phase, 2);
  const normal = ratchetuskOrders(23, 100, 55.9);
  assert.equal(normal.enraged, false);
  for (const order of [ratchetuskOrders(22, 100, 0), ratchetuskOrders(100, 100, 56)]) {
    assert.ok(order.enraged && order.recovery < normal.recovery && order.damageScale > normal.damageScale);
  }
});

test("only two blocked chain beats jam the ratchet; only an open window grants the melee bonus", () => {
  const first = ratchetuskDefense("chain1", false, 0);
  const second = ratchetuskDefense("chain2", false, 1);
  assert.equal(first.result, "blocked");
  assert.equal(second.result, "blocked");
  assert.ok(first.multiplier < 1 && second.multiplier < 1);
  assert.ok(ratchetuskJammed(first.result, second.result));
  for (const miss of ["dodged", "miss", "parried", "hit"] as const) {
    assert.equal(ratchetuskJammed(miss, second.result), false);
    assert.equal(ratchetuskJammed(first.result, miss), false);
  }
  assert.equal(ratchetuskJammed(null, second.result), false);
  assert.equal(ratchetuskDamage(15, true), 23);
  assert.equal(ratchetuskDamage(24, true), 36);
  assert.equal(ratchetuskDamage(15, false), 15);
  for (const bad of [0, -1, NaN, Infinity]) assert.equal(ratchetuskDamage(bad, true), 0);
});

test("directional tells respect range and angle, and defenses have distinct windows", () => {
  const chain = RATCHETUSK_ATTACKS.chain1;
  assert.ok(ratchetuskInArc(0, 4.5, 0, chain));
  assert.ok(ratchetuskInArc(0, -3, -Math.PI, chain));
  assert.equal(ratchetuskInArc(0, 4.51, 0, chain), false);
  assert.equal(ratchetuskInArc(3, 0, 0, chain), false);
  assert.equal(ratchetuskDefense("chain1", true, null).result, "dodged");
  assert.equal(ratchetuskDefense("chain2", true, 1).result, "dodged");
  assert.equal(ratchetuskDefense("jab", false, 0.2).result, "parried");
  assert.equal(ratchetuskDefense("jab", false, 0.201).result, "blocked");
  for (const bad of [null, NaN, -1]) assert.equal(ratchetuskDefense("jab", false, bad).result, "hit");
});

test("the shipped Orc Chain Brute has animated Attack and Special clips", () => {
  const bytes = readFileSync(new URL(`../../../../public${RATCHETUSK.model}`, import.meta.url));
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
      && gltf.nodes[target.node].name === RATCHETUSK_POSE_BONE && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
});

test("Ratchetusk needs explicit loopback opt-in", () => {
  const on = new URLSearchParams("ratchetuskPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(ratchetuskPreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(ratchetuskPreviewAllowed(host, on), false);
  for (const off of ["", "ratchetuskPreview=0"]) assert.equal(ratchetuskPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
