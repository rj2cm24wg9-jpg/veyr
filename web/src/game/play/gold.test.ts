import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { ARM_COL, buildHuman } from "../engine/rig.ts";
import { GOLD_COL, RUBY } from "../engine/gold-armour.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { weaponModel } from "./weapons.ts";

const SLOTS = ["head", "chest", "hands", "legs", "feet"] as const;
const set = armourLook(SLOTS.map((s) => ITEMS[`arm_home_gold_${s}`]));
const body = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;
const colours = (id: string) => {
  const found = new Set<number>(), c = new THREE.Color();
  weaponModel(id).traverse((o) => {
    const attr = (o as THREE.Mesh).geometry?.getAttribute("color");
    for (let i = 0; attr && i < attr.count; i++) found.add(c.fromBufferAttribute(attr, i).getHex());
  });
  return found;
};

test("the Gilded set is its own armour, not steel, and other players are told so", () => {
  assert.deepEqual(set, Object.fromEntries(SLOTS.map((s) => [s, "gold"])));
  assert.deepEqual(armourFromCode(armourCode(set)), set);
  assert.notEqual(ARM_COL.gold.base, ARM_COL.steel.base);
});

test("gold legs are lappets with plate below, and the cloak stops at the hips", () => {
  const low = (slot: "legs" | "chest", bone: string) => Math.min(...buildHuman({ ...body, armour: { [slot]: "gold" }, keepArmour: true }).armour!
    .filter((p) => p.bone === bone).map((p) => { p.geo.computeBoundingBox(); return p.geo.boundingBox!.min.y; }));
  assert.ok(low("legs", "hips") > -0.32, "skirt");
  assert.ok(low("chest", "chest") > -0.45, "cloak");
});

test("the Gilded Greatsword is gold and the Rubyheart Blade is ruby, not black iron", () => {
  assert.ok(colours("wpn_home_gold_greatsword").has(GOLD_COL.base), "greatsword");
  assert.ok(colours("wpn_home_ruby_blade").has(RUBY), "ruby blade");
});
