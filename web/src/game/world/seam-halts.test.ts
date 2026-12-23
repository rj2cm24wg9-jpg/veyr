import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { SHOPS, SELL_RATE } from "../data/shops.ts";
import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, seamDrops, SEAMS } from "../data/mining.ts";
import { Colliders } from "./collide.ts";
import { CHAMBERS, mineFloor, mineHeadroom, mineInside } from "./mineLayout.ts";
import { called, HALTS, reckoning, weigh, haltAfter, haltFrom, haltSigns, tidings } from "./seam-halts.ts";
import { railAt, TIPS } from "./seam-line.ts";

const OX = 17000;

test("each stop asks for a better pick than the one before, and lists only ore that is really there", () => {
  assert.deepEqual(HALTS.map((h) => h.pick), ["Stone Pick", "Copper Pick", "Iron Pick", "Fangbreaker Pickaxe", "Soulbreaker Pickaxe"]);
  for (const [i, h] of HALTS.entries()) {
    if (i) assert.ok(h.tier > HALTS[i - 1].tier);
    assert.ok(h.ores.length >= 3 && h.ores.length <= 4);
    for (const ore of h.ores) assert.ok(SEAMS.some((s) => s.zone === "mine" && s.ore === ore && Math.abs(s.z - h.z) < 11), `${ore} by the ${h.name}`);
    assert.equal(Math.max(...SEAMS.filter((s) => s.zone === "mine" && HALTS.every((q) => Math.abs(q.z - s.z) >= Math.abs(h.z - s.z))).map((s) => ORES[s.ore].tier)), h.tier);
  }
});

test("the next stop is the first it can brake for, and there always is one", () => {
  assert.equal(haltAfter(30, 1), 2);
  assert.equal(haltAfter(30, -1), 1);
  assert.equal(haltAfter(40, 1, 8.5), 3, "too fast for the Cart Hall");
  assert.equal(haltAfter(40, 1, -8.5), 2, "rolling the other way it has all the room it needs");
  assert.equal(haltFrom(24, 1), 2, "not three metres on");
  assert.equal(haltFrom(81, 1), 4);
  for (let z = 6; z <= 83.6; z += 0.1) for (const way of [-1, 1]) assert.ok(HALTS[haltAfter(z, way, 8 * way)]);
});

test("what is said fits the pick in hand", () => {
  assert.equal(tidings(2), "Next stop: the Cart Hall. Iron and silver: you need an Iron Pick.");
  assert.equal(tidings(2, "wpn_soulbreaker_pick"), "Next stop: the Cart Hall. Iron and silver: your pick will do.");
  assert.equal(tidings(3, "wpn_stone_pick"), "Next stop: the Deep Gallery. Black iron: you need the Fangbreaker Pickaxe.");
  assert.equal(tidings(0, "wpn_fists"), "Next stop: the Lantern Room. Stone, copper and tin: you need a Stone Pick.");
  for (const [i, forged] of [[1, "bronze"], [2, "steel"], [3, "blackiron"]] as const) assert.ok(tidings(i, `wpn_home_${forged}_pick`).endsWith("your pick will do."), forged);
  for (const [i, h] of HALTS.entries()) { assert.ok(tidings(i).length < 90); assert.ok(h.ores.every((o) => called(o).length < 12)); }
});

