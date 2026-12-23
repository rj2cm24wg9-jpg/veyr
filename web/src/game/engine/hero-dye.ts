import * as THREE from "three";
import type { HumanLook } from "./rig.ts";

/** The colours a modelled hero's textures were painted in; a look that keeps them is drawn untouched. */
export type HeroPaint = { skin: number; hair: number; cloak: number };

/** GLB material name (tools/asset-pipeline/warrior) to the part of the look that colours it. */
const PART: Record<string, keyof HeroPaint> = { skin_head: "skin", skin_body: "skin", hair: "hair", cloak: "cloak" };

/** one dyed material per source material and colour, shared by everyone who wears it (the palettes are small) */
const dyed = new Map<string, THREE.Material>();

/**
 * CHAR-WARRIOR-01: colour a clone of a modelled hero as its player chose. The textures stay; each part is multiplied by
 * chosen / painted, so its shading, scars and weave survive. Materials are cached and marked shared, never disposed.
 */
export function dyeHero(model: THREE.Object3D, look: Pick<HumanLook, "skin" | "hair" | "cloak" | "paint">): void {
  const paint = look.paint;
  if (!paint) return;
  const swap = (m: THREE.Material): THREE.Material => {
    const part = PART[m.name];
    const want = part && look[part];
    if (!part || want == null || want === paint[part]) return m;
    const key = `${m.uuid}:${want}`;
    let out = dyed.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!out) {
      out = (m as THREE.MeshStandardMaterial).clone();
      const to = new THREE.Color(want), from = new THREE.Color(paint[part]);
      out.color.r *= to.r / Math.max(from.r, 0.01);
      out.color.g *= to.g / Math.max(from.g, 0.01);
      out.color.b *= to.b / Math.max(from.b, 0.01);
      out.userData.owner = "shared";
      dyed.set(key, out);
    }
    return out;
  };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}
