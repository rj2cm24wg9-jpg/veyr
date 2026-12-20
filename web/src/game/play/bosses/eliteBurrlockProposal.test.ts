import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  BURRLOCK, BURRLOCK_ATTACKS, BURRLOCK_OPEN, BURRLOCK_POSE_BONE, BURRLOCK_VICTORY, burrlockDefense, burrlockHitch,
  burrlockInArc, burrlockMaxHp, burrlockMove, burrlockOrders, burrlockPreviewAllowed,
} from "./eliteBurrlockProposal.ts";

test("the Giant Forest proposal scales for 1–4 players without reaching main boss HP", () => {
  assert.equal(BURRLOCK.name, "Burrlock, the Briar Poacher (PROPOSAL)");
  assert.match(BURRLOCK.lore, /Giant Forest/);
  assert.equal(BURRLOCK.arena.zone, "over");
  assert.deepEqual([1, 2, 3, 4].map(burrlockMaxHp), [130, 173, 216, 259]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > burrlockMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => burrlockMaxHp(invalid), RangeError);
  assert.equal(BURRLOCK.trophy.id, "key_elite_burrlock_snare");
  assert.match(BURRLOCK_VICTORY, /Burrlock's Snare \(nothing awarded\)/);
});

test("phase two favors Hitch; both HP and time can enrage without shortening the warning", () => {
  assert.equal(burrlockOrders(59, 100, 54).phase, 1);
  const phase2 = burrlockOrders(58, 100, 54);
  assert.equal(phase2.phase, 2);
  assert.equal(phase2.enraged, false);
  assert.deepEqual([0, 1, 2, 3].map(n => burrlockMove(1, n)), ["jab", "hitch", "rake", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => burrlockMove(2, n)), ["hitch", "rake", "hitch", "jab", "hitch"]);
  for (const orders of [burrlockOrders(20, 100, 0), burrlockOrders(100, 100, 55)]) {
    assert.ok(orders.enraged && orders.recovery < phase2.recovery && orders.damageScale > 1);
  }
});

test("only intercepting the tether with the stump opens the cover stagger", () => {
  const { x, z } = BURRLOCK.cover;
  assert.equal(burrlockHitch(x * 1.6, z * 1.6), "snapped");
  assert.equal(burrlockHitch(x * 0.5, z * 0.5), "connected", "cover beyond the player is not protection");
  assert.equal(burrlockHitch(x, z), "connected", "standing in the stump is not cover");
  assert.equal(burrlockHitch(0, z * 1.6), "connected", "a clear tether beside the stump survives");
  assert.equal(burrlockHitch(-x * 1.6, -z * 1.6), "connected");
  assert.equal(burrlockHitch(0, 0), "connected");
  assert.equal(burrlockHitch(x * 4, z * 4), "out-of-reach", "range escape does not stagger");
  assert.equal(burrlockHitch(NaN, 0), "out-of-reach");
  assert.ok(BURRLOCK_OPEN.seconds > 1 && BURRLOCK_OPEN.multiplier > 1);
});

test("the directional sweeps use distinct angles and validate facing defenses", () => {
  const { jab, rake } = BURRLOCK_ATTACKS;
  assert.equal(burrlockInArc(3.5, 0, Math.PI / 2, jab), true);
  assert.equal(burrlockInArc(4, 0, Math.PI / 2, jab), false);
  assert.equal(burrlockInArc(-3, 0, Math.PI / 2, jab), false);
  assert.equal(burrlockInArc(1.4, 1.8, 0, jab), false);
  assert.equal(burrlockInArc(1.4, 1.8, 0, rake), true);
  assert.deepEqual(burrlockDefense("jab", false, 0.18), { result: "parried", multiplier: 0 });
  assert.deepEqual(burrlockDefense("jab", false, 0.181), { result: "blocked", multiplier: 0.35 });
  assert.equal(burrlockDefense("rake", false, 0).result, "blocked");
  assert.equal(burrlockDefense("hitch", false, 0).result, "hit");
  assert.equal(burrlockDefense("hitch", true, null).result, "dodged");
  for (const invalid of [null, -1, NaN]) assert.equal(burrlockDefense("jab", false, invalid).result, "hit");
});

test("the shipped Gobkit body embeds real Attack and Special keyframes", () => {
  const b = readFileSync(new URL(`../../../../public${BURRLOCK.model}`, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of [BURRLOCK_ATTACKS.jab.clip, BURRLOCK_ATTACKS.hitch.clip]) {
    const clip = gltf.animations.find(animation => animation.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 42);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation" && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
  assert.ok(gltf.animations.find(a => a.name === "Attack")?.channels.some(c => gltf.nodes[c.target.node].name === BURRLOCK_POSE_BONE
    && c.target.path === "rotation"));
});

test("use requires explicit loopback opt-in", () => {
  const enabled = new URLSearchParams("burrlockPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(burrlockPreviewAllowed(host, enabled));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(burrlockPreviewAllowed(host, enabled), false);
  for (const query of ["", "burrlockPreview=0"]) assert.equal(burrlockPreviewAllowed("localhost", new URLSearchParams(query)), false);
});
