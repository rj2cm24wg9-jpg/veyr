import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  FIXED_GUARD, PINFOLD, PINFOLD_BONE, PINFOLD_VICTORY, pinfoldDamage, pinfoldDefense, pinfoldGuardContact,
  pinfoldInArc, pinfoldMaxHp, pinfoldMove, pinfoldOrders, pinfoldPreviewAllowed,
} from "./elitePinfoldProposal.ts";

test("the eastern Outer Bailey proposal is outside the crypt, armoury and boss arenas", () => {
  const { x, z, zone, radius } = PINFOLD.arena;
  assert.match(PINFOLD.name, /\(PROPOSAL\)$/);
  assert.match(PINFOLD.lore, /^PROPOSAL:/);
  assert.match(PINFOLD.arena.name, /Eastern Outer Bailey \(PROPOSAL\)/);
  assert.equal(zone, "keep");
  assert.ok(x > 0 && x + radius < 14 && z - radius > 14 && z + radius < 30);
  assert.ok(Object.values(BOSSES).every(b => b.name !== PINFOLD.name
    && (b.zone !== zone || Math.hypot(b.x - x, b.z - z) > b.r + radius)));
  assert.equal(PINFOLD.trophy.id, "key_elite_pinfold_buckler");
  assert.match(PINFOLD_VICTORY, /nothing awarded/);
});

test("one to four players scale below the main bosses; invalid parties are rejected", () => {
  assert.deepEqual([1, 2, 3, 4].map(pinfoldMaxHp), [188, 248, 308, 368]);
  assert.ok(Object.values(BOSSES).every(b => pinfoldMaxHp(4) < b.hp));
  for (const count of [0, 5, 1.5, NaN]) assert.throws(() => pinfoldMaxHp(count), RangeError);
});

test("phase two repeats guard sooner, and time or low health enrages", () => {
  assert.equal(pinfoldOrders(56, 100, 0).phase, 1);
  assert.equal(pinfoldOrders(55, 100, 0).phase, 2);
  assert.equal(pinfoldMove(1, 0), "jab");
  assert.equal(pinfoldMove(1, 1), "guard");
  assert.equal(pinfoldMove(2, 0), "guard");
  assert.equal(pinfoldMove(2, 2), "guard");
  assert.equal(pinfoldOrders(21, 100, 74.9).enraged, false);
  assert.equal(pinfoldOrders(20, 100, 0).enraged, true);
  assert.equal(pinfoldOrders(100, 100, 75).damageScale, 1.35);
  assert.ok(pinfoldOrders(100, 100, 75).lock < pinfoldOrders(100, 100, 0).lock);
});

test("only front contact locks the guard; only the marked rear breaks a locked guard", () => {
  assert.equal(pinfoldGuardContact(0, 2, 0, false), "lock");
  assert.equal(pinfoldGuardContact(0, -2, 0, false), "blocked");
  assert.equal(pinfoldGuardContact(0, 2, 0, true), "blocked");
  assert.equal(pinfoldGuardContact(2, 0, 0, true), "blocked");
  assert.equal(pinfoldGuardContact(0, -2, 0, true), "break");
  assert.equal(pinfoldGuardContact(-2, 0, Math.PI / 2, true), "break");
  assert.equal(pinfoldGuardContact(0, 0, 0, true), "blocked");
  const a = FIXED_GUARD.rear + 0.01;
  assert.equal(pinfoldGuardContact(Math.sin(a), -Math.cos(a), 0, true), "blocked");
  assert.equal(pinfoldDamage(15, true), 23);
  assert.equal(pinfoldDamage(15, false), 15);
  for (const damage of [0, -1, NaN, Infinity]) assert.equal(pinfoldDamage(damage, true), 0);
});

test("directional tells and guard timing distinguish miss, dodge, block and parry", () => {
  const arc = { reach: 4, angle: 0.5 };
  assert.equal(pinfoldInArc(0, 3, 0, arc), true);
  assert.equal(pinfoldInArc(3, 0, 0, arc), false);
  assert.equal(pinfoldInArc(0, 4.1, 0, arc), false);
  assert.equal(pinfoldDefense("jab", false, null).result, "hit");
  assert.equal(pinfoldDefense("jab", true, 0.1).result, "dodge");
  assert.equal(pinfoldDefense("jab", false, 0.2).result, "parried");
  assert.equal(pinfoldDefense("jab", false, 0.21).result, "blocked");
  assert.equal(pinfoldDefense("bash", false, 0.03).result, "blocked");
});

test("the shipped Shieldwall Attack and Special animate the rig", () => {
  const glb = readFileSync(new URL(`../../../../public${PINFOLD.model}`, import.meta.url));
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  for (const name of ["Attack", "Special"]) {
    const clip = json.animations.find((clip: { name: string }) => clip.name === name);
    assert.equal(clip.channels.length, 39);
    assert.ok(clip.channels.some((c: { target: { node: number; path: string } }) =>
      json.nodes[c.target.node].name === PINFOLD_BONE && c.target.path === "rotation"));
  }
});

test("the preview requires an explicit loopback opt-in", () => {
  const on = new URLSearchParams("pinfoldPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(pinfoldPreviewAllowed(host, on));
  for (const host of ["example.org", "localhost.example.org", "0.0.0.0"]) assert.equal(pinfoldPreviewAllowed(host, on), false);
  for (const query of ["", "pinfoldPreview=0", "pinfoldPreview=true"]) assert.equal(pinfoldPreviewAllowed("localhost", new URLSearchParams(query)), false);
});
