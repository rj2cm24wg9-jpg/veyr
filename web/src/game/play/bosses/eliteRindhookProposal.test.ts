import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { CLEAVER_REPLAY, RINDHOOK, RINDHOOK_ATTACKS, RINDHOOK_POSE_BONE, RINDHOOK_VICTORY, cleaverReplayImpact,
  rindhookDefense, rindhookInArc, rindhookMaxHp, rindhookMove, rindhookOrders, rindhookPreviewAllowed,
  stampCleaverReplay, type ReplaySpot } from "./eliteRindhookProposal.ts";

test("Rindhook is an off-lane Burger Land proposal below Stevie and the main bosses at every party size", () => {
  assert.equal(RINDHOOK.arena.zone, "burger");
  for (const label of [RINDHOOK.name, RINDHOOK.lore, RINDHOOK.arena.name]) assert.match(label, /PROPOSAL/);
  const s = BOSSES.stevie, a = RINDHOOK.arena;
  assert.ok(Math.hypot(a.x - s.x, a.z - s.z) > s.reach + a.radius);
  assert.deepEqual([1, 2, 3, 4].map(rindhookMaxHp), [160, 211, 262, 314]);
  assert.ok(Object.values(BOSSES).every(b => b.hp > rindhookMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => rindhookMaxHp(invalid), RangeError);
  assert.equal(RINDHOOK.trophy.id, "key_elite_rindhook_cleaver");
  assert.match(RINDHOOK_VICTORY, /Rindhook's Cleaver \(nothing awarded\)/);
});

test("phase two repeats the signature more often; low HP and the clock separately trigger enrage", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => rindhookMove(1, n)), ["chop", "replay", "sweep", "chop"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => rindhookMove(2, n)), ["replay", "sweep", "replay", "chop", "replay"]);
  assert.deepEqual(rindhookOrders(59, 100, 53.99), { phase: 1, enraged: false, recovery: 1.1, damageScale: 1 });
  assert.equal(rindhookOrders(58, 100, 0).phase, 2);
  for (const orders of [rindhookOrders(21, 100, 0), rindhookOrders(100, 100, 54)]) {
    assert.ok(orders.enraged && orders.recovery < 1.1 && orders.damageScale > 1);
  }
});

test("Cleaver Replay snapshots three exact positions, then strikes those positions in that order", () => {
  const spots: ReplaySpot[] = [];
  const path = [{ x: -3, z: 2 }, { x: 0, z: 2 }, { x: 3, z: 2 }];
  assert.equal(cleaverReplayImpact(spots, 0, path[0]), null);
  assert.equal(stampCleaverReplay(spots, { x: NaN, z: 2 }), false);
  for (const p of path) assert.ok(stampCleaverReplay(spots, p));
  assert.notEqual(spots[0], path[0]);
  assert.deepEqual(spots, path);
  assert.equal(stampCleaverReplay(spots, { x: 20, z: 30 }), false);
  for (const bad of [-1, 3, 1.5, NaN]) assert.equal(cleaverReplayImpact(spots, bad, path[0]), null);
  for (const [i, p] of path.entries()) {
    const next = path[(i + 1) % path.length];
    assert.deepEqual(cleaverReplayImpact(spots, i, p), { spot: p, hit: true });
    assert.deepEqual(cleaverReplayImpact(spots, i, next), { spot: p, hit: false });
    assert.equal(cleaverReplayImpact(spots, i, { x: p.x, z: p.z + CLEAVER_REPLAY.radius + 0.05 })?.hit, false);
  }
});

test("directional tells differ, and timing selects dodge, parry, block, or damage", () => {
  assert.ok(rindhookInArc(0, 3.5, 0, RINDHOOK_ATTACKS.chop));
  assert.equal(rindhookInArc(0, -3, 0, RINDHOOK_ATTACKS.chop), false);
  assert.equal(rindhookInArc(1.4, 1.8, 0, RINDHOOK_ATTACKS.chop), false);
  assert.ok(rindhookInArc(1.4, 1.8, 0, RINDHOOK_ATTACKS.sweep));
  assert.equal(rindhookDefense("chop", false, 0.19).result, "parried");
  assert.equal(rindhookDefense("chop", false, 0.191).result, "blocked");
  assert.equal(rindhookDefense("sweep", false, 0).result, "blocked");
  assert.equal(rindhookDefense("replay", false, 0).result, "hit");
  assert.equal(rindhookDefense("replay", true, null).result, "dodged");
  for (const invalid of [null, -1, NaN]) assert.equal(rindhookDefense("chop", false, invalid).result, "hit");
});

test("the shipped butcher embeds Attack and Special with changing joint rotations", () => {
  const b = readFileSync(new URL(`../../../../public${RINDHOOK.model}`, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of ["Attack", "Special"]) {
    const clip = gltf.animations.find(a => a.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 42);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation" && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
  assert.ok(gltf.animations.find(a => a.name === "Attack")?.channels.some(c => gltf.nodes[c.target.node].name === RINDHOOK_POSE_BONE
    && c.target.path === "rotation"));
});

test("the preview is opt-in on loopback only", () => {
  const on = new URLSearchParams("rindhookPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(rindhookPreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(rindhookPreviewAllowed(host, on), false);
  for (const off of ["", "rindhookPreview=0"]) assert.equal(rindhookPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
