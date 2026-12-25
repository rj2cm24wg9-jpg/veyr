import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { setLowTierModels } from "../engine/lowTier.ts";
import { dressStones } from "./crag.ts";

const program = (m: THREE.Material) => {
  const lib = m.type === "MeshLambertMaterial" ? THREE.ShaderLib.lambert : THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(shader as never, undefined as never);
  return shader;
};

test("an ore can be told from another on every tier, also when the player turns to Low after its boulder was grown", () => {
  const root = new THREE.Group(), rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1));
  root.add(rock);
  const stone = dressStones(root, [rock], { tone: 0x7d7268, ore: 0xb0662c });
  assert.ok(stone.geometry.hasAttribute("aOre"));
  assert.match(program(stone.material as THREE.Material).fragmentShader, /vOre\.rgb/, "seams above Low");
  setLowTierModels(() => true);
  try {
    assert.match(program(stone.material as THREE.Material).vertexShader, /attribute vec4 aOre;[\s\S]*vColor\.rgb = mix\(vColor\.rgb, aOre\.rgb/, "patches on Low");
  } finally {
    setLowTierModels(() => false);
  }
});
