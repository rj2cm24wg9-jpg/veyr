import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ARMOUR_STYLES, ARM_COL, buildHuman, buildRealisticHuman, type ArmourLook, type ArmourStyle, type Rig } from "./rig.ts";
import * as realskin from "./realskin.ts";
import { armourCode, armourFromCode, armourLook } from "../play/gear.ts";
import type { ItemDef } from "../data/items.ts";

function fakeMeshy(): THREE.Group {
  const scene = new THREE.Group();
  const arm = new THREE.Object3D();
  arm.name = "Armature";
  arm.scale.setScalar(0.01);
  scene.add(arm);
  const bones = new Map<string, THREE.Bone>();
  const add = (name: string, parent: string | null, world: [number, number, number]) => {
    const bone = new THREE.Bone();
    bone.name = "mixamorig:" + name;
    const p = parent ? bones.get(parent)! : null;
    (p ?? arm).add(bone);
    arm.updateMatrixWorld(true);
    bone.position.copy((p ?? arm).worldToLocal(new THREE.Vector3(...world).multiplyScalar(0.01)));
    bones.set(name, bone);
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
    add(side + "ToeBase", side + "Foot", [sx * 10, 8, 10]);
  }
  const geo = new THREE.BoxGeometry(0.4, 1.8, 0.3).translate(0, 0.9, 0);
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  const count = geo.getAttribute("position").count;
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(new Float32Array(count * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4));
  scene.add(mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([...bones.values()]));
  return scene;
}

function setup(style?: ArmourStyle) {
  const armour: ArmourLook | undefined = style
    ? { head: style, chest: style, hands: style, legs: style, feet: style }
    : undefined;
  const rig = buildRealisticHuman({
    skin: 0xc9a07c,
    hair: 0x3a2a1a,
    hairStyle: "short",
    shirt: 0x555555,
    coat: 0x444444,
    trousers: 0x333333,
    boots: 0x222222,
    armour,
    keepArmour: true,
  });
  const model = fakeMeshy();
  const hero = model.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
  const sourceGeometry = hero.geometry;
  const sourcePositions = [...hero.geometry.getAttribute("position").array];
  const skin = new realskin.RealSkin(rig, model);
  rig.group.updateMatrixWorld(true);
  skin.armour?.skeleton.update();
  return { rig, skin, hero, sourceGeometry, sourcePositions };
}

function triangleCount(geo: THREE.BufferGeometry): number {
  return (geo.index?.count ?? geo.getAttribute("position").count) / 3;
}

function boundaryEdges(geo: THREE.BufferGeometry): number {
  const positions = geo.getAttribute("position");
  const positionOnly = new THREE.BufferGeometry();
  positionOnly.setAttribute("position", positions.clone());
  positionOnly.setIndex(geo.index ? geo.index.clone() : [...Array(positions.count).keys()]);
  const welded = mergeVertices(positionOnly, 1e-4);
  const index = welded.index!;
  const counts = new Map<string, number>();
  for (let i = 0; i < index.count; i += 3) {
    for (const [a, b] of [[index.getX(i), index.getX(i + 1)], [index.getX(i + 1), index.getX(i + 2)], [index.getX(i + 2), index.getX(i)]] as const) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.values()].filter((n) => n < 2).length;
}

function partPoints(mesh: THREE.SkinnedMesh, rig: Rig, part: NonNullable<Rig["armour"]>[number]): THREE.Vector3[] {
  const parts = rig.armour!;
  let start = 0;
  for (const current of parts) {
    if (current === part) break;
    start += current.geo.getAttribute("position").count;
  }
  const count = part.geo.getAttribute("position").count;
  const index = mesh.geometry.getAttribute("skinIndex");
  const weights = mesh.geometry.getAttribute("skinWeight");
  const mappedBone = realskin.SKIN_MAP.find((entry) => entry.p === part.bone)?.m;
  assert.ok(mappedBone, `${part.bone} maps onto the hero skeleton`);
  const boneIndex = mesh.skeleton.bones.findIndex((b) => b.name === mappedBone);
  assert.notEqual(boneIndex, -1);
  const bone = mesh.skeleton.bones[boneIndex];
  bone.updateWorldMatrix(true, false);
  const points: THREE.Vector3[] = [];
  const point = new THREE.Vector3();
  for (let i = start; i < start + count; i++) {
    if (index.getX(i) !== boneIndex || weights.getX(i) < 0.5) continue;
    mesh.getVertexPosition(i, point);
    mesh.localToWorld(point);
    points.push(bone.worldToLocal(point.clone()));
  }
  return points;
}

