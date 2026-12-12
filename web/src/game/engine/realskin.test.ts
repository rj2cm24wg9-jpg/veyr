import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildRealisticHuman, Poser, poseHuman } from "./rig.ts";
import { RealSkin, SKIN_MAP } from "./realskin.ts";

/**
 * A stand-in for the Meshy model: Mixamo bone names, a T-pose, an armature scaled to centimetres,
 * and every bone with an arbitrary bind orientation (as real exports have), plus a skinned mesh.
 */
function fakeMeshy(): THREE.Group {
  const scene = new THREE.Group();
  const arm = new THREE.Object3D();
  arm.name = "Armature";
  arm.scale.setScalar(0.01);
  scene.add(arm);
  const bones = new Map<string, THREE.Bone>();
  const rnd = (i: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * Math.sin(i), 0.7 * Math.cos(i * 1.3), 0.5 * Math.sin(i * 2.1)));
  let n = 0;
  // world (cm) positions of each joint in a T-pose
  const add = (name: string, parent: string | null, world: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = "mixamorig:" + name;
    const p = parent ? bones.get(parent)! : null;
    (p ?? arm).add(b);
    b.quaternion.copy(rnd(n++));
    arm.updateMatrixWorld(true);
    const w = new THREE.Vector3(...world).multiplyScalar(0.01);
    b.position.copy((p ?? arm).worldToLocal(w));
    bones.set(name, b);
  };
  add("Hips", null, [0, 100, 0]);
  add("Spine", "Hips", [0, 110, 0]);
  add("Spine1", "Spine", [0, 122, 0]);
  add("Spine2", "Spine1", [0, 134, 0]);
  add("Neck", "Spine2", [0, 152, 0]);
  add("Head", "Neck", [0, 160, 0]);
  for (const [side, sx] of [["Left", 1], ["Right", -1]] as const) {
    add(side + "Shoulder", "Spine2", [sx * 8, 145, 0]);
    add(side + "Arm", side + "Shoulder", [sx * 18, 145, 0]);
    add(side + "ForeArm", side + "Arm", [sx * 46, 145, 0]);
    add(side + "Hand", side + "ForeArm", [sx * 72, 145, 0]);
    add(side + "UpLeg", "Hips", [sx * 10, 95, 0]);
    add(side + "Leg", side + "UpLeg", [sx * 10, 52, 0]);
    add(side + "Foot", side + "Leg", [sx * 10, 8, 0]);
  }
  const geo = new THREE.BoxGeometry(0.4, 1.8, 0.3).translate(0, 0.9, 0);
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  const n0 = geo.getAttribute("position").count;
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(n0 * 4), 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(new Float32Array(n0 * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
  scene.add(mesh);
  const list = [...bones.values()];
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  return scene;
}

const dirOf = (a: THREE.Object3D, b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize();

function setup() {
  const rig = buildRealisticHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 });
  rig.group.position.set(3, 1, -2);
  rig.group.rotation.y = 0.8;
  const skin = new RealSkin(rig, fakeMeshy());
  return { rig, skin, poser: new Poser(rig) };
}

test("every mapped bone is found and the procedural body is hidden", () => {
  const { rig, skin } = setup();
  assert.equal(skin.mapped, SKIN_MAP.length);
  assert.equal(rig.mesh.visible, false);
  assert.equal(rig.group.getObjectByName("human-lod")!.visible, false);
  skin.dispose();
  assert.equal(rig.mesh.visible, true);
});

test("limb directions follow the procedural pose, whatever the bind orientations", () => {
  const { rig, skin, poser } = setup();
  const meshy = (n: string) => skin.root.getObjectByName("mixamorig:" + n)!;
  const cases = [
    { action: "none", move: 1, phase: 0.9 },
    { action: "light1", move: 0, phase: 0, at: 0.5 },
    { action: "heavy", move: 0, phase: 0, at: 0.4 },
    { action: "dodge", move: 0, phase: 0, at: 0.4 },
    { action: "dead", move: 0, phase: 0, at: 1 },
  ] as const;
  for (const c of cases) {
    for (let i = 0; i < 60; i++) poseHuman(poser, { t: 1, move: c.move, phase: c.phase, action: c.action, at: "at" in c ? c.at : 0, block: false, armed: true }, 1 / 30);
    skin.sync();
    for (const [p, pc, m, mc] of [
      ["armR", "foreR", "RightArm", "RightForeArm"], ["foreR", "handR", "RightForeArm", "RightHand"],
      ["armL", "foreL", "LeftArm", "LeftForeArm"], ["thighL", "shinL", "LeftUpLeg", "LeftLeg"],
      ["shinR", "footR", "RightLeg", "RightFoot"], ["spine", "chest", "Spine", "Spine2"],
    ]) {
      const want = dirOf(rig.bones[p], rig.bones[pc]);
      const got = dirOf(meshy(m), meshy(mc));
      assert.ok(want.dot(got) > 0.995, `${c.action} ${p}: ${want.toArray().map((x) => x.toFixed(2))} vs ${got.toArray().map((x) => x.toFixed(2))}`);
    }
  }
});

test("held items sit in the Meshy hands", () => {
  const { rig, skin, poser } = setup();
  for (let i = 0; i < 40; i++) poseHuman(poser, { t: 1, move: 0, phase: 0, action: "light2", at: 0.45, block: false, armed: true }, 1 / 30);
  skin.sync();
  rig.group.updateMatrixWorld(true);
  const hand = skin.root.getObjectByName("mixamorig:RightHand")!.getWorldPosition(new THREE.Vector3());
  const grip = rig.sockets.gripR.getWorldPosition(new THREE.Vector3());
  assert.ok(hand.distanceTo(grip) < 0.12, `grip ${hand.distanceTo(grip).toFixed(3)} m from the hand`);
});

test("standing tall and on the floor", () => {
  const { rig, skin } = setup();
  skin.sync();
  const box = new THREE.Box3();
  const inv = rig.group.matrixWorld.clone().invert();
  skin.root.traverse((o) => { if ((o as THREE.Bone).isBone) box.expandByPoint(o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)); });
  assert.ok(box.min.y > -0.05 && box.max.y < 1.85 && box.max.y > 1.4, `${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)}`);
});
