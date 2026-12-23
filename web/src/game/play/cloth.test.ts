import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { buildRealisticHuman } from "../engine/rig.ts";
import { clothOf, drawnGear, wearCloth } from "./cloth.ts";

const look = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short" as const, shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, keepArmour: true };
const body = () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());

test("wool and leather chests are cloth, metal ones are not", () => {
  assert.deepEqual(["-c---", "-l---", "llhll", "-i---", "l----", "-----", "", undefined].map(clothOf), ["wool", "leather", "leather", "", "", "", "", ""]);
});

test("a leather jerkin replaces its rigid chest and leaves every other piece", () => {
  const rig = buildRealisticHuman({ ...look, armour: { head: "leather", chest: "leather", legs: "leather" } });
  const before = rig.armour!.length, code = rig.armourCode;
  wearCloth(rig, body(), "ll-l-");
  const bones = new Set(rig.armour!.map((p) => p.bone));
  for (const b of ["spine", "chest", "armL", "armR"]) assert.ok(!bones.has(b), b);
  assert.ok(bones.has("head") && bones.has("hips") && rig.armour!.length < before);
  assert.notEqual(rig.armourCode, code, "the tucked body is cached by this code, so it must differ");
});

test("metal chests keep their plates and the hero keeps its colours", () => {
  const rig = buildRealisticHuman({ ...look, armour: { chest: "iron" } });
  const m = body(), base = m.material, n = rig.armour!.length;
  wearCloth(rig, m, "-i---");
  assert.equal(rig.armour!.length, n);
  assert.equal(m.material, base);
});

test("one dyed material per cloth is shared, and the hero's own is untouched", () => {
  const rig = buildRealisticHuman(look);
  const a = body(), b = body();
  const base = (b.material = a.material);
  wearCloth(rig, a, "-c---");
  wearCloth(rig, b, "-c---");
  assert.equal(a.material, b.material);
  assert.notEqual(a.material, base);
});

test("the shader chunks the dye hooks into still exist in three", () => {
  const src = readFileSync(new URL("../../../node_modules/three/src/renderers/shaders/ShaderLib/meshphysical.glsl.js", import.meta.url), "utf8");
  for (const c of ["common", "map_fragment", "emissivemap_fragment"]) assert.ok(src.includes(`#include <${c}>`), c);
});

test("the drawn-gear reading finds a shield on the arm, before and after the hero skin moves it, and nothing on a bare arm", () => {
  const rig = buildRealisticHuman(look);
  assert.equal(drawnGear(rig, null).shields, 0, "a bare arm");
  const shield = new THREE.Group().add(body());
  rig.bones.foreL.add(shield);
  assert.equal(drawnGear(rig, null).shields, 1);
  const anchor = new THREE.Group();
  anchor.name = "skin-anchor:foreL";
  rig.bones.foreL.add(anchor);
  anchor.add(shield);
  assert.equal(drawnGear(rig, null).shields, 1, "in the skin's anchor");
  shield.visible = false;
  assert.equal(drawnGear(rig, null).shields, 0, "hidden is not drawn");
  anchor.clear();
  anchor.add(new THREE.Group());
  assert.equal(drawnGear(rig, null).shields, 0, "an empty holder is not a shield");
});
