import assert from "node:assert/strict";
import { test } from "node:test";
import type * as THREE from "three";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { ARM_COL, buildHuman } from "../engine/rig.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { shieldCode, shieldSent } from "./weapons.ts";

const body = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

test("the Hardened Hide Vest no longer draws as the Leather Jerkin, and other players are told so", () => {
  const look = armourLook([ITEMS.arm_home_hardened_vest]);
  assert.deepEqual(look, { chest: "hardened" });
  assert.deepEqual(armourFromCode(armourCode(look)), look);
  assert.deepEqual(armourLook([ITEMS.arm_leather_chest]), { chest: "leather" });
  assert.ok(ARM_COL.hardened, "first-person sleeves take their colour from here");
  const parts = buildHuman({ ...body, armour: look, keepArmour: true }).armour!;
  const colors = new Set<number>();
  for (const p of parts) colors.add((p.color as THREE.Color).getHex());
  assert.ok(colors.has(ARM_COL.hardened.base) && !colors.has(ARM_COL.leather.base), [...colors].map((c) => c.toString(16)).join());
});

test("an Ironband Shield is named to other players, not sent as plain wood", () => {
  assert.equal(shieldSent(shieldCode("arm_home_band_shield")), "arm_home_band_shield");
  assert.equal(shieldSent(shieldCode("arm_stump_shield")), "shield");
});
