import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { retargetClip } from "./retarget.ts";

const npcs = ["forger", "mouser", "miner", "lumber", "outrider"];
const directionPairs: Array<[string, string]> = [
  ["Hips", "Spine"],
  ["Spine", "Spine1"],
  ["Spine1", "Spine2"],
  ["Spine2", "Neck"],
  ["Neck", "Head"],
  ["Head", "HeadTop_End"],
  ["Shoulder", "Arm"],
  ["Arm", "ForeArm"],
  ["ForeArm", "Hand"],
  ["UpLeg", "Leg"],
  ["Leg", "Foot"],
  ["Foot", "ToeBase"],
];

async function load(file: string): Promise<any> {
  const bytes = readFileSync(new URL(`../../../public/models/${file}`, import.meta.url));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({
    name: "KHR_texture_basisu",
    loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1),
  } as any));
  return loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    "",
  );
}

function boneMap(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const result = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    if ((object as THREE.Bone).isBone) result.set(object.name, object);
  });
  return result;
}

function rootPosition(root: THREE.Object3D, object: THREE.Object3D): THREE.Vector3 {
  const relative = root.matrixWorld.clone().invert().multiply(object.matrixWorld);
  return new THREE.Vector3().setFromMatrixPosition(relative);
}

function sampler(root: THREE.Object3D, clip: THREE.AnimationClip): (time: number) => void {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  return (time: number) => {
    mixer.setTime(time);
    root.updateMatrixWorld(true);
  };
}

function mappedBoneNames(donor: THREE.Object3D, target: THREE.Object3D): string[] {
  const donorBones = boneMap(donor);
  const targetBones = boneMap(target);
  return [...donorBones.keys()].filter((name) => targetBones.has(name));
}

function feetAndToes(root: THREE.Object3D): THREE.Object3D[] {
  const bones = boneMap(root);
  return [
    "mixamorigLeftFoot",
    "mixamorigRightFoot",
    "mixamorigLeftToeBase",
    "mixamorigRightToeBase",
  ].flatMap((name) => {
    const bone = bones.get(name);
    return bone ? [bone] : [];
  });
}

function bindHeight(root: THREE.Object3D): number {
  let minY = Infinity;
  let maxY = -Infinity;
  root.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  root.traverse((object) => {
    if (!(object as THREE.SkinnedMesh).isSkinnedMesh) return;
    const mesh = object as THREE.SkinnedMesh;
    mesh.skeleton.update();
    mesh.computeBoundingBox();
    if (!mesh.boundingBox) return;
    const box = mesh.boundingBox.clone().applyMatrix4(rootInverse.clone().multiply(mesh.matrixWorld));
    minY = Math.min(minY, box.min.y);
    maxY = Math.max(maxY, box.max.y);
  });
  return maxY - minY;
}

function directionBoneNames(): Array<[string, string]> {
  return directionPairs.flatMap(([parent, child]) => {
    const result: Array<[string, string]> = [];
    if (parent === "Shoulder" || parent === "Arm" || parent === "ForeArm" ||
      parent === "UpLeg" || parent === "Leg" || parent === "Foot") {
      for (const side of ["Left", "Right"]) {
        result.push([`mixamorig${side}${parent}`, `mixamorig${side}${child}`]);
      }
    } else {
      result.push([`mixamorig${parent}`, `mixamorig${child}`]);
    }
    return result;
  });
}

function directionAngle(
  source: THREE.Object3D,
  target: THREE.Object3D,
  sourceBone: THREE.Object3D,
  sourceChild: THREE.Object3D,
  targetBone: THREE.Object3D,
  targetChild: THREE.Object3D,
): number {
  const sourceDirection = rootPosition(source, sourceChild).sub(rootPosition(source, sourceBone)).normalize();
  const targetDirection = rootPosition(target, targetChild).sub(rootPosition(target, targetBone)).normalize();
  return sourceDirection.angleTo(targetDirection);
}

test("identity retarget preserves local rotations", async () => {
  const donorGltf = await load("shared_player_archer_a.glb");
  const targetGltf = await load("shared_player_archer_a.glb");
  const donor = donorGltf.scene as THREE.Object3D;
  const target = targetGltf.scene as THREE.Object3D;
  const clip = donorGltf.animations.find((animation: THREE.AnimationClip) => animation.name === "Idle_11");
  assert.ok(clip, "archer Idle_11 exists");
  const retargeted = retargetClip(donor, clip, target);
  const names = mappedBoneNames(donor, target);
  assert.equal(retargeted.tracks.length, names.length + 1);
  assert.ok(retargeted.tracks.every((track) => [...track.values].every(Number.isFinite)));
  const sampleDonor = sampler(donor, clip);
  const sampleTarget = sampler(target, retargeted);

  for (let index = 0; index < 10; index++) {
    const time = clip.duration * index / 9;
    sampleDonor(time);
    sampleTarget(time);
    const donorBones = boneMap(donor);
    const targetBones = boneMap(target);
    for (const name of names) {
      const angle = donorBones.get(name)!.quaternion.angleTo(targetBones.get(name)!.quaternion);
      assert.ok(angle <= THREE.MathUtils.degToRad(0.5), `${name} at ${time.toFixed(3)}s differs by ${THREE.MathUtils.radToDeg(angle)}°`);
    }
  }
});

