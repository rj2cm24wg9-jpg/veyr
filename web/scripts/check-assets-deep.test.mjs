// GATE-02: the second tier of the asset gate (scale, uv, material, rig, attach, licence) rejects each defect it names and
// passes a sound model. Pure JSON fixtures: no geometry is decoded by the gate, so none is needed here.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkAssets, credited } from "./check-assets.mjs";
import { attachChecks, deepGlb, rigChecks } from "./lib/glb-deep.mjs";
import { glb, good, write } from "./fixtures/asset-gate/make.mjs";

const acc = (type, count, extra = {}) => ({ type, count, componentType: 5126, ...extra });
const sound = () => ({
  asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, material: 0 }] }],
  materials: [{ name: "m", pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }], images: [{ bufferView: 0, mimeType: "image/ktx2" }],
  accessors: [acc("VEC3", 3), acc("VEC3", 3), acc("VEC2", 3)],
});
const bounds = (e, lo = [-e[0] / 2, 0, -e[2] / 2]) => ({ lo, hi: lo.map((v, i) => v + e[i]) });
const run = (j, cls = "hero_prop", b = bounds([1, 1, 1]), path = "models/shared_prop_x_a.glb") => deepGlb({ json: j, bounds: b, cls, path }).map((f) => `${f.rule}: ${f.msg}`);
const has = (list, rule, text) => assert.ok(list.some((m) => m.startsWith(`${rule}:`) && m.includes(text)), `expected ${rule} "${text}" in\n${list.join("\n")}`);

// a rigged character: joints named, bind matrices present, skinned primitive, one clip
const rigged = () => {
  const j = sound();
  j.nodes = [{ mesh: 0, skin: 0 }, { name: "hips", children: [2] }, { name: "spine" }];
  j.scenes[0].nodes = [0, 1];
  j.meshes[0].primitives[0].attributes.JOINTS_0 = 3; j.meshes[0].primitives[0].attributes.WEIGHTS_0 = 4;
  j.accessors.push(acc("VEC4", 3, { max: [1, 1, 1, 1] }), acc("VEC4", 3), acc("MAT4", 2), acc("SCALAR", 2, { max: [1] }), acc("VEC4", 2));
  j.skins = [{ joints: [1, 2], inverseBindMatrices: 5 }];
  j.animations = [{ name: "Walk", samplers: [{ input: 6, output: 7 }], channels: [{ sampler: 0, target: { node: 1, path: "rotation" } }] }];
  return j;
};

test("a sound static model and a sound rigged character pass every rule", () => {
  assert.deepEqual(run(sound()), []);
  assert.deepEqual(run(rigged(), "npc", null), []);
});

test("scale: wrong unit, mirrored, zero-scaled and lying-down models are rejected", () => {
  has(run(sound(), "npc", bounds([0.3, 0.5, 0.3])), "scale", "outside 0.9–3.2 m");
  has(run(sound(), "tree", bounds([60, 90, 60])), "scale", "outside 1.2–35 m");
  assert.deepEqual(run(sound(), "npc", bounds([0.02, 0.03, 0.02])), [], "below 0.05 m is the first tier's pivot rule (not in metres)");
  has(run(sound(), "npc", bounds([1, 0.6, 1.8])), "scale", "lies down");
  has(run(sound(), "tree", bounds([4, 1, 1]), "models/over_tree_oak_a.glb"), "scale", "lies down");
  assert.deepEqual(run(sound(), "tree", bounds([4, 1, 1]), "models/over_tree_deadwood_a_lod1.glb"), [], "a tree named as fallen wood lies on the ground by design");
  has(run(sound(), "npc", bounds([1, 0.6, 1.8]), "models/shared_npc_deadwood_a.glb"), "scale", "lies down");
  const mirrored = sound(); mirrored.nodes[0].scale = [-1, 1, 1];
  has(run(mirrored), "scale", "mirrored");
  const flat = sound(); flat.nodes[0].scale = [1, 0, 1];
  has(run(flat), "scale", "zero or non-finite scale");
  // a wide creature or a flat rug is not "lying down": only upright classes are checked for it
  assert.deepEqual(run(sound(), "creature", bounds([2, 0.8, 1])), []);
});

