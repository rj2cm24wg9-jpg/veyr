import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { buildRealisticHuman, Poser, poseHuman } from "./rig.ts";
import { RealSkin } from "./realskin.ts";
import { advanceHumanGait, strideAmp } from "./procedural-locomotion.ts";
import { HEROES } from "../heroes.ts";

/**
 * CHAR-WARRIOR-01: the modelled hero (Aldric) in each armour variant, loaded for real and driven the way
 * the game drives it (RealSkin with keepTorso). The sculpted body leans at the pelvis and the neck in
 * rest; pointing those bones straight up like the procedural chain tipped the neck back about 20 degrees
 * and lifted the fur mantle over the beard, so the torso must keep its rest angles.
 */
const models = HEROES.find((h) => h.models)!.models!;
const file = (url: string) => fileURLToPath(new URL("../../../public" + url, import.meta.url));

async function load(url: string): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // KTX2 textures: only the skeleton and the skin matter here
  loader.register(() => ({
    name: "KHR_texture_basisu",
    loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1),
  }));
  const b = readFileSync(file(url));
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "")).scene;
}

async function setup(url: string) {
  const rig = buildRealisticHuman({ skin: 0xb07f66, hair: 0x2a1d14, hairStyle: "long", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 });
  const scene = new THREE.Scene();
  scene.add(rig.group);
  const skin = new RealSkin(rig, await load(url), { armour: false, keepTorso: true });
  // one skinned mesh per material (hair, skin, cloak, ...): measure them all
  const skinned: THREE.SkinnedMesh[] = [];
  skin.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); });
  return { rig, skin, poser: new Poser(rig), skinned };
}

function bounds(rig: { group: THREE.Group }, all: THREE.SkinnedMesh[]): THREE.Box3 {
  rig.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const sm of all) {
    sm.skeleton.update();
    sm.computeBoundingBox();
    box.union(new THREE.Box3().setFromObject(sm));
  }
  return box;
}

for (const [variant, url] of Object.entries(models)) {
  test(`warrior ${variant}: the torso keeps its sculpted rest at idle (neck, chest and shoulders under 4 degrees)`, async () => {
    const { rig, skin, poser, skinned } = await setup(url);
    for (let i = 0; i < 60; i++) poseHuman(poser, { t: 1, move: 0, phase: 0, action: "none", at: 0, block: false, armed: false }, 1 / 30);
    skin.sync();
    const turns = skin.skinTurns("@Spine2$|Neck$|Shoulder$");
    for (const [bone, [deg]] of Object.entries(turns)) assert.ok(deg < 4, `${bone} turned ${deg} degrees from its bind pose`);
    assert.ok(Object.keys(turns).length >= 4, `bones measured: ${Object.keys(turns).join(", ")}`);
    const box = bounds(rig, skinned);
    assert.ok(skinned.length >= 8, `${skinned.length} skinned primitives`);
    assert.ok(box.min.y > -0.03 && box.min.y < 0.03, `sole at idle ${box.min.y.toFixed(3)}`);
    assert.ok(box.max.y > 1.7 && box.max.y < 1.9, `height ${box.max.y.toFixed(3)}`);
    skin.dispose();
  });

  test(`warrior ${variant}: feet stay near the ground through continuous walk and sprint`, async () => {
    const { rig, skin, poser, skinned } = await setup(url);
    const dt = 1 / 60;
    const out: string[] = [];
    let worst = 0;
    for (const [speed, sprint, move] of [[4.2, false, 1], [6.4, true, (6.4 / 4.2) * 1.45]] as const) {
      let phase = 0, min = Infinity, max = -Infinity;
      for (let f = 0; f < 480; f++) {
        phase = advanceHumanGait(phase, speed, sprint, dt);
        poseHuman(poser, { t: f * dt, move, phase, action: "none", at: 0, block: false, armed: true, plant: strideAmp(speed, sprint) }, dt);
        if (f >= 240) {
          skin.sync();
          const y = bounds(rig, skinned).min.y;
          min = Math.min(min, y);
          max = Math.max(max, y);
        }
      }
      worst = Math.max(worst, -min, max);
      out.push(`speed ${speed} sole ${min.toFixed(3)}..${max.toFixed(3)}`);
    }
    skin.dispose();
    assert.ok(worst <= 0.04, out.join("; "));
  });
}