test("archer-on-archer retarget stays grounded", async () => {
  const donorGltf = await load("shared_player_archer_a.glb");
  const targetGltf = await load("shared_player_archer_a.glb");
  const donor = donorGltf.scene as THREE.Object3D;
  const target = targetGltf.scene as THREE.Object3D;
  const clip = donorGltf.animations.find((animation: THREE.AnimationClip) => animation.name === "Idle_11");
  assert.ok(clip, "archer Idle_11 exists");
  const retargeted = retargetClip(donor, clip, target);
  const bindMin = Math.min(...feetAndToes(target).map((bone) => rootPosition(target, bone).y));
  const height = bindHeight(target);
  const sampleTarget = sampler(target, retargeted);
  let animatedMin = Infinity;
  for (let index = 0; index <= 240; index++) {
    sampleTarget(clip.duration * index / 240);
    animatedMin = Math.min(
      animatedMin,
      ...feetAndToes(target).map((bone) => rootPosition(target, bone).y),
    );
  }
  assert.ok(Math.abs(animatedMin - bindMin) <= 0.03 * height, `animated ${animatedMin}, bind ${bindMin}, H ${height}`);
});

test("NPC retargeting matches directions, stays grounded, and emits finite tracks", async (t) => {
  for (const npc of npcs) {
    for (const sourceName of ["Idle_11", "Talk"]) {
      await t.test(`${npc} from ${sourceName}`, async () => {
        const donorGltf = await load(sourceName === "Talk"
          ? "shared_npc_anim_talk.glb"
          : "shared_player_archer_a.glb");
        const donor = donorGltf.scene as THREE.Object3D;
        const targetGltf = await load(`shared_npc_${npc}_a.glb`);
        const target = targetGltf.scene as THREE.Object3D;
        const clip = donorGltf.animations.find((animation: THREE.AnimationClip) => animation.name === sourceName);
        assert.ok(clip, `${sourceName} clip exists`);
        const retargeted = retargetClip(donor, clip, target);
        const names = mappedBoneNames(donor, target);
        assert.equal(retargeted.tracks.length, names.length + 1);
        assert.ok(retargeted.tracks.every((track) => [...track.values].every(Number.isFinite)));

        const donorBones = boneMap(donor);
        const targetBones = boneMap(target);
        const pairs = directionBoneNames().filter(([parent, child]) =>
          donorBones.has(parent) && donorBones.has(child) &&
          targetBones.has(parent) && targetBones.has(child));
        assert.ok(pairs.length > 0, "at least one mapped direction pair exists");

        donor.updateMatrixWorld(true);
        target.updateMatrixWorld(true);
        const targetBindMin = Math.min(...feetAndToes(target).map((bone) => rootPosition(target, bone).y));
        const height = bindHeight(target);
        assert.ok(Number.isFinite(height) && height > 0, `${npc} bind bbox height is valid`);
        const sampleDonor = sampler(donor, clip);
        const sampleTarget = sampler(target, retargeted);
        for (let index = 0; index < 12; index++) {
          const time = clip.duration * index / 11;
          sampleDonor(time);
          sampleTarget(time);
          for (const [parent, child] of pairs) {
            const angle = directionAngle(
              donor,
              target,
              donorBones.get(parent)!,
              donorBones.get(child)!,
              targetBones.get(parent)!,
              targetBones.get(child)!,
            );
            assert.ok(
              angle < THREE.MathUtils.degToRad(5),
              `${npc} ${sourceName} ${parent}→${child} at ${time.toFixed(3)}s: ${THREE.MathUtils.radToDeg(angle).toFixed(3)}°`,
            );
          }
        }
        target.updateMatrixWorld(true);
        let animatedMin = Infinity;
        const sampleGroundTarget = sampler(target, retargeted);
        for (let index = 0; index <= 240; index++) {
          sampleGroundTarget(clip.duration * index / 240);
          animatedMin = Math.min(
            animatedMin,
            ...feetAndToes(target).map((bone) => rootPosition(target, bone).y),
          );
        }
        assert.ok(
          Math.abs(animatedMin - targetBindMin) <= 0.03 * height,
          `${npc} ${sourceName} foot/toe minimum ${animatedMin}, bind ${targetBindMin}, H ${height}`,
        );
      });
    }
  }
});

test("Idle_6 retarget timing per NPC", async () => {
  const donorGltf = await load("shared_player_archer_a.glb");
  const donorClip = donorGltf.animations.find((animation: THREE.AnimationClip) => animation.name === "Idle_6");
  assert.ok(donorClip, "archer Idle_6 exists");
  for (const npc of npcs) {
    const donor = (await load("shared_player_archer_a.glb")).scene as THREE.Object3D;
    const targetGltf = await load(`shared_npc_${npc}_a.glb`);
    const started = performance.now();
    retargetClip(donor, donorClip, targetGltf.scene);
    console.log(`Idle_6 retarget → ${npc}: ${(performance.now() - started).toFixed(2)} ms`);
  }
});
