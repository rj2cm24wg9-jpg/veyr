// The playable body: what it shows for what is worn, and how the clips take over from the rig's poses.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { hiddenRegions, heroPalette, outfitGeometry, REGION, SLOTS, wearHero, withoutRegions } from "./hero.ts";
import { gaitMix, SKIN_MAP, type HeroMotion } from "./realskin.ts";
import { ARM_COL, buildRealisticHuman, Poser, poseHuman, type ArmourStyle } from "./rig.ts";
import type { ModelTemplate } from "./models.ts";

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;
const glb = (name: string) => {
  const buf = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
};

test("a hard helmet replaces the hood, a leather one is worn over it; the quiver needs a bow", () => {
  assert.deepEqual(hiddenRegions(undefined, false), [REGION.quiver]);
  assert.deepEqual(hiddenRegions({ head: "iron" }, true), [REGION.hood]);
  assert.deepEqual(hiddenRegions({ head: "leather", chest: "steel" }, true), []);
});

test("hidden regions leave the index, share the vertices, and are made once", () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(18), 3));
  g.setAttribute("_region", new THREE.BufferAttribute(new Uint8Array([0, 0, 0, REGION.hood, REGION.hood, REGION.hood]), 1));
  g.setIndex([0, 1, 2, 3, 4, 5]);
  const bare = withoutRegions(g, [REGION.hood]);
  assert.deepEqual([...bare.index!.array], [0, 1, 2]);
  assert.equal(bare.getAttribute("position"), g.getAttribute("position"));
  assert.equal(withoutRegions(g, [REGION.hood]), bare);
  assert.equal(withoutRegions(g, []), g);
});

test("only what is worn is repainted", () => {
  const p = heroPalette(LOOK, { chest: "steel" });
  assert.ok(p.tint[REGION.chest].w > 0 && p.pbr[REGION.chest].x > 0);
  for (const r of [REGION.cloth, REGION.skin, REGION.legs, REGION.feet, REGION.cape]) assert.equal(p.tint[r].w, 0);
});

test("the kit has every slot in every style, on the hero's own skeleton", () => {
  const kit = glb("shared_player_armour_a.glb"), hero = glb("shared_player_archer_a.glb");
  const names = new Set(kit.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined).map((n: { name: string }) => n.name));
  for (const slot of SLOTS) for (const style of Object.keys(ARM_COL)) assert.ok(names.has(`${slot}_${style}`), `${slot}_${style}`);
  const joints = (j: { skins: { joints: number[] }[]; nodes: { name: string }[] }) => j.skins[0].joints.map((i) => j.nodes[i].name);
  assert.deepEqual(joints(kit), joints(hero));
});

test("standing, walking and running blend with no gap between them", () => {
  assert.deepEqual(gaitMix(0), { idle: 1, walk: 0, run: 0 });
  assert.equal(gaitMix(1).run, 1);
  for (let m = 0; m <= 2; m += 0.05) {
    const g = gaitMix(m);
    assert.ok(Math.abs(g.idle + g.walk + g.run - 1) < 1e-9 && Math.min(g.idle, g.walk, g.run) >= 0, `move ${m.toFixed(2)}`);
  }
});

/** A stand-in hero: the Mixamo bones in a T-pose with one skinned triangle per region, and clips that bend the left arm. */
function template(): ModelTemplate {
  const at: Record<string, [string | null, number, number, number]> = {
    Hips: [null, 0, 0.95, 0], Spine: ["Hips", 0, 1.05, 0], Spine2: ["Spine", 0, 1.25, 0], Neck: ["Spine2", 0, 1.45, 0], Head: ["Neck", 0, 1.55, 0],
  };
  for (const [side, s] of [["Left", 1], ["Right", -1]] as const) Object.assign(at, {
    [side + "Arm"]: ["Spine2", 0.18 * s, 1.4, 0], [side + "ForeArm"]: [side + "Arm", 0.45 * s, 1.4, 0], [side + "Hand"]: [side + "ForeArm", 0.7 * s, 1.4, 0],
    [side + "UpLeg"]: ["Hips", 0.1 * s, 0.9, 0], [side + "Leg"]: [side + "UpLeg", 0.1 * s, 0.5, 0], [side + "Foot"]: [side + "Leg", 0.1 * s, 0.1, 0], [side + "ToeBase"]: [side + "Foot", 0.1 * s, 0.02, 0.12],
  });
  const bones = new Map<string, THREE.Bone>(), scene = new THREE.Group();
  for (const [n, [parent, x, y, z]] of Object.entries(at)) {
    const b = new THREE.Bone();
    b.name = "mixamorig:" + n;
    const p = parent ? at[parent] : null;
    b.position.set(x - (p?.[1] ?? 0), y - (p?.[2] ?? 0), z - (p?.[3] ?? 0));
    (parent ? bones.get(parent)! : scene).add(b);
    bones.set(n, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 1.78, 0], 3));
  g.setAttribute("_region", new THREE.BufferAttribute(new Uint8Array(3), 1));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(12), 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setIndex([0, 1, 2]);
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
  mesh.name = "hero";
  scene.add(mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([...bones.values()]));
  const bend = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -1).toArray();
  const clip = (name: string) => new THREE.AnimationClip(name, 1, [new THREE.QuaternionKeyframeTrack("mixamorig:LeftArm.quaternion", [0, 1], [...bend, ...bend])]);
  return { scene, clips: new Map(["Idle_6", "Walking", "Running"].map((n) => [n, clip(n)])) };
}
const motion = (over: Partial<HeroMotion> = {}): HeroMotion => ({ t: 0, move: 0, phase: 0, action: "none", block: false, ...over });
function dressed() {
  const rig = buildRealisticHuman({ ...LOOK }), poser = new Poser(rig);
  const skin = wearHero(rig, template(), LOOK);
  const bone = (n: string) => skin.root.getObjectByName("mixamorig:" + n)!;
  const run = (m: HeroMotion, frames = 60) => { for (let i = 0; i < frames; i++) { poseHuman(poser, { ...m, at: 0.5, armed: true }, 1 / 60); skin.sync(m, 1 / 60); } };
  return { rig, skin, bone, run };
}
const dir = (a: THREE.Object3D, b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(a.matrixWorld)).normalize();

