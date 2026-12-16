// Gloves and boots: the shapes are built along the hand and foot bones, so the realistic skin can turn and stretch them onto the hero.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHuman } from "./rig.ts";

const look = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short" as const, shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, keepArmour: true };
const bounds = (parts: { bone: string; geo: THREE.BufferGeometry }[], bone: string) => {
  const box = new THREE.Box3();
  for (const p of parts) if (p.bone === bone) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
  return box;
};

// ARMOUR-Q reworked both shapes into closed lathes (a mitten-form glove, a one-piece shoe): the separate thumb
// and dark sole part of the first fix are gone, so what is held here is what both versions promise: the glove
// runs wrist to fingertips along the hand bone, and the boot runs heel to toe along the foot bone.
for (const style of ["leather", "iron", "steel"] as const) {
  test(`${style} gloves cover the whole hand, wrist to fingertips, the same on both sides`, () => {
    const rig = buildHuman({ ...look, armour: { hands: style } });
    const [l, r] = ["L", "R"].map((s) => bounds(rig.armour!, "hand" + s));
    for (const box of [l, r]) {
      assert.ok(box.max.y > 0.0 && box.min.y < -0.12, `hand y ${box.min.y.toFixed(3)}..${box.max.y.toFixed(3)}: the old fist ellipsoid stopped at -0.098`);
      assert.ok(box.max.x - box.min.x < 0.14 && box.max.x - box.min.x > 0.08, "hand width");
    }
    assert.ok(l.min.distanceTo(r.min) < 1e-6 && l.max.distanceTo(r.max) < 1e-6, "left and right gloves match");
  });

  test(`${style} boots run from behind the ankle to the toe`, () => {
    const rig = buildHuman({ ...look, armour: { feet: style } });
    for (const s of ["L", "R"]) {
      const box = bounds(rig.armour!, "foot" + s);
      assert.ok(box.max.z > 0.14, `foot${s} toe at z = ${box.max.z.toFixed(3)}`);
      assert.ok(box.min.z < -0.02 && box.min.z > -0.1, "heel behind the ankle, not far behind it");
      assert.ok(box.max.z - box.min.z > 2 * (box.max.x - box.min.x) * 0.75, "longer than it is wide");
    }
  });
}

test("the old tuck: no armour on the hands or feet keeps no hand or foot part", () => {
  const rig = buildHuman({ ...look, armour: { chest: "iron" } });
  assert.ok(!rig.armour!.some((p) => /^(hand|foot)/.test(p.bone)));
});