function partBounds(rig: Rig, part: NonNullable<Rig["armour"]>[number]): THREE.Box3 {
  const bone = rig.bones[part.bone];
  bone.updateWorldMatrix(true, false);
  const positions = part.geo.getAttribute("position");
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) bounds.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(bone.matrixWorld));
  return bounds;
}

function principalAxis(points: THREE.Vector3[]): THREE.Vector3 {
  const mean = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
  const c = Array.from({ length: 3 }, () => [0, 0, 0]);
  for (const p of points) {
    const d = p.clone().sub(mean).toArray();
    for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) c[r][col] += d[r] * d[col];
  }
  let axis = new THREE.Vector3(0.37, 0.51, 0.78).normalize();
  for (let i = 0; i < 48; i++) {
    axis.set(
      c[0][0] * axis.x + c[0][1] * axis.y + c[0][2] * axis.z,
      c[1][0] * axis.x + c[1][1] * axis.y + c[1][2] * axis.z,
      c[2][0] * axis.x + c[2][1] * axis.y + c[2][2] * axis.z,
    ).normalize();
  }
  return axis;
}

test("every armour style stays within the triangle budget and each piece is closed", (t) => {
  for (const style of ARMOUR_STYLES) {
    const { rig, skin } = setup(style);
    const parts = rig.armour!;
    const allTris = parts.reduce((sum, p) => sum + triangleCount(p.geo), 0);
    const handFootTris = parts.filter((p) => /^(hand|foot)[LR]$/.test(p.bone)).reduce((sum, p) => sum + triangleCount(p.geo), 0);
    t.diagnostic(`${style}: ${allTris} tris full set; ${handFootTris} hands+feet`);
    assert.ok(allTris <= 3000, `${style}: ${allTris} > 3000`);
    assert.ok(handFootTris <= 600, `${style}: hands+feet ${handFootTris} > 600`);
    for (const part of parts) {
      assert.ok(!(part.geo instanceof THREE.BoxGeometry), `${style}/${part.bone} uses a box slab`);
      assert.equal(boundaryEdges(part.geo), 0, `${style}/${part.bone} has a boundary edge`);
    }
    skin.dispose();
  }
});

test("the merged hero armour carries per-vertex PBR values for leather and steel", () => {
  for (const [style, expectedMetalness] of [["leather", 0], ["iron", 0], ["steel", 0.45]] as const) {
    const { skin } = setup(style);
    const mesh = skin.armour!;
    assert.ok(mesh, `${style} armour is merged`);
    const pbr = mesh.geometry.getAttribute("pbr");
    assert.ok(pbr, "merged armour has its pbr attribute");
    const bone = mesh.skeleton.bones.findIndex((b) => b.name === "mixamorig:Spine2");
    const indices = mesh.geometry.getAttribute("skinIndex");
    const weights = mesh.geometry.getAttribute("skinWeight");
    const chest = [];
    for (let i = 0; i < indices.count; i++) {
      if (indices.getX(i) === bone && weights.getX(i) >= 0.5) chest.push(pbr.getY(i));
    }
    assert.ok(chest.length, `${style} chest vertices exist`);
    for (const value of chest) assert.ok(Math.abs(value - expectedMetalness) < 1e-6, `${style} chest metalness ${value}`);
    skin.dispose();
  }
});

test("the glove follows hand +Y and the boot follows Foot to ToeBase", () => {
  for (const style of ARMOUR_STYLES) {
    const { rig, skin } = setup(style);
    const mesh = skin.armour!;
    for (const side of ["Left", "Right"]) {
      const hand = mesh.skeleton.bones.find((b) => b.name === `mixamorig:${side}Hand`)!;
      const glovePart = rig.armour!.find((p) => p.bone === `hand${side === "Left" ? "L" : "R"}`)!;
      const gloveAxis = principalAxis(partPoints(mesh, rig, glovePart));
      assert.ok(Math.abs(gloveAxis.y) >= Math.cos(Math.PI / 18), `${style}/${side} glove axis ${gloveAxis.toArray()}`);
      const foot = mesh.skeleton.bones.find((b) => b.name === `mixamorig:${side}Foot`)!;
      const toe = mesh.skeleton.bones.find((b) => b.name === `mixamorig:${side}ToeBase`)!;
      const footPart = rig.armour!.find((p) => p.bone === `foot${side === "Left" ? "L" : "R"}`)!;
      const footAxis = principalAxis(partPoints(mesh, rig, footPart));
      const expected = toe.position.clone().normalize();
      assert.ok(Math.abs(footAxis.dot(expected)) >= Math.cos(Math.PI / 18), `${style}/${side} boot axis ${footAxis.toArray()} vs ${expected.toArray()}`);
    }
    skin.dispose();
  }
});

