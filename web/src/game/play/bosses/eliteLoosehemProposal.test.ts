import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  FALSE_HEM, LOOSEHEM, LOOSEHEM_ATTACKS, LOOSEHEM_POSE_BONE, LOOSEHEM_VICTORY, loosehemCastSlots,
  loosehemDefense, loosehemInArc, loosehemMaxHp, loosehemMeleeTarget, loosehemMove, loosehemOrders,
  loosehemPreviewAllowed, loosehemStrike, type LoosehemTarget,
} from "./eliteLoosehemProposal.ts";

test("the painted hall proposal is outside Cookie's arena and scales below main bosses", () => {
  assert.equal(LOOSEHEM.arena.zone, "castle");
  assert.ok(Math.hypot(LOOSEHEM.arena.x - BOSSES.cookie.x, LOOSEHEM.arena.z - BOSSES.cookie.z)
    > LOOSEHEM.arena.radius + BOSSES.cookie.r);
  for (const name of [LOOSEHEM.name, LOOSEHEM.lore, LOOSEHEM.arena.name]) assert.match(name, /PROPOSAL/);
  assert.deepEqual([1, 2, 3, 4].map(loosehemMaxHp), [112, 150, 188, 226]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > loosehemMaxHp(4)));
  for (const bad of [0, 5, 1.5, NaN]) assert.throws(() => loosehemMaxHp(bad), RangeError);
  assert.equal(LOOSEHEM.trophy.id, "key_elite_loosehem_bobbin");
  assert.match(LOOSEHEM_VICTORY, /Loosehem's Bobbin \(nothing awarded\)/);
});

test("the second phase repeats False Hem and enrage can come from time or low HP", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => loosehemMove(1, n)), ["jab", "hem", "sweep", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => loosehemMove(2, n)), ["hem", "sweep", "hem", "jab", "hem"]);
  assert.equal(loosehemOrders(57, 100, 53.99).phase, 1);
  assert.equal(loosehemOrders(56, 100, 0).phase, 2);
  assert.equal(loosehemOrders(56, 100, 0).enraged, false);
  for (const order of [loosehemOrders(20, 100, 0), loosehemOrders(100, 100, 54)]) {
    assert.ok(order.enraged && order.recovery < 1.12 && order.damageScale > 1);
  }
});

test("False Hem cycles the real target through three places, with exactly two distinct doubles", () => {
  assert.deepEqual([0, 1, 2, 3].map(i => loosehemCastSlots(i).real), [0, 2, 1, 0]);
  for (let i = 0; i < 3; i++) {
    const { real, doubles } = loosehemCastSlots(i);
    assert.deepEqual([real, ...doubles].sort(), [0, 1, 2]);
    for (const slot of FALSE_HEM.slots) assert.ok(Math.hypot(slot.x, slot.z) < LOOSEHEM.arena.radius);
  }
});

test("melee chooses the nearest target in range and facing; no position or target means no hit", () => {
  const real: LoosehemTarget = { x: 0, z: 2.2, slot: 1, real: true };
  const decoy: LoosehemTarget = { x: 0, z: 1.2, slot: 0, real: false };
  const targets = [real, decoy];
  assert.equal(loosehemMeleeTarget(targets, 0, 0, 0, 3, 0.6), decoy);
  assert.equal(loosehemMeleeTarget(targets, 0, 1.5, 0, 3, 0.6), real);
  assert.equal(loosehemMeleeTarget(targets, 0, 0, Math.PI, 3, 0.6), undefined);
  assert.equal(loosehemMeleeTarget(targets, 0, 0, 0, 1, 0.6), undefined);
  assert.equal(loosehemMeleeTarget(targets, 0, NaN, 0, 3, 0.6), undefined);
  assert.equal(loosehemMeleeTarget([], 0, 0, 0, 3, 0.6), undefined);
});

test("a decoy fizzles harmlessly; only the real cast interrupts, and only the opening grants 1.5×", () => {
  const real: LoosehemTarget = { x: 0, z: 0, slot: 1, real: true };
  assert.deepEqual(loosehemStrike({ ...real, real: false }, "cast", 15), { result: "fizzle", damage: 0 });
  assert.deepEqual(loosehemStrike(real, "cast", 15), { result: "interrupt", damage: 15 });
  assert.deepEqual(loosehemStrike(real, "open", 24), { result: "hit", damage: 36 });
  assert.deepEqual(loosehemStrike(real, "other", 24), { result: "hit", damage: 24 });
  for (const damage of [0, -1, Infinity, NaN]) assert.equal(loosehemStrike(real, "cast", damage).result, "miss");
  assert.equal(loosehemStrike(undefined, "cast", 15).result, "miss");
});

test("directional tells resolve separately from dodge, block and the short jab parry", () => {
  assert.ok(loosehemInArc(0, 3.4, 0, LOOSEHEM_ATTACKS.jab));
  assert.equal(loosehemInArc(0, -2, 0, LOOSEHEM_ATTACKS.jab), false);
  assert.equal(loosehemInArc(1.5, 1.8, 0, LOOSEHEM_ATTACKS.jab), false);
  assert.ok(loosehemInArc(1.5, 1.8, 0, LOOSEHEM_ATTACKS.sweep));
  assert.equal(loosehemDefense("hem", true, null).result, "dodged");
  assert.equal(loosehemDefense("jab", false, 0.19).result, "parried");
  assert.equal(loosehemDefense("jab", false, 0.191).result, "blocked");
  assert.equal(loosehemDefense("sweep", false, 0).result, "blocked");
  for (const bad of [null, NaN, -1]) assert.equal(loosehemDefense("jab", false, bad).result, "hit");
});

test("the shipped Sheet Ghost embeds animated Attack and Special clips", () => {
  const bytes = readFileSync(new URL(`../../../../public${LOOSEHEM.model}`, import.meta.url));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[];
    accessors: { count: number }[];
    animations: { name: string; samplers: { input: number }[]; channels: { sampler: number; target: { node: number; path: string } }[] }[];
  };
  for (const name of ["Attack", "Special"]) {
    const clip = gltf.animations.find(a => a.name === name);
    assert.ok(clip, name);
    assert.equal(clip.channels.length, 42);
    assert.ok(clip.channels.some(({ sampler, target }) => target.path === "rotation"
      && gltf.nodes[target.node].name === LOOSEHEM_POSE_BONE && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
});

test("the preview is disabled without explicit loopback opt-in", () => {
  const on = new URLSearchParams("loosehemPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(loosehemPreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(loosehemPreviewAllowed(host, on), false);
  for (const off of ["", "loosehemPreview=0"]) assert.equal(loosehemPreviewAllowed("localhost", new URLSearchParams(off)), false);
});
