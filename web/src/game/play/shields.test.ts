import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { shieldCode, shieldSent, weaponModel } from "./weapons.ts";

const size = (id: string) => new THREE.Box3().setFromObject(weaponModel(id)).getSize(new THREE.Vector3());

test("iron and steel shields are flat plates facing forward, and differ from each other", () => {
  const iron = size("arm_iron_shield"), kite = size("arm_steel_kite");
  for (const [name, s] of [["iron", iron], ["kite", kite]] as const) assert.ok(s.z < 0.2 && s.y > 0.5, `${name} is ${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)}`);
  assert.ok(kite.y / kite.x > 1.4 && iron.y / iron.x < 1.3, "the kite is tall, the iron shield round-ish");
});

test("the shield another player is sent stays the tier they hold, and any code still means a shield", () => {
  for (const id of ["arm_iron_shield", "arm_steel_kite"]) assert.equal(shieldSent(shieldCode(id)), id);
  assert.equal(shieldSent(shieldCode("arm_stump_shield")), "shield");
  assert.equal(shieldSent(1), "shield");
  assert.ok(shieldCode(undefined) > 0);
});
