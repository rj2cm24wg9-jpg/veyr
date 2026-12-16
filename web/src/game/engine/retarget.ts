import * as THREE from "three";

type BoneMap = Map<string, THREE.Object3D>;
type BoneTransform = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 };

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

function mappedChild(name: string): string | undefined {
  const prefix = "mixamorig";
  if (!name.startsWith(prefix)) return undefined;
  const suffix = name.slice(prefix.length);
  for (const [parent, child] of directionPairs) {
    if (suffix === parent) return `${prefix}${child}`;
    if (suffix === `Left${parent}`) return `${prefix}Left${child}`;
    if (suffix === `Right${parent}`) return `${prefix}Right${child}`;
  }
  return undefined;
}

function bonesIn(root: THREE.Object3D): BoneMap {
  const bones: BoneMap = new Map();
  root.traverse((object) => {
    if ((object as THREE.Bone).isBone) bones.set(object.name, object);
  });
  return bones;
}

function poseRoot(root: THREE.Object3D, bind?: Map<THREE.Object3D, BoneTransform>): void {
  root.traverse((object) => {
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) {
      (object as THREE.SkinnedMesh).skeleton.pose();
    }
  });
  if (bind) restoreBoneTransforms(bind);
  root.updateMatrixWorld(true);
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

function rootMatrix(root: THREE.Object3D, object: THREE.Object3D): THREE.Matrix4 {
  return root.matrixWorld.clone().invert().multiply(object.matrixWorld);
}

function rootPosition(root: THREE.Object3D, object: THREE.Object3D): THREE.Vector3 {
  const position = new THREE.Vector3();
  rootMatrix(root, object).decompose(position, new THREE.Quaternion(), new THREE.Vector3());
  return position;
}

function rootQuaternion(root: THREE.Object3D, object: THREE.Object3D): THREE.Quaternion {
  const quaternion = new THREE.Quaternion();
  rootMatrix(root, object).decompose(new THREE.Vector3(), quaternion, new THREE.Vector3());
  return quaternion.normalize();
}

