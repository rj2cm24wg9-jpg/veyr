import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { shieldCode, shieldSent, weaponModel } from "./weapons.ts";

const size = (id: string) => new THREE.Box3().setFromObject(weaponModel(id)).getSize(new THREE.Vector3());

test("the Oak Buckler is drawn, smaller than the Oak Round Shield", () => {
  const buckler = size("arm_home_buckler"), round = size("arm_oak_shield");
  assert.ok(buckler.x > 0.35 && buckler.x < 0.5, `buckler ${buckler.x}`);
  assert.ok(round.x > 0.6, `round ${round.x}`);
  assert.ok(round.z < 0.2 && buckler.z < 0.2, "both face forward, flat");
});

test("the oak shields are wood, and no longer the Iron Heater's grey hexagon", () => {
  const colors = (id: string) => {
    const c = new THREE.Color(), found = new Set<number>();
    weaponModel(id).traverse((o) => {
      const a = (o as THREE.Mesh).geometry?.getAttribute("color");
      for (let i = 0; a && i < a.count; i++) found.add(c.fromBufferAttribute(a, i).getHex());
    });
    return found;
  };
  for (const id of ["arm_oak_shield", "arm_home_buckler"]) {
    assert.ok(colors(id).has(0xa8753f), id);
    assert.ok(!colors(id).has(0x8a94a4), id);
  }
});

test("other players are told which oak shield it is", () => {
  for (const id of ["arm_oak_shield", "arm_home_buckler"]) assert.equal(shieldSent(shieldCode(id)), id);
  assert.equal(shieldSent(shieldCode("arm_stump_shield")), "shield");
  assert.equal(shieldSent(99), "shield");
});