test("torso, shoulder and wrist armour overlaps its adjoining plates", () => {
  for (const style of ARMOUR_STYLES) {
    const { rig, skin } = setup(style);
    const parts = rig.armour!;
    const chest = parts.find((part) => part.bone === "chest")!;
    const skirt = parts.find((part) => part.bone === "hips")!;
    if (!chest || !skirt) {
      skin.dispose();
      assert.ok(chest && skirt, `${style} chest and skirt armour are present`);
    }
    const overlap = partBounds(rig, skirt).max.y - partBounds(rig, chest).min.y;
    assert.ok(overlap >= 0.03, `${style} chest/skirt overlap is ${(overlap * 100).toFixed(1)} cm`);
    const shoulder = parts.filter((part) => part.bone === "chest").map((part) => partBounds(rig, part)).reduce((all, box) => all.union(box), new THREE.Box3());
    for (const side of ["L", "R"]) {
      const arm = parts.find((part) => part.bone === `arm${side}`)!;
      const armBounds = partBounds(rig, arm);
      const shoulderOverlap = Math.min(armBounds.max.y, shoulder.max.y) - Math.max(armBounds.min.y, shoulder.min.y);
      assert.ok(shoulderOverlap >= 0.03, `${style}/${side} arm/shoulder overlap is ${(shoulderOverlap * 100).toFixed(1)} cm`);
      const forearm = parts.find((part) => part.bone === `fore${side}`)!;
      const glove = parts.find((part) => part.bone === `hand${side}`)!;
      assert.ok(!partBounds(rig, forearm).intersect(partBounds(rig, glove)).isEmpty(), `${style}/${side} forearm/glove cuff has a gap`);
    }
    skin.dispose();
  }
});

