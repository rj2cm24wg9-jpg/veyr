import * as THREE from "three";
import { surface } from "../../engine/surface.ts";
import { BOSSES } from "../../data/bosses.ts";
import { GRAVE_KING_BODY } from "../../engine/beasts.ts";
import { tierModelUrl } from "../../engine/lowTier";
import type { Boss, BossEnv } from "../bossapi";
import { Finlay } from "./finlay";

/**
 * The Grave King (design bible 6.4). He fights as a dead captain of an older war: the same
 * three-phase duel as Finlay, his plate gone grave-green, his court's rite in phase three.
 */

export function createGraveKing(env: BossEnv, parent: THREE.Object3D): Boss {
  const b = new Finlay(env, parent, BOSSES.grave_king, { weapon: "wpn_grave_blade", phases: ["", "The king", "Crown cracked", "The court rises"], greeting: "Kneel. Everyone does, in the end." });
  b.plateMat.color.setHex(0xb8c4b0);
  b.plateMat.emissive = new THREE.Color(0x0e2a18);
  b.mat.color.setHex(0xa8b8a8);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.12, 0.08, 7, 1, true),
    surface({ roughness: 0.42, metalness: 0.8, color: 0xb8a56c, emissive: 0x2a3a1a, side: THREE.DoubleSide }),
  );
  crown.position.set(0, 0.25, 0);
  b.helm.add(crown);
  // the king sculpted whole, robed and crowned, his staff in his own hand (engine/beasts.ts); the code-built body stays as the fallback
  const body = tierModelUrl(GRAVE_KING_BODY);
  b.wear(body, body, 2.35, 0xffffff, undefined, { native: 1.72, head: 1 });
  return b;
}
