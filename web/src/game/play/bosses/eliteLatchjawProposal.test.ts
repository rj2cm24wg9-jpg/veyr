import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  LATCHJAW, LATCHJAW_ATTACKS, LATCHJAW_OPEN, LATCHJAW_POSE_BONE, LATCHJAW_VICTORY,
  latchjawDefense, latchjawInArc, latchjawMaxHp, latchjawMove, latchjawOrders, latchjawPreviewAllowed,
  latchjawSlamOnPlate, latchjawSlamResult, latchjawSlamTarget,
} from "./eliteLatchjawProposal.ts";

test("the optional Black Keep proposal scales for 1–4 players below main bosses", () => {
  assert.equal(LATCHJAW.arena.zone, "keep");
  for (const label of [LATCHJAW.name, LATCHJAW.lore, LATCHJAW.arena.name]) assert.match(label, /PROPOSAL/);
  assert.deepEqual([1, 2, 3, 4].map(latchjawMaxHp), [165, 221, 277, 333]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > latchjawMaxHp(4)));
  for (const n of [0, 5, 1.5, NaN]) assert.throws(() => latchjawMaxHp(n), RangeError);
  assert.equal(LATCHJAW.trophy.id, "key_elite_latchjaw_shackle");
  assert.match(LATCHJAW_VICTORY, /Latchjaw's Shackle \(nothing awarded\)/);
});

test("phase two prefers slams; elapsed time and low HP each trigger enrage", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => latchjawMove(1, n)), ["jab", "slam", "sweep", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => latchjawMove(2, n)), ["slam", "sweep", "slam", "jab", "slam"]);
  assert.equal(latchjawOrders(58, 100, 54.9).phase, 1);
  const phase2 = latchjawOrders(57, 100, 54.9);
  assert.equal(phase2.phase, 2);
  assert.equal(phase2.enraged, false);
  for (const orders of [latchjawOrders(20, 100, 0), latchjawOrders(100, 100, 55)]) {
    assert.ok(orders.enraged && orders.recovery < phase2.recovery && orders.damageScale > 1);
  }
});

test("only a slam locked over the plate with the player outside its impact jams", () => {
  const p = LATCHJAW.plate;
  const target = latchjawSlamTarget(p.x, p.z);
  assert.deepEqual(target, { x: p.x, z: p.z });
  assert.ok(latchjawSlamOnPlate(target!));
  assert.equal(latchjawSlamResult(target, { x: p.x, z: p.z - 2 }), "jammed");
  assert.equal(latchjawSlamResult(target, { x: p.x + 1.15, z: p.z }), "hit");
  assert.equal(latchjawSlamResult({ x: p.x, z: p.z - 1 }, { x: p.x, z: p.z + 2 }), "miss");
  assert.equal(latchjawSlamResult(null, p), "miss");
  assert.equal(latchjawSlamResult(target, { x: NaN, z: 0 }), "miss");
  assert.equal(latchjawSlamTarget(NaN, 0), null);
  assert.deepEqual(latchjawSlamTarget(10, 0), { x: LATCHJAW_ATTACKS.slam.reach, z: 0 });
  assert.ok(LATCHJAW_ATTACKS.slam.tell - LATCHJAW_ATTACKS.slam.aim > 0.9);
  assert.ok(LATCHJAW_OPEN.seconds >= 1.5 && LATCHJAW_OPEN.multiplier > 1);
});

test("directional strikes differ and defense is timed", () => {
  assert.ok(latchjawInArc(0, 3.5, 0, LATCHJAW_ATTACKS.jab));
  assert.equal(latchjawInArc(0, -3.5, 0, LATCHJAW_ATTACKS.jab), false);
  assert.equal(latchjawInArc(1.4, 1.8, 0, LATCHJAW_ATTACKS.jab), false);
  assert.ok(latchjawInArc(1.4, 1.8, 0, LATCHJAW_ATTACKS.sweep));
  assert.equal(latchjawDefense("jab", false, 0.19).result, "parried");
  assert.equal(latchjawDefense("jab", false, 0.191).result, "blocked");
  assert.equal(latchjawDefense("sweep", false, 0).result, "blocked");
  assert.equal(latchjawDefense("slam", false, 0).result, "hit");
  assert.equal(latchjawDefense("slam", true, null).result, "dodged");
  for (const invalid of [null, -1, NaN]) assert.equal(latchjawDefense("jab", false, invalid).result, "hit");
});

test("the shipped mummy embeds non-Idle Attack and Special clips", () => {
  const b = readFileSync(new URL(`../../../../public${LATCHJAW.model}`, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of ["Attack", "Special"]) {
    const clip = gltf.animations.find(animation => animation.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 42);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation" && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
  assert.ok(gltf.animations.find(a => a.name === "Attack")?.channels.some(c => gltf.nodes[c.target.node].name === LATCHJAW_POSE_BONE
    && c.target.path === "rotation"));
});

test("preview requires explicit loopback opt-in", () => {
  const query = new URLSearchParams("latchjawPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(latchjawPreviewAllowed(host, query));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(latchjawPreviewAllowed(host, query), false);
  for (const off of ["", "latchjawPreview=0"]) assert.equal(latchjawPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