test("tuckUnderArmour moves outside vertices to the inset and preserves inside or uncovered vertices", () => {
  type Segment = { bone: number; a: THREE.Vector3; b: THREE.Vector3; adjacent?: readonly number[] };
  type Tuck = (
    heroPos: Float32Array,
    skinIndex: THREE.BufferAttribute,
    skinWeight: THREE.BufferAttribute,
    armourPos: Float32Array,
    armourIndex: Uint16Array | Uint32Array | null,
    armourSkinIndex: THREE.BufferAttribute,
    armourSkinWeight: THREE.BufferAttribute,
    segments: readonly Segment[],
    inset?: number,
  ) => Float32Array;
  const tuck = (realskin as unknown as { tuckUnderArmour?: Tuck }).tuckUnderArmour;
  assert.equal(typeof tuck, "function", "RealSkin exports the pure tuck function");

  const skinIndex = new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4);
  const skinWeight = new THREE.Float32BufferAttribute([1, 0, 0, 0], 4);
  const unchanged = (actual: Float32Array, expected: number[]) => {
    assert.ok(actual.every((value, i) => Math.abs(value - expected[i]) < 1e-7), `expected ${expected}, got ${[...actual]}`);
  };
  const segment = [{ bone: 0, a: new THREE.Vector3(0, -0.3, 0), b: new THREE.Vector3(0, 0.3, 0), adjacent: [0] }];
  const sphere = new THREE.SphereGeometry(0.1, 24, 16);
  const spherePos = new Float32Array(sphere.getAttribute("position").array);
  const sphereIndex = sphere.index!.array as Uint16Array | Uint32Array;
  const armourSkinIndex = new THREE.Uint16BufferAttribute(new Uint16Array(sphere.getAttribute("position").count * 4), 4);
  const armourSkinWeight = new THREE.Float32BufferAttribute(new Float32Array(sphere.getAttribute("position").count * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4);
  const outside = tuck!(
    new Float32Array([0.12, 0, 0]),
    skinIndex,
    skinWeight,
    spherePos,
    sphereIndex,
    armourSkinIndex,
    armourSkinWeight,
    segment,
  );
  assert.ok(Math.abs(outside[0] - 0.094) < 1e-4, `outside radius became ${outside[0]}`);

  const inside = tuck!(
    new Float32Array([0.08, 0, 0]),
    skinIndex,
    skinWeight,
    spherePos,
    sphereIndex,
    armourSkinIndex,
    armourSkinWeight,
    segment,
  );
  unchanged(inside, [0.08, 0, 0]);

  const cap = new THREE.SphereGeometry(0.1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 3);
  const capPos = new Float32Array(cap.getAttribute("position").array);
  const capIndex = cap.index!.array as Uint16Array | Uint32Array;
  const capSkinIndex = new THREE.Uint16BufferAttribute(new Uint16Array(cap.getAttribute("position").count * 4), 4);
  const capSkinWeight = new THREE.Float32BufferAttribute(new Float32Array(cap.getAttribute("position").count * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4);
  const miss = tuck!(
    new Float32Array([0.12, 0, 0]),
    skinIndex,
    skinWeight,
    capPos,
    capIndex,
    capSkinIndex,
    capSkinWeight,
    segment,
  );
  unchanged(miss, [0.12, 0, 0]);

  const noArmour = tuck!(
    new Float32Array([0.12, 0, 0]),
    skinIndex,
    skinWeight,
    new Float32Array(),
    null,
    new THREE.Uint16BufferAttribute([], 4),
    new THREE.Float32BufferAttribute([], 4),
    segment,
  );
  unchanged(noArmour, [0.12, 0, 0]);
});

test("without a helm, RealSkin leaves cached hero geometry untouched", () => {
  const { hero, skin, sourceGeometry, sourcePositions } = setup();
  assert.strictEqual(hero.geometry, sourceGeometry);
  assert.deepEqual([...hero.geometry.getAttribute("position").array], sourcePositions);
  skin.dispose();
});

test("armour tucking swaps a private hero position attribute and records its build time", () => {
  const { hero, skin, sourceGeometry } = setup("leather");
  assert.notStrictEqual(hero.geometry, sourceGeometry);
  assert.notStrictEqual(hero.geometry.getAttribute("position"), sourceGeometry.getAttribute("position"));
  const result = hero.geometry.userData.armourTuck;
  assert.ok(result);
  assert.equal(result.lookCode, JSON.stringify({
    armour: { head: "leather", chest: "leather", hands: "leather", legs: "leather", feet: "leather" },
    frame: 1,
    headScale: 0.92,
    height: 1.8,
  }));
  assert.ok(Number.isFinite(result.uncachedMs) && result.uncachedMs >= 0);
  skin.dispose();
});

test("a hero vertex with no plate in front of it is pressed onto a plate it sits over, but not past an open edge", () => {
  const tuck = (realskin as unknown as { tuckUnderArmour: (...a: unknown[]) => Float32Array }).tuckUnderArmour;
  const skinIndex = new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4);
  const skinWeight = new THREE.Float32BufferAttribute([1, 0, 0, 0], 4);
  // one plate in the plane x = 0.1, 0.3 m tall and wide, facing the bone's axis (x = 0)
  const plate = new Float32Array([0.1, -0.15, -0.15, 0.1, 0.15, -0.15, 0.1, 0, 0.15]);
  const idx = new Uint16Array([0, 1, 2]);
  const ai = new THREE.Uint16BufferAttribute(new Uint16Array(12), 4);
  const aw = new THREE.Float32BufferAttribute(new Float32Array(12).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4);
  const segment = [{ bone: 0, a: new THREE.Vector3(0, -0.3, 0), b: new THREE.Vector3(0, 0.3, 0), adjacent: [0] }];
  // over the plate but offset sideways, so no ray from the axis crosses it: the vertex is pulled to the plate's plane
  const over = tuck(new Float32Array([0.13, 0.12, -0.12]), skinIndex, skinWeight, plate, idx, ai, aw, [{ ...segment[0], a: new THREE.Vector3(0, -0.3, 0.4), b: new THREE.Vector3(0, 0.3, 0.4) }]);
  assert.ok(over[0] < 0.1, `pressed onto the plate: x = ${over[0]}`);
  // well off the plate's edge: left alone
  const off = tuck(new Float32Array([0.13, 0.12, 0.9]), skinIndex, skinWeight, plate, idx, ai, aw, segment);
  assert.ok(Math.abs(off[0] - 0.13) < 1e-7 && Math.abs(off[2] - 0.9) < 1e-7, "a vertex past the plate is not moved");
});

test("every chest armour carries a waist band on the spine bone, closing the gap between chest plate and hip skirt", () => {
  for (const style of ["leather", "iron", "steel", "hound", "bk"] as const) {
    const rig = buildHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222, armour: { chest: style }, keepArmour: true });
    const spine = rig.armour!.filter((p) => p.bone === "spine");
    assert.ok(spine.length >= 1, `${style}: no spine part`);
    const box = new THREE.Box3();
    for (const p of spine) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
    assert.ok(box.min.y < 0.03 && box.max.y > 0.21, `${style}: waist band y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)} (hero belly spans 0.03 to 0.21)`);
    assert.ok(box.max.x > 0.21 && box.max.z > 0.22, `${style}: band ${box.max.x.toFixed(2)} x ${box.max.z.toFixed(2)} narrower than the hero's belly`);
  }
});