test("uv: a textured material on a primitive without that UV set, and broken texture references, are rejected", () => {
  const noUv = sound(); delete noUv.meshes[0].primitives[0].attributes.TEXCOORD_0;
  has(run(noUv), "uv", "no TEXCOORD_0");
  const second = sound(); second.materials[0].pbrMetallicRoughness.baseColorTexture.texCoord = 1;
  has(run(second), "uv", "no TEXCOORD_1");
  const missingTex = sound(); missingTex.materials[0].pbrMetallicRoughness.baseColorTexture.index = 7;
  has(run(missingTex), "uv", "texture 7 does not exist");
  const noImage = sound(); noImage.textures = [{}];
  has(run(noImage), "uv", "no image source");
  const basisu = sound(); basisu.textures = [{ extensions: { KHR_texture_basisu: { source: 0 } } }];
  assert.deepEqual(run(basisu), [], "a KHR_texture_basisu source is a valid image source");
});

test("material: dead materials and images, unsupported extensions, lit meshes without normals, invisible and over-bright materials are rejected", () => {
  const dead = sound(); dead.materials.push({ name: "unused" }); dead.images.push({ bufferView: 1 });
  const d = run(dead); has(d, "material", "material 1 (unused) is not used"); has(d, "material", "image 1 is not used");
  const bad = sound(); bad.primitives; bad.meshes[0].primitives[0].material = 5;
  has(run(bad), "material", "material 5, which does not exist");
  const ext = sound(); ext.extensionsRequired = ["KHR_draco_mesh_compression"];
  has(run(ext), "material", "KHR_draco_mesh_compression");
  const noNormal = sound(); delete noNormal.meshes[0].primitives[0].attributes.NORMAL;
  has(run(noNormal), "material", "no NORMAL");
  assert.deepEqual(run(noNormal, "impostor", bounds([1, 1, 1]), "models/shared_tree_x_a_impostor.glb"), [], "an impostor billboard is not lit by the scene");
  const ghost = sound(); ghost.materials[0].pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 0];
  has(run(ghost), "material", "zero alpha");
  const glow = sound(); glow.materials[0].emissiveFactor = [1, 1, 1]; glow.materials[0].extensions = { KHR_materials_emissive_strength: { emissiveStrength: 40 } };
  has(run(glow), "material", "blooms white");
  const many = sound(); many.materials = Array.from({ length: 9 }, () => ({})); many.meshes[0].primitives = many.materials.map((_, i) => ({ attributes: { POSITION: 0, NORMAL: 1 }, material: i }));
  has(run(many), "material", "9 materials");
});

test("rig: skin, weights and clip defects are rejected", () => {
  const noIbm = rigged(); delete noIbm.skins[0].inverseBindMatrices;
  has(run(noIbm, "npc", null), "rig", "no inverseBindMatrices");
  const wrongIbm = rigged(); wrongIbm.accessors[5].count = 1;
  has(run(wrongIbm, "npc", null), "rig", "inverseBindMatrices holds 1 MAT4 for 2 joints");
  const dupe = rigged(); dupe.nodes[2].name = "hips";
  has(run(dupe, "npc", null), "rig", "duplicate joint names (hips)");
  const unnamed = rigged(); delete unnamed.nodes[2].name;
  has(run(unnamed, "npc", null), "rig", "unnamed joints");
  const noWeights = rigged(); delete noWeights.meshes[0].primitives[0].attributes.WEIGHTS_0;
  has(run(noWeights, "npc", null), "rig", "lacks WEIGHTS_0");
  const orphan = rigged(); delete orphan.nodes[0].skin;
  has(run(orphan, "npc", null), "rig", "no node skins it");
  const outOfRange = rigged(); outOfRange.accessors[3].max = [1, 2, 5, 1];
  has(run(outOfRange, "npc", null), "rig", "binds to joint 5 of a 2-joint skin");
  const tooMany = rigged(); tooMany.skins[0].joints = Array.from({ length: 129 }, () => 1);
  has(run(tooMany, "npc", null), "rig", "129 joints");
  const unnamedClip = rigged(); delete unnamedClip.animations[0].name;
  has(run(unnamedClip, "npc", null), "rig", "has no name");
  const ghostTarget = rigged(); ghostTarget.animations[0].channels[0].target.node = 99;
  has(run(ghostTarget, "npc", null), "rig", "animates node 99");
  const keys = rigged(); keys.accessors[7].count = 5;
  has(run(keys, "npc", null), "rig", "2 keys but 5 values");
  const still = rigged(); still.accessors[6].max = [0];
  has(run(still, "npc", null), "rig", "lasts 0 s");
  const pose = rigged(); pose.accessors[6].max = [0]; pose.accessors[6].count = 1; pose.accessors[7].count = 1;
  assert.deepEqual(run(pose, "npc", null), [], "a one-key pose clip (T-Pose) is legitimately 0 s long");
  const noSkin = rigged(); delete noSkin.skins; delete noSkin.nodes[0].skin; delete noSkin.meshes[0].primitives[0].attributes.JOINTS_0; delete noSkin.meshes[0].primitives[0].attributes.WEIGHTS_0;
  has(run(noSkin, "npc", null), "rig", "clips but no skin");
});

