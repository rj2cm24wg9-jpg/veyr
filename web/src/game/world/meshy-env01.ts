import * as THREE from "three";
import { loadGobkit } from "../play/gobkit";
import { tag } from "../engine/tag";
import type { ModelTemplate } from "../engine/models";
import type { Colliders } from "./collide";

/**
 * MESHY-ENV-01 (visuals only): 37 Meshy library models (CC-BY-4.0, CREDITS.md) placed in the overworld.
 * 3 trees (apple, verdant, shrine — with Blender-Decimate LOD1/LOD2 + Cycles impostor each),
 * 6 crops, 7 rocks/crystals, 2 buildings (post set, timber gateway), 3 furniture pieces,
 * 5 crafting stations/blocks, 3 containers, 2 resources, 4 food props, 1 haystack, 1 stone bridge.
 * No new items, stats, AI, quests, spawns or saves. They load through the KTX2-aware loader
 * in play/gobkit.ts (their atlas is embedded KTX2).
 *
 *   trees     fixed spots at forest edges + the shrine clearing (40, 114)
 *   crops     patches on the Hearthfen west plots, beside the MESHY-20 pumpkins
 *   crystals  instanced scatter near the iron node (96, -15) and the river bank
 *   gateway   the east road out of Hearthfen (10, 1)
 *   bridge    a causeway over the creek at (18, 48) — the model is a flat crenellated
 *             deck with no arch (see the decimation proof), so it spans the creek,
 *             not the river; it does not replace the Broken Kingsbridge at (82, 0)
 *   beds      the camp clearing (-42, 96), a traveller's rest
 *   forge     the crafting yard beside the workbench (6.6, 15.5)
 *
 * Medium/High only (like MESHY-20): Low is over budget, so nothing is added there that
 * does not replace a model in the same role — and nothing here replaces a code-built
 * prop, so Low shows none of these. The code-built crate/hay/bench stay untouched.
 */
export const MESHYENV01 = {
  treeApple: "/models/over_tree_apple_a.glb",
  treeVerdant: "/models/over_tree_verdant_a.glb",
  treeShrine: "/models/over_tree_shrine_a.glb",
  cropRaspberry: "/models/over_crop_raspberry_a.glb",
  cropCarrot: "/models/over_crop_carrot_a.glb",
  cropPotato: "/models/over_crop_potato_a.glb",
  cropOnion: "/models/over_crop_onion_a.glb",
  cropGarlic: "/models/over_crop_garlic_a.glb",
  cropGrapevine: "/models/over_crop_grapevine_a.glb",
  crystalAmethyst: "/models/over_crystal_amethyst_a.glb",
  crystalInferno: "/models/over_crystal_inferno_a.glb",
  crystalTeal: "/models/over_crystal_teal_a.glb",
  crystalYellow: "/models/over_crystal_yellow_a.glb",
  rockBricks: "/models/over_rock_bricks_a.glb",
  rockGuardian: "/models/over_rock_guardian_a.glb",
  rockCave: "/models/over_rock_cave_a.glb",
  postSet: "/models/over_prop_posts_a.glb",
  bedFantasy: "/models/shared_prop_bed_a.glb",
  bedTimber: "/models/shared_prop_bed_b.glb",
  bowlWooden: "/models/shared_prop_bowl_a.glb",
  gateway: "/models/shared_prop_gateway_a.glb",
  forge: "/models/shared_prop_forge_a.glb",
  blockButcher: "/models/shared_prop_block_a.glb",
  blockStone: "/models/shared_prop_block_b.glb",
  blockStoneRugged: "/models/shared_prop_block_c.glb",
  blockStoneChipped: "/models/shared_prop_block_d.glb",
  crateStorage: "/models/shared_prop_crate_a.glb",
  cratesWeathered: "/models/shared_prop_crates_a.glb",
  bottleGreen: "/models/shared_prop_bottle_a.glb",
  oreIron: "/models/over_ore_iron_a.glb",
  gemSapphire: "/models/over_gem_sapphire_a.glb",
  fruitCherries: "/models/shared_prop_cherries_a.glb",
  fruitApple: "/models/shared_prop_apple_a.glb",
  milkCan: "/models/shared_prop_milkcan_a.glb",
  haystack: "/models/over_prop_haystack_a.glb",
  pie: "/models/shared_prop_pie_a.glb",
  bridge: "/models/over_bridge_stone_a.glb",
} as const;

type At = { x: number; z: number; yaw?: number; scale?: number };

/** the cached template's geometry and materials are shared by every clone: never disposed with a zone */
function share(t: ModelTemplate) {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
  });
}

