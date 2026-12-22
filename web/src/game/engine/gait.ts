import * as THREE from "three";

type BoneTransform = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 };

/** Reference NPC walk speed (m/s): pose.move is actual speed divided by this
 *  (play/npcs.ts) and multiplied back before gaitPick (engine/npcdress.ts),
 *  so both sides must use this one value. Matches npc-movement's default. */
export const NPC_PACE_REF = 1.35;

export function gaitPick(speed: number, walkV: number, runV: number | undefined): { clip: "walk" | "run"; rate: number } {
  const run = runV !== undefined && speed > 2.0;
  const base = run ? runV! : walkV;
  const raw = Number.isFinite(base) && base > 0 ? speed / base : Infinity;
  const ratio = Number.isNaN(raw) ? 0 : raw; // a NaN speed must not become a NaN animation rate
  return { clip: run ? "run" : "walk", rate: Math.max(0.4, Math.min(1.8, ratio)) };
}

function captureBoneTransforms(root: THREE.Object3D): Map<THREE.Object3D, BoneTransform> {
  const transforms = new Map<THREE.Object3D, BoneTransform>();
  root.traverse((object) => {
    if ((object as THREE.Bone).isBone) {
      transforms.set(object, {
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        scale: object.scale.clone(),
      });
    }
  });
  return transforms;
}

function restoreBoneTransforms(transforms: Map<THREE.Object3D, BoneTransform>): void {
  for (const [bone, transform] of transforms) {
    bone.position.copy(transform.position);
    bone.quaternion.copy(transform.quaternion);
    bone.scale.copy(transform.scale);
  }
}

function poseRoot(root: THREE.Object3D, bind: Map<THREE.Object3D, BoneTransform>): void {
  root.traverse((object) => {
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) {
      (object as THREE.SkinnedMesh).skeleton.pose();
    }
  });
  restoreBoneTransforms(bind);
  root.updateMatrixWorld(true);
}

function rootSpaceBoxHeight(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  root.traverse((object) => {
    if (!(object as THREE.SkinnedMesh).isSkinnedMesh) return;
    const mesh = object as THREE.SkinnedMesh;
    mesh.skeleton.update();
    mesh.computeBoundingBox();
    if (mesh.boundingBox) box.union(mesh.boundingBox.clone().applyMatrix4(rootInverse.clone().multiply(mesh.matrixWorld)));
  });
  const height = box.max.y - box.min.y;
  if (!Number.isFinite(height) || height <= 0) throw new Error(`Invalid bind bounding-box height: ${height}`);
  return height;
}

export function clipGroundSpeed(root: THREE.Object3D, clip: THREE.AnimationClip): number {
  const bind = captureBoneTransforms(root);
  poseRoot(root, bind);
  const height = rootSpaceBoxHeight(root);
  const rootInverse = root.matrixWorld.clone().invert();
  const leftFoot = root.getObjectByName("mixamorigLeftFoot");
  const rightFoot = root.getObjectByName("mixamorigRightFoot");
  if (!leftFoot || !rightFoot) throw new Error("Rig is missing mixamorigLeftFoot or mixamorigRightFoot");

  const steps = 240;
  const dt = clip.duration / steps;
  const positions: [THREE.Vector3[], THREE.Vector3[]] = [[], []];
  const mixer = new THREE.AnimationMixer(root);
  try {
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    for (let index = 0; index <= steps; index++) {
      mixer.setTime(index * dt);
      root.updateMatrixWorld(true);
      positions[0].push(new THREE.Vector3().setFromMatrixPosition(
        rootInverse.clone().multiply(leftFoot.matrixWorld),
      ));
      positions[1].push(new THREE.Vector3().setFromMatrixPosition(
        rootInverse.clone().multiply(rightFoot.matrixWorld),
      ));
    }

    const minimums = positions.map((samples) => Math.min(...samples.map((point) => point.y)));
    const speeds: number[] = [];
    for (let foot = 0; foot < 2; foot++) {
      for (let index = 0; index < steps; index++) {
        const current = positions[foot][index];
        const lowest = current.y <= Math.min(positions[0][index].y, positions[1][index].y) + 1e-9;
        if (lowest && current.y < minimums[foot] + 0.03 * height) {
          speeds.push(-(positions[foot][index + 1].z - current.z) / dt);
        }
      }
    }
    if (speeds.length === 0) throw new Error("No stance-foot samples found");
    speeds.sort((a, b) => a - b);
    return speeds[speeds.length >> 1];
  } finally {
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    mixer.uncacheRoot(root);
    poseRoot(root, bind);
  }
}
