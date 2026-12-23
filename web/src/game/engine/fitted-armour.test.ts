import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { buildRealisticHuman, buildHuman, type ArmourLook } from "./rig.ts";
import { RealSkin } from "./realskin.ts";

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;
const HERO = fileURLToPath(new URL("../../../public/models/shared_player_archer_a.glb", import.meta.url));

async function worn(armour: ArmourLook) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: "KHR_texture_basisu", loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }));
  const file = readFileSync(HERO);
  const model = (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, "")).scene;
  const rig = buildRealisticHuman({ ...LOOK, armour, keepArmour: true });
  const skin = new RealSkin(rig, model);
  rig.group.updateMatrixWorld(true);
  const mesh = skin.armour!;
  mesh.skeleton.update();
  const v = new THREE.Vector3();
  const points = Array.from({ length: mesh.geometry.getAttribute("position").count }, (_, i) => mesh.localToWorld(mesh.getVertexPosition(i, v)).clone());
  const on = (...names: string[]) => {
    const bones = new Set(names.map((n) => mesh.skeleton.bones.findIndex((b) => b.name.replace(":", "") === `mixamorig${n}`)));
    return points.filter((_, i) => bones.has(mesh.geometry.getAttribute("skinIndex").getX(i)));
  };
  return { on, skin };
}

for (const chest of ["iron", "leather"] as const) test(`the ${chest} chest is fitted to the real hero: over the chest and belly, and no barrel`, async () => {
  const { on, skin } = await worn({ chest });
  const plate = on("Spine", "Spine2");
  assert.ok(plate.length > 100);
  const halfWidth = Math.max(...plate.map((p) => Math.abs(p.x)));
  const front = Math.max(...plate.map((p) => p.z));
  const back = -Math.min(...plate.map((p) => p.z));
  // the lathe-built torso it replaces reached 0.25 wide
  assert.ok(halfWidth > 0.14 && halfWidth < 0.2, `half width ${halfWidth.toFixed(3)}`);
  assert.ok(front > 0.14 && front < 0.2 && back > 0.12 && back < 0.19, `front ${front.toFixed(3)} back ${back.toFixed(3)}`);
  const waist = plate.filter((p) => p.y > 1.02 && p.y < 1.18), upper = plate.filter((p) => p.y > 1.28 && p.y < 1.45);
  assert.ok(Math.max(...waist.map((p) => p.x)) < Math.max(...upper.map((p) => p.x)) + 0.03, "the waist is not wider than the chest");
  // no bare band between breastplate and hips: plate at every 2 cm of the front, waist to upper chest
  for (let y = 1.04; y < 1.42; y += 0.02) assert.ok(plate.some((p) => p.z > 0 && Math.abs(p.y - y) < 0.05), `front gap at ${y.toFixed(2)}`);
  skin.dispose();
});

test("the iron legs hang as separate hip plates on the hero, not a closed bell", async () => {
  const { on, skin } = await worn({ legs: "iron" });
  const hips = on("Hips");
  assert.ok(hips.length > 100);
  const top = Math.max(...hips.map((p) => p.y)), low = hips.filter((p) => p.y < top - 0.17);
  // the lathe skirt reached 0.24 wide and ringed the thighs; below the lame the flanks are now open
  assert.ok(Math.max(...hips.map((p) => Math.abs(p.x))) < 0.22);
  assert.ok(low.length > 10 && low.every((p) => Math.abs(p.z) > Math.abs(p.x) * 0.4), "something hangs at the side of the thighs");
  skin.dispose();
});

test("soldiers and NPCs, who have their own bodies, keep the torsos and skirt they had", () => {
  for (const armour of [{ chest: "iron" }, { chest: "leather" }, { legs: "iron" }] as const) {
    const size = (keepArmour: boolean) => buildHuman({ ...LOOK, armour, keepArmour }).mesh.geometry.getAttribute("position").count;
    assert.notEqual(size(true), size(false));
  }
});
