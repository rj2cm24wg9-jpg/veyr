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

test("black iron weapons are not flat black and carry gold the steel ones do not", () => {
  const colours = (id: string) => {
    const out: THREE.Color[] = [];
    weaponModel(id).traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhongMaterial | undefined;
      const c = (o as THREE.Mesh).geometry?.getAttribute("color");
      if (c) for (let i = 0; i < c.count; i++) out.push(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)));
      else if (m?.color) out.push(m.color);
    });
    return out.map((c) => c.getHex());
  };
  for (const id of ["wpn_blackiron_sword", "wpn_blackiron_mace"]) {
    assert.ok(colours(id).includes(0xb89244), `${id} has its gold`);
    assert.ok(!colours(id).includes(0x2a2c30) && !colours(id).includes(0x34363a), `${id} metal is lifted`);
  }
  assert.ok(!colours("wpn_steel_sword").includes(0xb89244));
});

test("the Grave Iron Ward is its own tall shield, here and on other players", () => {
  const ward = size("arm_gi_shield"), iron = size("arm_iron_shield"), kite = size("arm_steel_kite");
  assert.ok(ward.z < 0.2 && ward.y > 0.7, `flat and tall: ${ward.y.toFixed(2)} x ${ward.z.toFixed(2)}`);
  assert.ok(ward.y - iron.y > 0.05 && ward.x - kite.x > 0.05, "taller than the iron, broader than the kite");
  assert.equal(shieldSent(shieldCode("arm_gi_shield")), "arm_gi_shield");
});