function footBones(bones: BoneMap): THREE.Object3D[] {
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

function hipHeight(root: THREE.Object3D, bones: BoneMap): number {
  const hips = bones.get("mixamorigHips");
  const feet = footBones(bones);
  if (!hips || feet.length === 0) throw new Error("Rig is missing hips or foot/toe bones");
  const hipsY = rootPosition(root, hips).y;
  const minY = Math.min(...feet.map((bone) => rootPosition(root, bone).y));
  const height = hipsY - minY;
  if (!Number.isFinite(height) || height <= 0) throw new Error(`Invalid hips height: ${height}`);
  return height;
}

function sampleTimes(duration: number, fps: number): number[] {
  const count = Math.ceil(duration * fps);
  return Array.from({ length: count + 1 }, (_, index) => Math.min(index / fps, duration));
}

export function retargetClip(
  donor: THREE.Object3D,
  clip: THREE.AnimationClip,
  target: THREE.Object3D,
  opts?: { fps?: number; name?: string; ground?: boolean },
): THREE.AnimationClip {
  const fps = opts?.fps ?? 30;
  if (!Number.isFinite(fps) || fps <= 0) throw new Error(`Invalid retarget fps: ${fps}`);

  const donorBind = captureBoneTransforms(donor);
  const targetBind = captureBoneTransforms(target);
  let mixer: THREE.AnimationMixer | undefined;
  try {
    poseRoot(donor, donorBind);
    poseRoot(target, targetBind);

    const donorBones = bonesIn(donor);
    const targetBones = bonesIn(target);
    const mapped = [...donorBones.keys()]
      .filter((name) => targetBones.has(name))
      .map((name) => ({ name, donor: donorBones.get(name)!, target: targetBones.get(name)! }))
      .sort((a, b) => {
        const depth = (object: THREE.Object3D): number => {
          let result = 0;
          for (let parent = object.parent; parent; parent = parent.parent) result++;
          return result;
        };
        return depth(a.target) - depth(b.target);
      });
    const mappedNames = new Set(mapped.map(({ name }) => name));
    const donorBindWorld = new Map(mapped.map(({ name, donor: bone }) => [name, rootQuaternion(donor, bone)]));
    const targetBindWorld = new Map(mapped.map(({ name, target: bone }) => [name, rootQuaternion(target, bone)]));
    const corrections = new Map<string, THREE.Quaternion>();

    for (const { name } of mapped) {
      const childName = mappedChild(name);
      const donorChild = childName && donorBones.get(childName);
      const targetChild = childName && targetBones.get(childName);
      let align = new THREE.Quaternion();
      if (childName && donorChild && targetChild) {
        const donorDirection = rootPosition(donor, donorChild)
          .sub(rootPosition(donor, donorBones.get(name)!))
          .normalize();
        const targetDirection = rootPosition(target, targetChild)
          .sub(rootPosition(target, targetBones.get(name)!))
          .normalize();
        if (donorDirection.lengthSq() > 0 && targetDirection.lengthSq() > 0) {
          align = new THREE.Quaternion().setFromUnitVectors(targetDirection, donorDirection);
        }
      }
      const correction = donorBindWorld.get(name)!.clone()
        .invert()
        .multiply(align)
        .multiply(targetBindWorld.get(name)!);
      corrections.set(name, correction);
    }

    const donorHips = donorBones.get("mixamorigHips");
    const targetHips = targetBones.get("mixamorigHips");
    const donorHeight = hipHeight(donor, donorBones);
    const targetHeight = hipHeight(target, targetBones);
    const heightScale = targetHeight / donorHeight;
    const donorHipsBindPosition = rootPosition(donor, donorHips!);
    const targetHipsBindPosition = rootPosition(target, targetHips!);
    const targetHipsParent = targetHips!.parent;
    if (!targetHipsParent) throw new Error("Target hips has no parent");
    const targetHipsParentInverse = rootMatrix(target, targetHipsParent).invert();

    const times = sampleTimes(clip.duration, fps);
    const rotations = new Map<string, number[]>();
    for (const { name } of mapped) rotations.set(name, []);
    const hipsPositions: number[] = [];
    const previous = new Map<string, THREE.Quaternion>();

    mixer = new THREE.AnimationMixer(donor);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();

    for (const time of times) {
      mixer.setTime(time);
      donor.updateMatrixWorld(true);
      const outputWorld = new Map<string, THREE.Quaternion>();
      for (const { name, donor: donorBone, target: targetBone } of mapped) {
        const donorWorld = rootQuaternion(donor, donorBone);
        const targetWorld = donorWorld.multiply(corrections.get(name)!);
        const parent = targetBone.parent;
        const parentMapped = parent && mappedNames.has(parent.name) && targetBones.get(parent.name) === parent;
        const parentWorld = parentMapped
          ? outputWorld.get(parent!.name)!
          : parent
            ? rootQuaternion(target, parent)
            : new THREE.Quaternion();
        const local = parentWorld.clone().invert().multiply(targetWorld).normalize();
        const last = previous.get(name);
        if (last && last.dot(local) < 0) local.set(-local.x, -local.y, -local.z, -local.w);
        rotations.get(name)!.push(local.x, local.y, local.z, local.w);
        previous.set(name, local.clone());
        outputWorld.set(name, targetWorld);
      }

      const donorHipsPosition = rootPosition(donor, donorHips!);
      const targetRootPosition = targetHipsBindPosition.clone().add(
        donorHipsPosition.sub(donorHipsBindPosition).multiplyScalar(heightScale),
      );
      const targetLocalPosition = targetRootPosition.applyMatrix4(targetHipsParentInverse);
      hipsPositions.push(targetLocalPosition.x, targetLocalPosition.y, targetLocalPosition.z);
    }

    const tracks: THREE.KeyframeTrack[] = [];
    for (const { name, target: bone } of mapped) {
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${bone.name}.quaternion`,
        times,
        rotations.get(name)!,
      ));
    }
    tracks.push(new THREE.VectorKeyframeTrack(
      `${targetHips!.name}.position`,
      times,
      hipsPositions,
    ));
    const retargeted = new THREE.AnimationClip(opts?.name ?? clip.name, clip.duration, tracks);

    if (opts?.ground !== false) {
      const feet = footBones(targetBones);
      const bindMin = Math.min(...feet.map((bone) => rootPosition(target, bone).y));
      let animatedMin = Infinity;
      const targetMixer = new THREE.AnimationMixer(target);
      try {
        const targetAction = targetMixer.clipAction(retargeted);
        targetAction.setLoop(THREE.LoopOnce, 1);
        targetAction.clampWhenFinished = true;
        targetAction.play();
        for (const time of times) {
          targetMixer.setTime(time);
          target.updateMatrixWorld(true);
          animatedMin = Math.min(animatedMin, ...feet.map((bone) => rootPosition(target, bone).y));
        }
      } finally {
        targetMixer.stopAllAction();
        targetMixer.uncacheClip(retargeted);
        targetMixer.uncacheRoot(target);
      }
      const offset = bindMin - animatedMin;
      const localOffset = new THREE.Vector3(0, offset, 0).applyMatrix3(
        new THREE.Matrix3().setFromMatrix4(targetHipsParentInverse),
      );
      const hipsTrack = retargeted.tracks.find((track) => track.name === `${targetHips!.name}.position`);
      if (!(hipsTrack instanceof THREE.VectorKeyframeTrack)) throw new Error("Missing target hips position track");
      for (let index = 0; index < hipsTrack.values.length; index += 3) {
        hipsTrack.values[index] += localOffset.x;
        hipsTrack.values[index + 1] += localOffset.y;
        hipsTrack.values[index + 2] += localOffset.z;
      }
    }

    return retargeted;
  } finally {
    if (mixer) {
      mixer.stopAllAction();
      mixer.uncacheClip(clip);
      mixer.uncacheRoot(donor);
    }
    poseRoot(donor, donorBind);
    poseRoot(target, targetBind);
  }
}
