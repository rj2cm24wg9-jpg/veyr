// Gloves and boots: the shapes are built along the hand and foot bones, so the realistic skin can turn and stretch them onto the hero.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHuman, SOLE_SHADE, SOLE_THICK } from "./rig.ts";

const look = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short" as const, shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, keepArmour: true };
const bounds = (parts: { bone: string; geo: THREE.BufferGeometry }[], bone: string) => {
  const box = new THREE.Box3();
  for (const p of parts) if (p.bone === bone) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
  return box;
};

// ARMOUR-Q reworked both shapes into closed lathes (a mitten-form glove, a one-piece shoe). The thumb and the dark
// sole of the first fix are back as parts of their own on those shapes: the glove runs wrist to fingertips along
// the hand bone with a thumb on its outer edge, and the boot runs heel to toe along the foot bone on a darker sole.
for (const style of ["leather", "iron", "steel"] as const) {
  test(`${style} gloves cover the whole hand, wrist to fingertips, the same on both sides`, () => {
    const rig = buildHuman({ ...look, armour: { hands: style } });
    const [l, r] = ["L", "R"].map((s) => bounds(rig.armour!, "hand" + s));
    for (const box of [l, r]) {
      assert.ok(box.max.y > 0.0 && box.min.y < -0.12, `hand y ${box.min.y.toFixed(3)}..${box.max.y.toFixed(3)}: the old fist ellipsoid stopped at -0.098`);
      assert.ok(box.max.x - box.min.x < 0.14 && box.max.x - box.min.x > 0.08, "hand width");
    }
    // the thumbs point away from each other, so the two gloves are mirror images across the hand bone
    const mirrored = new THREE.Box3(new THREE.Vector3(-r.max.x, r.min.y, r.min.z), new THREE.Vector3(-r.min.x, r.max.y, r.max.z));
    assert.ok(l.min.distanceTo(mirrored.min) < 1e-6 && l.max.distanceTo(mirrored.max) < 1e-6, "left and right gloves mirror each other");
  });

  test(`${style} gloves have a thumb on the outer edge of each hand`, () => {
    const rig = buildHuman({ ...look, armour: { hands: style } });
    for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
      const box = bounds(rig.armour!, "hand" + s);
      const out = sx > 0 ? box.max.x : -box.min.x, inner = sx > 0 ? -box.min.x : box.max.x;
      assert.ok(out > 0.05 && out < 0.075, `hand${s}: the thumb reaches ${out.toFixed(3)} past the palm's 0.042`);
      assert.ok(inner < 0.045, `hand${s}: nothing sticks out on the other edge (${inner.toFixed(3)})`);
      // the thumb is a part of its own, in the glove's colour, and shorter than the fingers
      const parts = rig.armour!.filter((p) => p.bone === "hand" + s);
      const thumb = parts.find((p) => { p.geo.computeBoundingBox(); const b = p.geo.boundingBox!; return (sx > 0 ? b.max.x : -b.min.x) > 0.05 && b.max.x - b.min.x < 0.05; });
      assert.ok(thumb, `hand${s} has a thumb part`);
      assert.ok(thumb.geo.boundingBox!.min.y > box.min.y + 0.02, "the thumb ends above the fingertips");
      assert.equal(thumb.color.getHex(), parts[0].color.getHex(), "the thumb is the glove's colour");
    }
  });

  test(`${style} boots stand on a darker sole that does not lower the foot`, () => {
    const rig = buildHuman({ ...look, armour: { feet: style } });
    for (const s of ["L", "R"]) {
      const parts = rig.armour!.filter((p) => p.bone === "foot" + s);
      for (const p of parts) p.geo.computeBoundingBox();
      const lum = (c: THREE.Color) => c.r + c.g + c.b;
      const sole = parts.reduce((a, b) => (lum(b.color) < lum(a.color) ? b : a));
      const shoe = parts[0];
      assert.notEqual(sole, shoe, `foot${s} has a sole part`);
      assert.equal(sole.color.getHex(), new THREE.Color(shoe.color.getHex()).multiplyScalar(SOLE_SHADE).getHex(), "the sole is the boot's colour, darkened");
      assert.equal(sole.metal, false, "a sole is never metal");
      const sb = sole.geo.boundingBox!, hb = shoe.geo.boundingBox!;
      assert.ok(Math.abs(sb.min.y - hb.min.y) < 1e-6, `the sole ends where the shoe ends (${sb.min.y.toFixed(4)} and ${hb.min.y.toFixed(4)})`);
      assert.ok(Math.abs(sb.max.y - sb.min.y - SOLE_THICK) < 1e-6, "the sole is as thick as it says");
      assert.ok(sb.min.z >= hb.min.z - 1e-6 && sb.max.z <= hb.max.z + 1e-6, "the sole stays under the shoe, heel to toe");
      assert.ok(sb.max.x - sb.min.x < hb.max.x - hb.min.x, "and is no wider than the boot");
    }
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