export function buildMeshyEnv01(parent: THREE.Object3D, groundAt: (x: number, z: number) => number, col: Colliders, quality: "low" | "medium" | "high") {
  if (quality === "low") return; // see the header: Low shows none of them
  const root = new THREE.Group();
  root.name = "meshy-env01";
  const place = (o: THREE.Object3D, p: At, lift = 0) => {
    o.position.set(p.x, groundAt(p.x, p.z) + lift, p.z);
    o.rotation.y = p.yaw ?? 0;
    if (p.scale) o.scale.multiplyScalar(p.scale);
    return o;
  };
  const single = (url: string, p: At, radius = 0, lift = 0) =>
    loadGobkit(url).then((t) => {
      share(t);
      const o = place(tag(t.scene.clone(true), "prop", "over"), p, lift);
      root.add(o);
      if (radius) col.circle(p.x, p.z, radius);
      return o;
    }, () => null);
  const instanced = (url: string, spots: At[], radius = 0, lift = 0) =>
    loadGobkit(url).then((t) => {
      share(t);
      let mesh: THREE.Mesh | undefined;
      t.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
      if (!mesh) return;
      mesh.updateWorldMatrix(true, false);
      const im = tag(new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length), "prop", "over");
      im.castShadow = im.receiveShadow = true;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
      spots.forEach((p, i) => {
        s.setScalar(p.scale ?? 1);
        m.compose(new THREE.Vector3(p.x, groundAt(p.x, p.z) + lift, p.z), q.setFromAxisAngle(up, p.yaw ?? 0), s).multiply(mesh!.matrixWorld);
        im.setMatrixAt(i, m);
        if (radius) col.circle(p.x, p.z, radius * (p.scale ?? 1));
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      root.add(im);
    }, () => {});

  // Trees — fixed spots at the forest edge; the shrine tree stands in the shrine clearing
  void single(MESHYENV01.treeApple, { x: -34, z: 22, yaw: 0.7 }, 0.6);
  void single(MESHYENV01.treeApple, { x: 28, z: -20, yaw: 2.4 }, 0.6);
  // (-16, 32): the creek winds through z ~41 at this x, so the tree sits south of it, not in it
  void single(MESHYENV01.treeApple, { x: -16, z: 32, yaw: 4.1, scale: 0.9 }, 0.6);
  void single(MESHYENV01.treeVerdant, { x: -48, z: 70, yaw: 1.2 }, 0.6);
  void single(MESHYENV01.treeVerdant, { x: 30, z: 60, yaw: 3.5 }, 0.6);
  // (-60, 32): same creek fix — the creek is at z ~38 at this x
  void single(MESHYENV01.treeVerdant, { x: -60, z: 32, yaw: 5.2, scale: 0.9 }, 0.6);
  void single(MESHYENV01.treeShrine, { x: 40, z: 114, yaw: 0.4 }, 0.8);

  // Crops — patches on the Hearthfen west plots, beside the MESHY-20 pumpkins
  void instanced(MESHYENV01.cropRaspberry, [
    { x: -24, z: 2, yaw: 0.5 }, { x: -24.8, z: 2.6, yaw: 2.2, scale: 0.9 }, { x: -23.4, z: 2.9, yaw: 4.0, scale: 0.85 },
  ], 0.3, -0.02);
  void instanced(MESHYENV01.cropCarrot, [
    { x: -20, z: 9, yaw: 1.1 }, { x: -19.2, z: 9.5, yaw: 3.3, scale: 0.9 }, { x: -20.6, z: 9.8, yaw: 5.0 },
  ], 0.25, -0.02);
  void instanced(MESHYENV01.cropPotato, [
    { x: -24, z: 10, yaw: 0.2 }, { x: -23.2, z: 10.6, yaw: 2.8, scale: 0.9 },
  ], 0.3, -0.02);
  void instanced(MESHYENV01.cropOnion, [
    { x: -19, z: 2, yaw: 1.7 }, { x: -18.4, z: 2.7, yaw: 4.4, scale: 0.9 }, { x: -19.6, z: 1.4, yaw: 0.6 },
  ], 0.25, -0.02);
  // garlic sits north of the MESHY-20 pumpkin patch (pumpkins at z 4.3–7.9), not in it
  void instanced(MESHYENV01.cropGarlic, [
    { x: -21, z: 10.8, yaw: 2.9 }, { x: -21.7, z: 11.4, yaw: 0.9, scale: 0.9 },
  ], 0.25, -0.02);
  void instanced(MESHYENV01.cropGrapevine, [
    { x: -25, z: 6, yaw: 0.8 }, { x: -25.8, z: 6.8, yaw: 3.1, scale: 0.9 },
  ], 0.5, -0.02);

  // Crystals — instanced scatter near the iron node and the river bank.
  // Spots are spread >= 2 m apart: the first draft had the amethyst and the
  // iron ore on the exact same spot (94, -13).
  void instanced(MESHYENV01.crystalAmethyst, [
    { x: 92, z: -11, yaw: 0.6 }, { x: 99, z: -18, yaw: 2.5, scale: 0.9 }, { x: 90, z: -19, yaw: 4.2, scale: 1.1 },
  ], 0.4);
  void instanced(MESHYENV01.crystalInferno, [
    { x: 89, z: -13, yaw: 1.4 }, { x: 97, z: -21, yaw: 3.8, scale: 0.9 },
  ], 0.4);
  void instanced(MESHYENV01.crystalTeal, [
    { x: 88, z: 8, yaw: 0.3 }, { x: 84, z: 14, yaw: 2.7, scale: 0.9 },
  ], 0.4);
  void instanced(MESHYENV01.crystalYellow, [
    { x: 94, z: -13, yaw: 2.2 }, { x: 92, z: -16, yaw: 5.1, scale: 0.9 },
  ], 0.35);
  void instanced(MESHYENV01.oreIron, [
    { x: 95, z: -11, yaw: 0.9 }, { x: 98, z: -16, yaw: 3.0, scale: 0.9 }, { x: 93, z: -20, yaw: 5.5 },
  ], 0.4);
  void instanced(MESHYENV01.gemSapphire, [
    { x: 96, z: -14, yaw: 1.0 }, { x: 99, z: -13, yaw: 4.0, scale: 0.9 },
  ], 0.3);

  // Rocks — the guardian stone watches the shrine path; the "cave entrance" has no
  // visible mouth (see the render), so it ships as a mossy rock outcrop at the hollow's edge
  void single(MESHYENV01.rockBricks, { x: 8.5, z: 17.5, yaw: 0.8 }, 0.5);
  void single(MESHYENV01.rockGuardian, { x: 36, z: 112, yaw: 2.2 }, 0.6);
  void single(MESHYENV01.rockCave, { x: -30, z: 140, yaw: Math.PI }, 0);

  // Buildings — post sets ring the village edge, the gateway stands on the east road
  void instanced(MESHYENV01.postSet, [
    { x: 24, z: 8, yaw: 0.4 }, { x: -24, z: -8, yaw: 1.8 }, { x: 8, z: 26, yaw: 3.0 },
    { x: -8, z: -26, yaw: 4.5 }, { x: 20, z: -16, yaw: 2.6 }, { x: -20, z: 16, yaw: 5.5 },
  ], 0.3);
  // gateway: the frame's plane is model XY (2.35 m wide on X, 0.43 m deep on Z),
  // so yaw pi/2 turns the opening to face along the east road (which runs on X)
  void single(MESHYENV01.gateway, { x: 10, z: 1, yaw: Math.PI / 2 }, 0.8);
  // the creek bridge: deck runs north-south across the creek (model spans X, so yaw π/2)
  void single(MESHYENV01.bridge, { x: 18, z: 48, yaw: Math.PI / 2 }, 0, 0.3);

  // Camp clearing — a traveller's rest
  void single(MESHYENV01.bedFantasy, { x: -43, z: 95, yaw: 0.8 }, 0.5);
  void single(MESHYENV01.bedTimber, { x: -41, z: 98, yaw: 2.4 }, 0.5);
  void single(MESHYENV01.haystack, { x: -44, z: 93, yaw: 1.1 }, 0.7);

  // Crafting yard — beside the workbench (6.6, 15.5)
  void single(MESHYENV01.forge, { x: 8.5, z: 16.5, yaw: -0.5 }, 0.8);
  void single(MESHYENV01.blockButcher, { x: 7.2, z: 17.8, yaw: 0.3 }, 0.5);
  void single(MESHYENV01.blockStone, { x: 9.5, z: 15.2, yaw: 1.2 }, 0.4);
  void single(MESHYENV01.blockStoneRugged, { x: 5.5, z: 17.5, yaw: 2.8 }, 0.4);
  void single(MESHYENV01.blockStoneChipped, { x: 10.2, z: 18.2, yaw: 4.0 }, 0.4);

  // Village storage + the market display: the smalls sit ON the storage crate
  // (top at 0.59 m: the crate is 0.98 m tall at its 0.6 scale), not on bare ground
  void single(MESHYENV01.crateStorage, { x: 3, z: 9, yaw: 0.6 }, 0.5);
  void single(MESHYENV01.cratesWeathered, { x: -7.5, z: -18.5, yaw: 1.4 }, 0.6);
  void single(MESHYENV01.bottleGreen, { x: 7.4, z: 15, yaw: 2.0 }, 0.2);
  void single(MESHYENV01.fruitCherries, { x: 3.1, z: 9.1, yaw: 0.5 }, 0, 0.59);
  void single(MESHYENV01.fruitApple, { x: 2.9, z: 8.9, yaw: 2.1 }, 0, 0.59);
  void single(MESHYENV01.milkCan, { x: 3.2, z: 8.8, yaw: 1.2 }, 0, 0.59);
  void single(MESHYENV01.pie, { x: 2.8, z: 9.2, yaw: 3.3 }, 0, 0.59);
  void single(MESHYENV01.bowlWooden, { x: 3.3, z: 9.2, yaw: 0.9 }, 0, 0.59);

  // the big haystack by the road east, beside the code-built hay at (55, 25)
  void single(MESHYENV01.haystack, { x: 58, z: 24, yaw: 0.3 }, 0.7);
  parent.add(root);
}
