import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHuman, type ArmourLook } from "./rig.ts";
import { steelParts } from "./steel-armour.ts";

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short" as const, shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 };
const worn = (armour: ArmourLook) => buildHuman({ ...LOOK, armour, keepArmour: true }).armour!;
const box = (parts: { bone: string; geo: THREE.BufferGeometry }[], bone: string) => {
  const all = new THREE.Box3();
  for (const p of parts) if (p.bone === bone) { p.geo.computeBoundingBox(); all.union(p.geo.boundingBox!); }
  return all;
};
const count = (parts: { geo: THREE.BufferGeometry }[]) => parts.reduce((n, p) => n + p.geo.index!.count / 3, 0);

test("steel on the skinned hero is the fitted plate, slot by slot, and mixes with other sets", () => {
  for (const slot of ["head", "chest", "hands", "legs", "feet"] as const) {
    assert.equal(count(worn({ [slot]: "steel" })), count(steelParts(slot)), `${slot} alone`);
  }
  const mixed = worn({ chest: "steel", legs: "leather" });
  assert.equal(count(mixed), count(steelParts("chest")) + count(worn({ legs: "leather" })));
});

test("the plain body keeps its own steel: fitted plate would sink into it", () => {
  const tris = (keepArmour: boolean) => buildHuman({ ...LOOK, armour: { chest: "steel", legs: "steel" }, keepArmour }).mesh.geometry.index!.count;
  assert.equal(tris(true), tris(false));
  assert.notEqual(tris(false) - buildHuman(LOOK).mesh.geometry.index!.count, 3 * (count(steelParts("chest")) + count(steelParts("legs"))));
});

test("each plate sits on the limb it covers instead of floating in front of it", () => {
  const legs = steelParts("legs"), feet = steelParts("feet"), hands = steelParts("hands");
  for (const side of ["L", "R"]) {
    // the hero's calf runs z -0.09 to 0.04 and x -0.065 to 0.05 in this frame; the old greave stood wholly in front of it
    const shin = box(legs, "shin" + side);
    assert.ok(shin.min.z < -0.03 && shin.max.z > 0.04 && shin.max.z < 0.11, `shin z ${shin.min.z}..${shin.max.z}`);
    assert.ok(shin.max.x > 0.05 && shin.max.x < 0.09, `shin x ${shin.max.x}`);
    const hand = box(hands, "hand" + side);
    assert.ok(hand.max.x - hand.min.x < 0.14, "a gauntlet the size of a hand");
    // the hero's toes reach z 0.128, up to y 0.02, in this frame: the shoe closes over them
    const shoe = box(feet, "foot" + side);
    assert.ok(shoe.max.z > 0.14 && shoe.max.y > 0.03, `shoe reaches z ${shoe.max.z}, y ${shoe.max.y}`);
  }
  // open behind, so the cloak is not caught inside the leg plates
  assert.ok(box(legs, "shinL").min.z > -0.06 && box(legs, "thighL").min.z > -0.05, "leg plates leave the back of the leg open");
  const tassets = box(legs, "hips");
  assert.ok(tassets.max.z < 0.215 && tassets.max.x < 0.225, `tassets hang against the hips: ${tassets.max.x.toFixed(3)}, ${tassets.max.z.toFixed(3)}`);
});