test("standing plays the hero's clip, an attack takes the rig's pose, and the change is eased, not a jump", () => {
  const { bone, run } = dressed();
  run(motion());
  const idle = bone("LeftArm").quaternion.clone();
  assert.ok(Math.abs(idle.z - Math.sin(-0.5)) < 1e-3, "the arm is where the clip puts it");
  let last = idle.clone(), worst = 0;
  for (let i = 0; i < 40; i++) { run(motion({ action: "heavy" }), 1); worst = Math.max(worst, last.angleTo(bone("LeftArm").quaternion)); last = bone("LeftArm").quaternion.clone(); }
  assert.ok(last.angleTo(idle) > 0.05, "the attack moved the arm off the clip");
  assert.ok(worst < last.angleTo(idle), "it got there over several frames");
});

test("with a shield, blocking brings the forearm across the front", () => {
  const { bone, run } = dressed();
  run(motion({ block: true, shield: true }));
  const fore = dir(bone("LeftForeArm"), bone("LeftHand"));
  assert.ok(fore.x < -0.6 && fore.z > 0.2, `forearm ${fore.toArray().map((v) => v.toFixed(2))}`);
});

test("riding sits astride: hips at the saddle, thighs forward and apart", () => {
  const { rig, bone, run } = dressed();
  run(motion({ seat: 0.2 }));
  const hips = rig.group.worldToLocal(new THREE.Vector3().setFromMatrixPosition(bone("Hips").matrixWorld));
  assert.ok(Math.abs(hips.y - 0.3) < 0.02, `hips ${hips.y.toFixed(3)}`);
  const l = dir(bone("LeftUpLeg"), bone("LeftLeg")), r = dir(bone("RightUpLeg"), bone("RightLeg"));
  assert.ok(l.z > 0.4 && r.z > 0.4 && l.x > 0.3 && r.x < -0.3);
});

test("what is held stays with the visible hand while a clip plays", () => {
  const { rig, bone, run } = dressed();
  run(motion({ move: 1 }));
  rig.group.updateMatrixWorld(true);
  const grip = new THREE.Vector3().setFromMatrixPosition(rig.sockets.gripL.matrixWorld), hand = new THREE.Vector3().setFromMatrixPosition(bone("LeftHand").matrixWorld);
  assert.ok(grip.distanceTo(hand) < 0.15, `grip ${grip.distanceTo(hand).toFixed(3)} m from the hand`);
});

test("every mapped bone is on the shipped hero, and so are the cape's", () => {
  const names = new Set(glb("shared_player_archer_a.glb").nodes.map((n: { name: string }) => n.name));
  for (const e of SKIN_MAP) assert.ok(names.has(e.m), e.m);
  for (const n of ["cape_1", "cape_2", "cape_3"]) assert.ok(names.has(n), n);
});

test("an outfit is one geometry, made once", () => {
  const scene = new THREE.Group();
  for (const n of ["chest_iron", "feet_iron", "feet_steel"]) { const m = new THREE.Mesh(new THREE.BoxGeometry()); m.name = n; scene.add(m); }
  const kit = { scene, clips: new Map() }, worn = { chest: "iron", feet: "iron" } as Partial<Record<(typeof SLOTS)[number], ArmourStyle>>;
  const g = outfitGeometry(kit, worn)!;
  assert.equal(g.index!.count / 3, 24);
  assert.equal(outfitGeometry(kit, worn), g);
});

test("a held weapon sits in the curled fingers and a shield below the elbow, not at the joints", () => {
  const { rig, skin, bone, run } = dressed();
  const shield = new THREE.Object3D();
  skin.holder("foreL")!.add(shield);
  run(motion());
  rig.group.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const grip = at(rig.sockets.gripR).sub(at(bone("RightHand"))), along = dir(bone("RightForeArm"), bone("RightHand"));
  assert.ok(grip.dot(along) > 0.06, `past the wrist: ${grip.dot(along).toFixed(3)}`);
  const down = at(shield).sub(at(bone("LeftForeArm"))).dot(dir(bone("LeftForeArm"), bone("LeftHand")));
  assert.ok(down > 0.12 && down < 0.25, `shield ${down.toFixed(3)} m down the forearm`);
});
