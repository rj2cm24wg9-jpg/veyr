import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildRealisticHuman, Poser, poseHuman, type ArmourLook, type Rig } from "./rig.ts";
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

function setup(armour?: ArmourLook, before?: (rig: Rig) => void) {
  const rig = buildRealisticHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, armour, keepArmour: true });
  rig.group.position.set(3, 1, -2);
  rig.group.rotation.y = 0.8;
  const scene = new THREE.Scene();
  scene.add(rig.group);
  before?.(rig);
  const skin = new RealSkin(rig, fakeMeshy());
  return { rig, skin, poser: new Poser(rig), scene };
}

/** drawn: it and every parent up to the scene are visible */
const shown = (o: THREE.Object3D) => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; };

const FULL: ArmourLook = { head: "steel", chest: "steel", hands: "iron", legs: "iron", feet: "leather" };

test("every mapped bone is found and the procedural body draws nothing, while staying visible", () => {
  const { rig, skin } = setup();
  assert.equal(skin.mapped, SKIN_MAP.length);
  assert.equal(rig.mesh.geometry.drawRange.count, 0);
  assert.ok(shown(rig.mesh), "the body mesh stays visible: the bones and equipment are its children");
  const lod = rig.group.getObjectByName("human-lod") as THREE.LOD;
  assert.equal(lod.autoUpdate, false);
  assert.ok(lod.levels.every((l, i) => l.object.visible === (i === 0)), "the grey crowd proxies stay off");
  skin.dispose();
  assert.equal(rig.mesh.geometry.drawRange.count, Infinity);
  assert.equal(lod.autoUpdate, true);
  assert.equal(rig.group.getObjectByName("skin-anchor:handR"), undefined);
  assert.equal(rig.sockets.gripR.parent, rig.bones.handR);
});

test("a weapon held before the skin arrives, and a shield hung after, are both drawn and in the hands", () => {
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1), new THREE.MeshBasicMaterial());
  const { rig, skin, poser } = setup(undefined, (r) => r.sockets.gripR.add(sword));
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05), new THREE.MeshBasicMaterial());
  skin.holder("foreL")!.add(shield);
  for (const action of ["none", "light1", "heavy", "block"] as const) {
    for (let i = 0; i < 30; i++) poseHuman(poser, { t: 1, move: action === "none" ? 1 : 0, phase: 0.4, action: action === "block" ? "none" : action, at: 0.4, block: action === "block", armed: true }, 1 / 30);
    skin.sync();
    rig.group.updateMatrixWorld(true);
    assert.ok(shown(sword) && shown(shield), `${action}: held items are drawn`);
    const hand = skin.root.getObjectByName("mixamorig:RightHand")!.getWorldPosition(new THREE.Vector3());
    assert.ok(sword.getWorldPosition(new THREE.Vector3()).distanceTo(hand) < 0.12, `${action}: sword in the right hand`);
    const fore = skin.root.getObjectByName("mixamorig:LeftForeArm")!.getWorldPosition(new THREE.Vector3());
    assert.ok(shield.getWorldPosition(new THREE.Vector3()).distanceTo(fore) < 0.01, `${action}: shield on the left forearm`);
  }
  assert.equal(skin.holder("nope"), null);
});

test("worn armour is re-made on the Meshy skeleton and rides its bones", () => {
  const { rig, skin, poser } = setup(FULL);
  assert.ok(rig.armour && rig.armour.length > 10, "the rig kept its armour pieces");
  const arm = skin.armour!;
  assert.ok(arm && shown(arm), "an armour mesh is drawn");
  const geo = arm.geometry;
  const n = geo.getAttribute("position").count;
  const si = geo.getAttribute("skinIndex");
  const bones = arm.skeleton.bones;
  const at = () => {
    rig.group.updateMatrixWorld(true);
    const out: { v: THREE.Vector3; b: THREE.Bone; o: THREE.Vector3 }[] = [];
    for (let i = 0; i < n; i += 7) {
      const v = new THREE.Vector3().fromBufferAttribute(geo.getAttribute("position") as THREE.BufferAttribute, i);
      arm.applyBoneTransform(i, v);
      const b = bones[si.getX(i)];
      out.push({ v: arm.localToWorld(v), b, o: b.getWorldPosition(new THREE.Vector3()) });
    }
    return out;
  };
  skin.sync();
  const rest = at();
  // every piece near its own bone, a helmet near the head
  for (const { v, b, o } of rest) assert.ok(v.distanceTo(o) < 0.6, `${b.name} piece ${v.distanceTo(o).toFixed(2)} m off`);
  assert.ok(rest.some(({ b }) => b.name === "mixamorig:Head") && rest.some(({ b }) => b.name === "mixamorig:RightHand") && rest.some(({ b }) => b.name === "mixamorig:LeftFoot"));
  for (let i = 0; i < 40; i++) poseHuman(poser, { t: 1, move: 0, phase: 0, action: "heavy", at: 0.4, block: false, armed: true }, 1 / 30);
  skin.sync();
  const posed = at();
  // rigid: each sampled vertex keeps its distance to its bone through the swing
  rest.forEach((r, i) => {
    const d0 = r.v.distanceTo(r.o);
    const d1 = posed[i].v.distanceTo(posed[i].o);
    assert.ok(Math.abs(d0 - d1) < 1e-3, `${r.b.name}: ${d0.toFixed(3)} vs ${d1.toFixed(3)}`);
  });
  // the gauntlet moved with the swinging hand
  const handMoved = rest.findIndex((r) => r.b.name === "mixamorig:RightHand");
  assert.ok(rest[handMoved].v.distanceTo(posed[handMoved].v) > 0.05, "the right gauntlet follows the swing");
  skin.dispose();
  assert.equal(skin.armour, null);
});

test("no armour worn, no armour mesh", () => {
  const { skin } = setup();
  assert.equal(skin.armour, null);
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