const lib = { isLibrary: true, targets: ["hips", "spine"], skinned: false, joints: [], clips: 2 };
test("rig: a clipless skinned character must carry the bones the shared clip libraries animate", () => {
  const ok = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_npc_a_a.glb", { skinned: true, joints: ["hips", "spine", "head"], clips: 0 }]]);
  assert.deepEqual(rigChecks(ok), []);
  const short = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_npc_b_a.glb", { skinned: true, joints: ["hips"], clips: 0 }]]);
  assert.match(rigChecks(short)[0].msg, /1 bones .* missing \(spine\)/);
  const alone = new Map([["models/shared_npc_c_a.glb", { skinned: true, joints: ["hips"], clips: 0 }]]);
  assert.match(rigChecks(alone)[0].msg, /no clip library/);
  const mixamo = { isLibrary: true, targets: ["mixamorig:Hips", "mixamorig:Spine"], joints: [], clips: 1 };
  const two = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_npc_anim_talk.glb", mixamo], ["models/shared_npc_e_a.glb", { skinned: true, joints: ["hips", "spine", "head"], clips: 0 }], ["models/shared_npc_f_a.glb", { skinned: true, joints: ["mixamorig:Hips", "mixamorig:Spine"], clips: 0 }]]);
  assert.deepEqual(rigChecks(two), [], "each library is its own rig family: fitting one of them is enough");
  const half = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_npc_anim_talk.glb", mixamo], ["models/shared_npc_g_a.glb", { skinned: true, joints: ["mixamorig:Hips"], clips: 0 }]]);
  assert.match(rigChecks(half)[0].msg, /1 bones that shared_npc_anim_talk\.glb animates are missing \(mixamorig:Spine\)/);
  const foreign = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_mob_x_a.glb", { skinned: true, joints: ["Bone_000", "Bone_001"], clips: 0 }]]);
  assert.match(rigChecks(foreign)[0].msg, /no bone name in common.*bind pose/);
  const own = new Map([["models/shared_npc_anim_a.glb", lib], ["models/shared_npc_d_a.glb", { skinned: true, joints: ["x"], clips: 3 }]]);
  assert.deepEqual(rigChecks(own), [], "a character with its own clips needs nothing from the libraries");
});

