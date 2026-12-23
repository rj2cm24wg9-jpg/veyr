import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { buildRealisticHuman, Poser, poseHuman, type ArmourLook, type Rig } from "./rig.ts";
import { RealSkin, SKIN_MAP } from "./realskin.ts";
import { advanceHumanGait, strideAmp } from "./procedural-locomotion.ts";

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

test("a shield hung on the forearm before the skin arrives is carried onto the Meshy forearm", () => {
  // buildPlayer hangs the shield off the procedural forearm until the skin loads (MAINT-34):
  // the skin constructor must carry it into its anchor, not leave it on the procedural bone
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05), new THREE.MeshBasicMaterial());
  const { rig, skin, poser } = setup(undefined, (r) => r.bones.foreL.add(shield));
  assert.equal(shield.parent, skin.holder("foreL"));
  assert.ok(shown(shield), "the shield is drawn");
  for (const action of ["none", "block"] as const) {
    for (let i = 0; i < 30; i++) poseHuman(poser, { t: 1, move: action === "none" ? 1 : 0, phase: 0.4, action: action === "block" ? "none" : action, at: 0.4, block: action === "block", armed: true }, 1 / 30);
    skin.sync();
    rig.group.updateMatrixWorld(true);
    assert.ok(shown(shield), `${action}: shield is drawn`);
    const fore = skin.root.getObjectByName("mixamorig:LeftForeArm")!.getWorldPosition(new THREE.Vector3());
    assert.ok(shield.getWorldPosition(new THREE.Vector3()).distanceTo(fore) < 0.01, `${action}: shield on the left forearm`);
  }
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

/**
 * GROUNDING-01b: the shipped hero file, loaded for real. The fit and the
 * hips calibration only mean anything against it — the fake model above is
 * metre-scale throughout, so it cannot catch the failure the hero had: its
 * quantized geometry is normalized (raw box 0.02 m tall) while its skeleton
 * is centimetre-scale, and fitting from the raw box scaled the model x90,
 * rendering the hero ~154 m tall with its feet ~10 m up. The skinned box is
 * bone-driven, so the fit from it puts the hero 1.8 m tall with its feet on
 * the ground — the same measurement ModelActor.fit already uses.
 */
const HERO = fileURLToPath(new URL("../../../public/models/shared_player_archer_a.glb", import.meta.url));

async function loadHero(): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // the atlas is KTX2; the fit and the gait only need the skeleton and the
  // skin, so a 1x1 stub stands in for it
  loader.register(() => ({
    name: "KHR_texture_basisu",
    loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1),
  }));
  const file = readFileSync(HERO);
  const ab = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  return (await loader.parseAsync(ab, "")).scene;
}

async function setupHero() {
  const rig = buildRealisticHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 });
  const scene = new THREE.Scene();
  scene.add(rig.group);
  const skin = new RealSkin(rig, await loadHero());
  let skinned: THREE.SkinnedMesh | null = null;
  skin.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !skinned) skinned = o as THREE.SkinnedMesh; });
  return { rig, skin, poser: new Poser(rig), skinned: skinned! };
}

/** Lowest point of the hero's skinned mesh above the group origin (the ground). */
function heroSole(rig: Rig, skinned: THREE.SkinnedMesh): number {
  rig.group.updateMatrixWorld(true);
  skinned.skeleton.update();
  skinned.computeBoundingBox();
  return new THREE.Box3().setFromObject(skinned).min.y;
}

test("the real hero fits the procedural body: 1.8 m tall, feet on the ground, hips near 1 m", async () => {
  const { rig, skin, skinned } = await setupHero();
  rig.group.updateMatrixWorld(true);
  skinned.skeleton.update();
  skinned.computeBoundingBox();
  const box = new THREE.Box3().setFromObject(skinned);
  assert.ok(box.min.y >= -0.02 && box.min.y <= 0.02, `hero sole at bind ${box.min.y.toFixed(3)}`);
  assert.ok(box.max.y > 1.7 && box.max.y < 1.85, `hero height ${box.max.y.toFixed(3)}`);
  // the fit must not scale the skeleton away: hips near 1 m, not tens of metres
  const hips = skin.root.getObjectByName("mixamorigHips")!;
  assert.ok(hips.getWorldPosition(new THREE.Vector3()).y < 1.2, "hips near 1 m");
  skin.dispose();
});

