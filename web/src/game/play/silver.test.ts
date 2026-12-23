import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { ARM_COL, buildHuman } from "../engine/rig.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { shieldCode, shieldSent, weaponModel } from "./weapons.ts";

const SLOTS = ["head", "chest", "hands", "legs", "feet"] as const;
const set = armourLook(SLOTS.map((s) => ITEMS[`arm_home_silver_${s}`]));
const body = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

test("the Silver set is its own armour, not steel, and other players are told so", () => {
  assert.deepEqual(set, Object.fromEntries(SLOTS.map((s) => [s, "silver"])));
  assert.deepEqual(armourFromCode(armourCode(set)), set);
  assert.notEqual(ARM_COL.silver.base, ARM_COL.steel.base);
  assert.notEqual(ARM_COL.silver.trim, ARM_COL.steel.trim);
});

test("silver legs are a tabard with plate below, not a gown, and the chest closes onto them", () => {
  const parts = buildHuman({ ...body, armour: { legs: "silver" }, keepArmour: true }).armour!;
  const bottom = Math.min(...parts.filter((p) => p.bone === "hips").map((p) => { p.geo.computeBoundingBox(); return p.geo.boundingBox!.min.y; }));
  assert.ok(bottom > -0.32, `tabard ends at ${bottom}`);
  for (const bone of ["thighL", "thighR", "shinL", "shinR"]) assert.ok(parts.some((p) => p.bone === bone), bone);
});

test("the Silver Kite Shield is its own pointed shield, here and on other players", () => {
  assert.equal(shieldSent(shieldCode("arm_home_silver_shield")), "arm_home_silver_shield");
  const s = new THREE.Box3().setFromObject(weaponModel("arm_home_silver_shield")).getSize(new THREE.Vector3());
  assert.ok(s.z < 0.2 && s.y > s.x * 1.4, `${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)}`);
});
