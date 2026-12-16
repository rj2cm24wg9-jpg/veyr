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

for (const style of ["leather", "iron", "steel"] as const) {
  test(`${style} gloves cover the whole hand, wrist to fingertips, and the thumb sits on the inner side`, () => {
    const rig = buildHuman({ ...look, armour: { hands: style } });
    for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
      const box = bounds(rig.armour!, "hand" + s);
      assert.ok(box.max.y > 0.0 && box.min.y < -0.13, `hand${s} y ${box.min.y.toFixed(3)}..${box.max.y.toFixed(3)}: the old fist ellipsoid stopped at -0.098`);
      assert.ok(box.max.x - box.min.x < 0.14 && box.max.x - box.min.x > 0.08, "hand width");
      const thumb = rig.armour!.filter((p) => p.bone === "hand" + s).map((p) => { p.geo.computeBoundingBox(); return p.geo.boundingBox!; }).find((b) => Math.abs(b.getCenter(new THREE.Vector3()).x) > 0.035)!;
      assert.equal(Math.sign(thumb.getCenter(new THREE.Vector3()).x), sx, `hand${s} thumb side`);
    }
  });

  test(`${style} boots reach the toe, keep the sole at the ankle's drop, and have a dark sole`, () => {
    const rig = buildHuman({ ...look, armour: { feet: style } });
    for (const s of ["L", "R"]) {
      const box = bounds(rig.armour!, "foot" + s);
      assert.ok(box.max.z > 0.17, `foot${s} toe at z = ${box.max.z.toFixed(3)}`);
      assert.ok(box.min.z < -0.03 && box.min.z > -0.1, "heel behind the ankle, not far behind it");
      assert.ok(box.min.y > -0.062 && box.min.y < -0.05, `sole at y = ${box.min.y.toFixed(3)}: the rig lowers the hips by 0.057`);
      const sole = rig.armour!.filter((p) => p.bone === "foot" + s).find((p) => p.color.getHex() === 0x2a241e);
      assert.ok(sole, "a dark sole part");
    }
  });
}

test("the old tuck: no armour on the hands or feet keeps no hand or foot part", () => {
  const rig = buildHuman({ ...look, armour: { chest: "iron" } });
  assert.ok(!rig.armour!.some((p) => /^(hand|foot)/.test(p.bone)));
});