test("the real hero's feet stay on the ground through walk and sprint", async () => {
  const { rig, skin, poser, skinned } = await setupHero();
  for (const [move, plant] of [[1, strideAmp(4.2, false)], [(6.4 / 4.2) * 1.45, strideAmp(6.4, true)]] as const) {
    for (let k = 0; k < 16; k++) {
      const phase = (k / 16) * Math.PI * 2;
      for (let i = 0; i < 80; i++) poseHuman(poser, { t: 1, move, phase, action: "none", at: 0, block: false, armed: true, plant }, 1 / 30);
      skin.sync();
      const y = heroSole(rig, skinned);
      assert.ok(y >= -0.03 && y <= 0.03, `move ${move} phase ${phase.toFixed(2)} sole at ${y.toFixed(3)}`);
    }
  }
  skin.dispose();
});

test("the real hero's feet stay grounded through continuous walk and sprint", async () => {
  const { rig, skin, poser, skinned } = await setupHero();
  const results: { speed: number; min: number; max: number }[] = [];
  const dt = 1 / 60;
  for (const [speed, sprint, move] of [[4.2, false, 1], [6.4, true, (6.4 / 4.2) * 1.45]] as const) {
    let phase = 0;
    let min = Infinity;
    let max = -Infinity;
    for (let f = 0; f < 600; f++) {
      phase = advanceHumanGait(phase, speed, sprint, dt);
      poseHuman(poser, { t: f * dt, move, phase, action: "none", at: 0, block: false, armed: true, plant: strideAmp(speed, sprint) }, dt);
      if (f >= 240) {
        skin.sync();
        const y = heroSole(rig, skinned);
        min = Math.min(min, y);
        max = Math.max(max, y);
      }
    }
    results.push({ speed, min, max });
  }
  skin.dispose();
  assert.ok(
    results.every(({ min, max }) => min >= -0.03 && max <= 0.03),
    results.map(({ speed, min, max }) => `speed ${speed} sole min ${min.toFixed(3)} max ${max.toFixed(3)}`).join("; "),
  );
});

test("the skin fit derives from HUMAN_BASE_HEIGHT, not a copied 1.8 literal", () => {
  const src = readFileSync(new URL("./realskin.ts", import.meta.url), "utf8");
  assert.match(src, /HUMAN_BASE_HEIGHT \/ h/);
  assert.doesNotMatch(src, /1\.8 \/ h/);
});

test("a look already fitted once is not displaced when it is built again somewhere else", () => {
  const build = (x: number, z: number) => {
    const rig = buildRealisticHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, armour: { hands: "iron", feet: "iron" }, keepArmour: true });
    rig.group.position.set(x, 0, z);
    rig.group.rotation.y = x;
    const model = fakeMeshy();
    new RealSkin(rig, model);
    let skin: THREE.SkinnedMesh | null = null;
    model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!skin && m.isSkinnedMesh && m.name !== "real-skin-armour") skin = m; });
    const geo = (skin as unknown as THREE.SkinnedMesh).geometry;
    return { hit: geo.userData.armourTuck.cacheHit as boolean, pos: Array.from(geo.getAttribute("position").array) };
  };
  const first = build(0, 0), again = build(7, -12);
  assert.ok(again.hit, "the second build reuses the fit");
  const off = Math.max(...again.pos.map((v, i) => Math.abs(v - first.pos[i])));
  assert.ok(off < 1e-3, `the body moved ${off} between builds`);
});
