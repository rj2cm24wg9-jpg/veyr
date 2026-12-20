import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { REVERSING_CURRENT, SLUICEBACK, SLUICEBACK_ATTACKS, SLUICEBACK_POSE_BONE, SLUICEBACK_VICTORY,
  sluicebackDefense, sluicebackDrift, sluicebackDry, sluicebackInArc, sluicebackMaxHp, sluicebackMove,
  sluicebackOrders, sluicebackPreviewAllowed } from "./eliteSluicebackProposal.ts";

test("the southern Dark Mire proposal scales for 1–4 players below main bosses", () => {
  assert.equal(SLUICEBACK.arena.zone, "mire");
  for (const text of [SLUICEBACK.name, SLUICEBACK.lore, SLUICEBACK.arena.name]) assert.match(text, /PROPOSAL/);
  assert.ok(SLUICEBACK.arena.z < -80);
  assert.deepEqual([1, 2, 3, 4].map(sluicebackMaxHp), [172, 229, 286, 342]);
  assert.ok(Object.values(BOSSES).every(b => b.hp > sluicebackMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => sluicebackMaxHp(invalid), RangeError);
  assert.equal(SLUICEBACK.trophy.id, "key_elite_sluiceback_sluicekey");
  assert.match(SLUICEBACK_VICTORY, /Sluiceback's Sluice Key \(nothing awarded\)/);
});

test("phase two repeats the current and both the clock and low HP cause enrage", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => sluicebackMove(1, n)), ["jab", "current", "sweep", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => sluicebackMove(2, n)), ["current", "sweep", "current", "jab", "current"]);
  assert.equal(sluicebackOrders(59, 100, 55.99).phase, 1);
  assert.equal(sluicebackOrders(58, 100, 0).phase, 2);
  assert.equal(sluicebackOrders(58, 100, 0).enraged, false);
  for (const order of [sluicebackOrders(21, 100, 0), sluicebackOrders(100, 100, 56)]) {
    assert.ok(order.enraged && order.recovery < 1.16 && order.damageScale > 1);
  }
});

test("the current pulls inward, reverses outward, and stops at the centre or edge", () => {
  const pull = sluicebackDrift(2, 3, "pull", 0.1);
  const push = sluicebackDrift(2, 3, "push", 0.1);
  assert.ok(2 * pull.x + 3 * pull.z < 0);
  assert.ok(2 * push.x + 3 * push.z > 0);
  assert.ok(Math.abs(pull.x * 3 - pull.z * 2) < 1e-10);
  assert.equal(sluicebackDrift(0.05, 0, "pull", 1).x, -0.05);
  assert.equal(sluicebackDrift(SLUICEBACK.arena.radius, 0, "push", 1).x, 0);
});

test("dry footing anchors both beats; warnings, invalid and out-of-field positions do not drift", () => {
  const f = SLUICEBACK.footing;
  assert.ok(sluicebackDry(f.x, f.z));
  assert.equal(sluicebackDry(f.x, f.z + f.radius + 0.01), false);
  const still = { x: 0, z: 0 };
  for (const beat of ["pull", "push"] as const) {
    assert.deepEqual(sluicebackDrift(f.x, f.z, beat, 0.3), still);
    assert.deepEqual(sluicebackDrift(0, 0, beat, 0.3), still);
    assert.deepEqual(sluicebackDrift(20, 0, beat, 0.3), still);
    assert.deepEqual(sluicebackDrift(NaN, 0, beat, 0.3), still);
    assert.deepEqual(sluicebackDrift(1, 0, beat, NaN), still);
  }
  assert.deepEqual(sluicebackDrift(2, 3, null, 0.3), still);
  assert.ok(REVERSING_CURRENT.opening.multiplier > 1 && REVERSING_CURRENT.opening.seconds > 1);
});

test("directional dodge, block and timed jab parry are separate responses", () => {
  assert.ok(sluicebackInArc(0, 3.5, 0, SLUICEBACK_ATTACKS.jab));
  assert.equal(sluicebackInArc(0, -3.5, 0, SLUICEBACK_ATTACKS.jab), false);
  assert.equal(sluicebackInArc(1.5, 1.8, 0, SLUICEBACK_ATTACKS.jab), false);
  assert.ok(sluicebackInArc(1.5, 1.8, 0, SLUICEBACK_ATTACKS.sweep));
  assert.equal(sluicebackDefense("jab", true, null).result, "dodged");
  assert.equal(sluicebackDefense("jab", false, 0.19).result, "parried");
  assert.equal(sluicebackDefense("jab", false, 0.191).result, "blocked");
  assert.equal(sluicebackDefense("sweep", false, 0).result, "blocked");
  for (const bad of [null, NaN, -1]) assert.equal(sluicebackDefense("jab", false, bad).result, "hit");
});

test("the shipped Stitched Brute embeds Attack and Special with animated rotations", () => {
  const b = readFileSync(new URL(`../../../../public${SLUICEBACK.model}`, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of ["Attack", "Special"]) {
    const clip = gltf.animations.find(a => a.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 42);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation"
      && gltf.nodes[target.node].name === SLUICEBACK_POSE_BONE && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
});

test("only loopback hosts with explicit opt-in expose the proposal", () => {
  const on = new URLSearchParams("sluicebackPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(sluicebackPreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(sluicebackPreviewAllowed(host, on), false);
  for (const off of ["", "sluicebackPreview=0"]) assert.equal(sluicebackPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
