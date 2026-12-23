import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";
import { buildHuman } from "../engine/rig.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";
import { weaponModel } from "./weapons.ts";
import { AMETHYST } from "./amethyst-staff.ts";

const body = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

test("the Jewelled Circlet is a circlet, not the Gilded helm, and other players are told so", () => {
  const look = armourLook([ITEMS.arm_home_gold_circlet]);
  assert.deepEqual(look, { head: "circlet" });
  assert.deepEqual(armourFromCode(armourCode(look)), look);
  assert.deepEqual(armourLook([ITEMS.arm_home_gold_head]), { head: "gold" });
  // a whole set can still be worn under it
  const mixed = { head: "circlet", chest: "gold", legs: "silver" } as const;
  assert.deepEqual(armourFromCode(armourCode(mixed)), mixed);
});

test("the circlet is a slim band on the brow, not a cap over the crown like a helm", () => {
  const bounds = (head: "circlet" | "gold") => {
    const box = new THREE.Box3();
    for (const p of buildHuman({ ...body, armour: { head }, keepArmour: true }).armour!) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
    return box;
  };
  const circlet = bounds("circlet"), helm = bounds("gold");
  assert.ok(circlet.max.y - circlet.min.y < 0.09, `${circlet.max.y - circlet.min.y}`);
  assert.ok(circlet.max.y < helm.max.y - 0.03, `${circlet.max.y} under ${helm.max.y}`);
});

test("the Amethyst Staff carries a large violet stone in a cage", () => {
  const m = weaponModel("wpn_amethyst_staff"), found = new Set<number>(), c = new THREE.Color();
  m.traverse((o) => {
    const attr = (o as THREE.Mesh).geometry?.getAttribute("color");
    for (let i = 0; attr && i < attr.count; i++) found.add(c.fromBufferAttribute(attr, i).getHex());
  });
  assert.ok(found.has(AMETHYST));
  const head = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  assert.ok(head.x > 0.2 && head.z > 0.2, `cage ${head.x.toFixed(2)} x ${head.z.toFixed(2)}`);
});