test("the boards stand on open floor, over everybody's head and out of everybody's way", () => {
  const land = new Colliders(), root = new THREE.Group();
  const floor = (x: number, z: number) => mineFloor(x - OX, z);
  const signs = haltSigns(root, floor, OX, land), p = signs.mesh.geometry.getAttribute("position"), sign = signs.mesh.geometry.getAttribute("aSign");
  assert.ok(p.count / 3 <= 760, `${p.count / 3} triangles`);
  assert.equal(root.children.length, 1, "one draw");
  for (const { sign: z, side } of HALTS) {
    const { x, yaw } = railAt(z), at = (k: number): [number, number] => [x + side * k * Math.cos(yaw), z - side * k * Math.sin(yaw)], [px, pz] = at(2.35);
    assert.ok(mineInside(...at(2.7)));
    for (const k of [0.28, 1.35, 2.35]) assert.ok(mineHeadroom(...at(k)) > 3.25);
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - px, s.z - pz) > 1.7, `${s.id} is ${Math.hypot(s.x - px, s.z - pz).toFixed(2)} off`);
    // the chamber's own lamp, as zones/mine.ts stands them
    const i = HALTS.findIndex((h) => h.sign === z), c = CHAMBERS[i], lamp = [c.x + (i === 0 ? -1 : 1) * c.r * 0.55, c.z];
    for (const k of [0.36, 1.35, 2.35]) assert.ok(Math.hypot(at(k)[0] - lamp[0], at(k)[1] - lamp[1]) > 1.2, `a lamp in front of the ${c.name} board`);
    for (const tip of TIPS) assert.ok(Math.abs(tip.z - z) > 3);
    const [bx, bz] = at(1.35), under = land.resolve(OX + bx, bz, 0.42);
    assert.ok(Math.hypot(under.x - OX - bx, under.z - bz) < 1e-6, "you walk under the board");
    assert.ok(Math.hypot(land.resolve(OX + px + 0.05, pz, 0.42).x - OX - px) > 0.2, "and not through the post");
    assert.equal(land.hit(OX + px, pz, 0.25), false, "which stops neither the camera nor a bolt");
  }
  for (let i = 0; i < p.count; i++) {
    const h = HALTS[sign.getX(i)], { x, yaw } = railAt(h.sign), across = Math.abs((p.getX(i) - x) * Math.cos(yaw) - (p.getZ(i) - h.sign) * Math.sin(yaw));
    if (across < 2.2) assert.ok(p.getY(i) - mineFloor(p.getX(i), p.getZ(i)) > 1.9, "nothing hangs lower than a tall man");
  }
});

test("one lantern comes up as the last goes down", () => {
  const signs = haltSigns(new THREE.Group(), () => 0, 0);
  assert.equal(signs.lit(), -1);
  for (let i = 0; i < 30; i++) signs.light(3, 1 / 60);
  assert.equal(signs.lit(), 3);
  for (let i = 0; i < 30; i++) signs.light(1, 1 / 60);
  assert.equal(signs.lit(), 1);
  for (let i = 0; i < 60; i++) signs.light(-1, 1 / 60);
  assert.equal(signs.lit(), -1);
});

test("a haul is what those seams pay into the bag, at what the smith outside gives for it", () => {
  const haul = weigh({ iron: 2, silver: 1, gold: 1 });
  assert.deepEqual(haul.ores, [["gold", 2], ["silver", 2], ["iron", 6]]);
  // the same sum the long way: every drop of every seam, sold one by one as the realm does it
  const paid = (["iron", "silver", "iron", "gold"] as const).flatMap((o) => seamDrops(o, 9)).reduce((n, [id, k]) => n + k * Math.floor(PLAY_ITEMS[id].value * SELL_RATE), 0);
  assert.equal(haul.crowns, paid);
  const holt = SHOPS.find((s) => s.name === "Holt's Smithy")!;
  assert.ok(holt.buys && holt.zone === "kingdom");
  const said = reckoning(haul, "wpn_iron_pick");
  assert.equal(said, `Haul weighed: worth ${paid} crowns at Holt's Smithy in Harrenvale. Next pick: Fangbreaker Pickaxe.`);
  assert.equal(reckoning(haul, "wpn_iron_sword"), said, "with a sword drawn as well");
  assert.ok(!reckoning(weigh({ graveiron: 1 }), "wpn_iron_sword").includes("Next pick"));
  assert.equal(reckoning(weigh({ tin: 1 }), "wpn_soulbreaker_pick"), "Haul weighed: nobody buys it raw. Keep it for the forge.");
  assert.equal(weigh({ stone: 4, tin: 1 }).crowns, 0);
});
