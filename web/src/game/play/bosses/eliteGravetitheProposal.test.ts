import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  GRAVETITHE, GRAVETITHE_ATTACKS, GRAVETITHE_POSE_BONE, GRAVETITHE_VICTORY, RETURNED_TITHE,
  gravetitheContact, gravetitheDamage, gravetitheDefense, gravetitheInArc, gravetitheMaxHp,
  gravetitheMove, gravetitheOrders, gravetithePreviewAllowed,
} from "./eliteGravetitheProposal.ts";

test("Gravetithe is a southern Village of the Unburied proposal tuned below main bosses", () => {
  assert.deepEqual([GRAVETITHE.arena.zone, GRAVETITHE.arena.x, GRAVETITHE.arena.z], ["waste", -73, -60]);
  for (const value of [GRAVETITHE.name, GRAVETITHE.lore, GRAVETITHE.arena.name]) assert.match(value, /PROPOSAL/);
  assert.deepEqual([1, 2, 3, 4].map(gravetitheMaxHp), [180, 241, 302, 364]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > gravetitheMaxHp(4)));
  for (const bad of [0, 5, 1.5, NaN]) assert.throws(() => gravetitheMaxHp(bad), RangeError);
  assert.equal(GRAVETITHE.trophy.id, "key_elite_gravetithe_censer");
  assert.match(GRAVETITHE_VICTORY, /Gravetithe's Censer \(nothing awarded\)/);
});

test("phase two increases Returned Tithe frequency and enrage is timed or low HP", () => {
  assert.deepEqual([0, 1, 2, 3].map(n => gravetitheMove(1, n)), ["jab", "tithe", "sweep", "jab"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => gravetitheMove(2, n)), ["tithe", "sweep", "tithe", "jab", "tithe"]);
  assert.equal(gravetitheOrders(58, 100, 57.9).phase, 1);
  assert.equal(gravetitheOrders(57, 100, 57.9).phase, 2);
  const normal = gravetitheOrders(23, 100, 57.9);
  assert.equal(normal.enraged, false);
  for (const order of [gravetitheOrders(22, 100, 0), gravetitheOrders(100, 100, 58)]) {
    assert.ok(order.enraged && order.recovery < normal.recovery && order.damageScale > normal.damageScale);
  }
});

test("Returned Tithe detects swept contact only along the launched path", () => {
  const r = RETURNED_TITHE.radius;
  assert.equal(gravetitheContact(0, 5, 0, 1, 8), 5 - r);
  assert.equal(gravetitheContact(0, 5, 0, 5, 8), 5);
  assert.equal(gravetitheContact(5, 0, Math.PI / 2, 1, 8), 5 - r);
  assert.equal(gravetitheContact(r, 5, 0, 1, 8), 5);
  assert.equal(gravetitheContact(r + 0.01, 5, 0, 1, 8), null);
  assert.equal(gravetitheContact(0, 5, 0, 1, 4), null);
  assert.equal(gravetitheContact(0, 5, 0, 6, 8), null);
  assert.equal(gravetitheContact(0, 5, 0, 8, 1), null);
});

test("a timed guard reflects the ash, while holding block or dodging does not", () => {
  assert.deepEqual(gravetitheDefense("tithe", false, 0.22), { result: "reflected", multiplier: 0 });
  assert.deepEqual(gravetitheDefense("tithe", false, 0.221), { result: "blocked", multiplier: 0.25 });
  assert.deepEqual(gravetitheDefense("tithe", true, 0.1), { result: "dodged", multiplier: 0 });
  assert.equal(gravetitheDefense("jab", false, 0.18).result, "parried");
  assert.equal(gravetitheDefense("sweep", false, 0).result, "blocked");
  for (const bad of [null, NaN, -1]) assert.equal(gravetitheDefense("tithe", false, bad).result, "hit");
});

test("melee respects directional range and only a reflection stagger grants the damage bonus", () => {
  const jab = GRAVETITHE_ATTACKS.jab;
  assert.ok(gravetitheInArc(0, 3.5, 0, jab));
  assert.equal(gravetitheInArc(0, 3.51, 0, jab), false);
  assert.equal(gravetitheInArc(2, 0, 0, jab), false);
  assert.equal(gravetitheDamage(15, true), 23);
  assert.equal(gravetitheDamage(24, true), 36);
  assert.equal(gravetitheDamage(15, false), 15);
  for (const bad of [0, -1, NaN, Infinity]) assert.equal(gravetitheDamage(bad, true), 0);
});

test("the shipped Orc Legionary has animated Attack and Special clips", () => {
  const bytes = readFileSync(new URL(`../../../../public${GRAVETITHE.model}`, import.meta.url));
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
      && gltf.nodes[target.node].name === GRAVETITHE_POSE_BONE && gltf.accessors[clip.samplers[sampler].input].count > 2));
  }
});

test("Gravetithe needs explicit loopback opt-in", () => {
  const on = new URLSearchParams("gravetithePreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(gravetithePreviewAllowed(host, on));
  for (const host of ["localhost.example.org", "veyrmarch.vercel.app", "192.168.0.2"]) assert.equal(gravetithePreviewAllowed(host, on), false);
  for (const off of ["", "gravetithePreview=0"]) assert.equal(gravetithePreviewAllowed("localhost", new URLSearchParams(off)), false);
});
