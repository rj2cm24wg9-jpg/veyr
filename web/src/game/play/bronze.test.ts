import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { ARM_COL, buildHuman } from "../engine/rig.ts";
import { resolveMeshy18Held } from "../engine/meshy18.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { shieldCode, shieldSent, weaponModel } from "./weapons.ts";

const SLOTS = ["head", "chest", "hands", "legs", "feet"] as const;
const set = armourLook(SLOTS.map((s) => ITEMS[`arm_home_bronze_${s}`]));
const body = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

test("the Bronze set is its own armour, and the code other players receive says so", () => {
  assert.deepEqual(set, Object.fromEntries(SLOTS.map((s) => [s, "bronze"])));
  assert.deepEqual(armourFromCode(armourCode(set)), set);
  const { base } = ARM_COL.bronze, r = (base >> 16) & 255, g = (base >> 8) & 255, b = base & 255;
  assert.ok(r > g && g > b && g - b > 30, "a yellow-brown metal, not leather or iron");
});

test("bronze legs are a short skirt with greaves below, not a gown", () => {
  const parts = buildHuman({ ...body, armour: { legs: "bronze" }, keepArmour: true }).armour!;
  const bottom = (bone: string) => Math.min(...parts.filter((p) => p.bone === bone).map((p) => { p.geo.computeBoundingBox(); return p.geo.boundingBox!.min.y; }));
  assert.ok(bottom("hips") > -0.32, `skirt ends at ${bottom("hips")}`);
  for (const bone of ["thighL", "thighR", "shinL", "shinR"]) assert.ok(parts.some((p) => p.bone === bone), bone);
});

test("the Bronze Round Shield is its own flat bronze disc, not the wooden model", () => {
  assert.equal(shieldSent(shieldCode("arm_home_bronze_shield")), "arm_home_bronze_shield", "other players get the same shield");
  const item = ITEMS.arm_home_bronze_shield as unknown as { id: string; family: string; moveset: string };
  assert.equal(resolveMeshy18Held(item), null);
  assert.ok(resolveMeshy18Held({ id: "arm_stump_shield", family: "shield", moveset: "shield" }), "the stump shield keeps the wooden model");
  const s = new THREE.Box3().setFromObject(weaponModel("arm_home_bronze_shield")).getSize(new THREE.Vector3());
  assert.ok(s.z < 0.2 && s.x > 0.5 && Math.abs(s.x - s.y) < 0.05, `${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)}`);
});
