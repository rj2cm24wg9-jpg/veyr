import * as THREE from "three";
import { surface } from "../../engine/surface.ts";
import { BOSSES } from "../../data/bosses.ts";
import { loadModel } from "../../engine/models";
import type { Boss, BossEnv } from "../bossapi";
import { Finlay } from "./finlay";

/**
 * The Grave King (design bible 6.4). He fights as a dead captain of an older war: the same
 * three-phase duel as Finlay, his plate gone grave-green, his court's rite in phase three.
 */
const SKELETON = "/models/skeleton_warrior.glb";
const REGALIA = "/models/shared_boss_graveking_regalia.glb";

export function createGraveKing(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Finlay(env, parent, BOSSES.grave_king, { weapon: "wpn_grave_blade", phases: ["", "The king", "Crown cracked", "The court rises"], greeting: "Kneel. Everyone does, in the end.", riteLine: "The graves remember you." });
  b.plateMat.color.setHex(0xb8c4b0);
  b.plateMat.emissive = new THREE.Color(0x0e2a18);
  b.mat.color.setHex(0xa8b8a8);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.12, 0.08, 7, 1, true),
    surface({ roughness: 0.42, metalness: 0.8, color: 0xb8a56c, emissive: 0x2a3a1a, side: THREE.DoubleSide }),
  );
  crown.position.set(0, 0.25, 0);
  b.helm.add(crown);
  // His regalia is his own (made in Blender, scripts/boss01): crown, high collar, pauldrons, split
  // breastplate, tassets, a cloak in rags, and the spears of the war that killed him still in his back.
  // If it cannot be fetched he still gets a crown, so he is never just another skeleton.
  loadModel(REGALIA).then(
    (kit) => b.wear(SKELETON, SKELETON, 2.35, 0xb8c8a8, (a) => a.regalia(kit, /_(Helmet|Cloak)$/)),
    () => b.wear(SKELETON, SKELETON, 2.35, 0xb8c8a8, (a) => a.crown(0xe0b84a, 0x6a4a10)),
  );
  return b;
}