test("leg armour is a short skirt over separate legs, not a gown to the shins", () => {
  for (const style of ARMOUR_STYLES) {
    const { rig, skin } = setup(style);
    const hips = rig.armour!.filter((part) => part.bone === "hips").map((part) => partBounds(rig, part)).reduce((all, box) => all.union(box), new THREE.Box3());
    const thigh = partBounds(rig, rig.armour!.find((part) => part.bone === "thighL")!);
    assert.ok(hips.min.y > thigh.min.y + 0.05, `${style} skirt ends ${(hips.min.y - thigh.min.y).toFixed(2)} above the knee end of the thigh plate`);
    for (const side of ["L", "R"]) assert.ok(rig.armour!.some((part) => part.bone === `shin${side}`), `${style} covers shin${side}`);
    skin.dispose();
  }
});

test("iron reads in dim light: lighter than leather, still well below steel", () => {
  const light = (hex: number) => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
  assert.ok(light(ARM_COL.iron.base) > 135 && light(ARM_COL.iron.base) > light(ARM_COL.leather.base) + 30);
  assert.ok(light(ARM_COL.steel.base) - light(ARM_COL.iron.base) > 30);
});


test("black iron is dark but not a silhouette: below iron, with edges and gold that stand out", () => {
  const light = (hex: number) => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
  const { base, trim, accent } = ARM_COL.bk;
  assert.ok(light(base) > 60 && light(ARM_COL.iron.base) - light(base) > 50, "a charcoal, well under iron");
  assert.ok((base & 255) > ((base >> 16) & 255), "cool violet, not brown");
  assert.ok(light(trim) - light(base) > 25 && light(accent) - light(base) > 70, "edges and gold read against it");
});

test("grave iron is its own armour: moss iron and bone, not the Black Knight's charcoal and gold", () => {
  const worn = (slot: string) => ({ id: `arm_gi_${slot}`, kind: "armour", slot }) as ItemDef;
  const look = armourLook(["head", "chest", "hands", "legs", "feet"].map(worn));
  assert.deepEqual(look, { head: "grave", chest: "grave", hands: "grave", legs: "grave", feet: "grave" });
  assert.deepEqual(armourFromCode(armourCode(look)), look, "and other players receive it");
  const { base, trim } = ARM_COL.grave;
  assert.ok(((base >> 8) & 255) > ((base >> 16) & 255) && ((base >> 8) & 255) > (base & 255), "green iron");
  assert.ok(((trim >> 16) & 255) > 170, "bone trim");
  const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;
  const parts = (l: ArmourLook) => buildHuman({ ...LOOK, armour: l, keepArmour: true }).armour!.length;
  assert.ok(parts(look) !== parts({ head: "bk", chest: "bk", hands: "bk", legs: "bk", feet: "bk" }), "its own shape");
});

test("the hero's hands carry on in line with the forearms instead of sticking out sideways", () => {
  for (const style of [undefined, "steel", "leather"] as const) {
    const { rig, skin } = setup(style);
    const bones = new Map<string, THREE.Bone>();
    skin.root.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name.replace("mixamorig:", ""), o as THREE.Bone); });
    const at = (n: string) => bones.get(n)!.getWorldPosition(new THREE.Vector3());
    const restHand = new Map(["Left", "Right"].map((s) => [s, bones.get(s + "ForeArm")!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get(s + "Hand")!.getWorldQuaternion(new THREE.Quaternion()))]));
    for (const [arm, fore] of [[0, 0], [0.6, -0.9], [-0.8, -1.4]] as const) {
      for (const s of ["L", "R"]) { rig.bones["arm" + s].rotation.x = arm; rig.bones["fore" + s].rotation.x = fore; }
      rig.group.updateMatrixWorld(true);
      skin.sync();
      for (const s of ["Left", "Right"]) {
        const now = bones.get(s + "ForeArm")!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get(s + "Hand")!.getWorldQuaternion(new THREE.Quaternion()));
        const bend = now.angleTo(restHand.get(s)!) * 180 / Math.PI;
        assert.ok(bend < 12, `${style ?? "no armour"}/${s}: wrist bent ${bend.toFixed(0)} degrees from the way it was modelled`);
        assert.ok(at(s + "Hand").distanceTo(at(s + "ForeArm")) > 0.1);
      }
    }
    skin.dispose();
  }
});