test("attach: held items are rigid and gripped at the origin; armour is skinned onto the hero skeleton", () => {
  const hero = { skinned: true, joints: ["hips", "spine", "hand.r"], bounds: null };
  const M = (entries) => new Map([["models/shared_player_archer_a.glb", hero], ...entries]);
  const sword = { skinned: false, bounds: { lo: [-0.1, 0, -0.03], hi: [0.1, 1, 0.03] } };
  assert.deepEqual(attachChecks(M([["models/shared_weapon_sword_a.glb", sword], ["models/shared_tool_axe_a.glb", sword]])), []);
  const msgs = (entries) => attachChecks(M(entries)).map((f) => f.msg).join("\n");
  assert.match(msgs([["models/shared_weapon_sword_a.glb", { skinned: true, joints: [], bounds: null }]]), /must not be skinned/);
  assert.match(msgs([["models/shared_weapon_sword_a.glb", { skinned: false, bounds: { lo: [-3, 0, -0.1], hi: [3, 90, 0.1] } }]]), /outside 0.15–2.5 m/);
  assert.match(msgs([["models/shared_weapon_sword_a.glb", { skinned: false, bounds: { lo: [0.4, 0, 0.4], hi: [0.6, 1, 0.6] } }]]), /grip \(origin\) is not under the model/);
  assert.match(msgs([["models/shared_shield_round_a.glb", { skinned: false, bounds: { lo: [-1.2, 0, -1.2], hi: [1.2, 0.2, 1.2] } }]]), /shield is 2.40 m long, outside 0.15–1.3 m/);
  assert.match(msgs([["models/shared_armour_plate_a.glb", { skinned: false, bounds: null, joints: [] }]]), /must be skinned/);
  assert.match(msgs([["models/shared_armour_plate_a.glb", { skinned: true, joints: ["hips", "tail"], bounds: null }]]), /joints tail are not on the hero skeleton/);
  assert.deepEqual(attachChecks(M([["models/shared_armour_plate_a.glb", { skinned: true, joints: ["hips", "spine"], bounds: null }]])), []);
});

test("licence: restricted licences never ship, and CC-BY and QAL files are credited", () => {
  const text = "- shared_prop_pie_a.glb — modified\n| `web/public/models/animal_*.glb` | Quaternius |\n";
  assert.ok(credited("models/shared_prop_pie_a.glb", text));
  assert.ok(credited("models/shared_prop_pie_a_lod1.glb", text), "a LOD is credited by its LOD0");
  assert.ok(credited("models/animal_wolf.glb", text), "a `models/animal_*.glb` pattern credits the pack");
  assert.ok(!credited("models/shared_prop_pie_b.glb", text));
  assert.ok(!credited("models/shared_prop_pie_a.glbx", text));
  const CCBY = "https://www.meshy.ai/terms-of-use,CC-BY-4.0,Meshy,2026-12-13,none,n,fixture";
  const gate = (licenceRow, credits) => {
    const root = mkdtempSync(join(tmpdir(), "asset-gate-"));
    try {
      const f = { files: { ...good.files, "models/shared_prop_pie_a.glb": glb({ tris: 1000 }) }, rows: [...good.rows, `models/shared_prop_pie_a.glb,${licenceRow},hero_prop,unknown,,near`], exceptions: [], extra: { ...good.extra, ...(credits ? { "CREDITS.md": credits } : {}) } };
      write(root, f);
      return checkAssets({ publicDir: join(root, "public"), registerPath: join(root, "ASSET_REGISTER.csv"), exceptionsPath: join(root, "ASSET_GATE_EXCEPTIONS.json"), decisionsPath: join(root, "DECISIONS.md"), repoRoot: root }).errors.filter((e) => e.rule === "licence" && e.path.endsWith("pie_a.glb")).map((e) => e.msg);
    } finally { rmSync(root, { recursive: true, force: true }); }
  };
  assert.match(gate(CCBY, null)[0], /CC-BY-4.0 requires attribution/);
  assert.deepEqual(gate(CCBY, "- shared_prop_pie_a.glb — Model created with Meshy\n"), []);
  assert.match(gate(CCBY.replace("CC-BY-4.0", "QAL-1.0"), null)[0], /QAL-1.0 requires attribution/);
  for (const l of ["CC-BY-NC-4.0", "CC-BY-ND-4.0", "CC-BY-SA-4.0", "GPL-3.0-only", "Non-commercial use only", "Personal use only"])
    assert.match(gate(CCBY.replace("CC-BY-4.0", l), "shared_prop_pie_a.glb")[0], /restricts commercial use/, l);
  for (const l of ["CC0-1.0", "MIT", "Apache-2.0", "Example Marketplace Licence", "ElevenLabs Terms of Service (paid plan)"]) assert.deepEqual(gate(CCBY.replace("CC-BY-4.0", l), "shared_prop_pie_a.glb"), [], l);
});
