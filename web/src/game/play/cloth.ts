import * as THREE from "three";
import type { Rig } from "../engine/rig";
import { armourFromCode, wearsWool } from "./gear.ts";

// EARLY-GEAR-01: the first two things worn on the chest, Village Wool (arm_cloth) and leather, are soft clothes. The hero
// model already wears a fitted tunic, hood and cloak, dyed green; these are those same clothes undyed, or in tanned leather,
// so they move with the body, never clip and cost no triangles or draw calls. Only the green cloth changes: skin, metal,
// straps and the bow keep their colours. Metal chests keep their plates, and so does the code-built fallback body.

export type Cloth = "wool" | "leather" | "";
const TINT: Record<Exclude<Cloth, "">, [number, number, number]> = { wool: [1.25, 0.98, 0.66], leather: [1.12, 0.66, 0.42] };

/** The undyed wool, for the clothes of a body that has no texture (first-person sleeves, the code-built fallback). */
export const WOOL_COAT = 0x8c7a5c;

export function clothOf(code: string | undefined): Cloth {
  return wearsWool(code) ? "wool" : armourFromCode(code).chest === "leather" ? "leather" : "";
}

const dyed: Record<string, WeakMap<THREE.Material, THREE.Material>> = { wool: new WeakMap(), leather: new WeakMap() };

function dye(base: THREE.Material, cloth: Exclude<Cloth, "">): THREE.Material {
  const hit = dyed[cloth].get(base);
  if (hit) return hit;
  const mat = base.clone();
  // one material per hero material for the session, like the hero's own
  mat.userData = { ...base.userData, owner: "shared" };
  mat.onBeforeCompile = (shader) => {
    // the hero's texture is its emissive map as well, so both are dyed
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
vec3 dyeCloth(vec3 c) {
  float green = 1.0 - max(c.r, c.b) / max(c.g, 0.001); // relative, so shaded folds count too
  float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, vec3(${TINT[cloth].map((v) => v.toFixed(3)).join(", ")}) * light, smoothstep(0.03, 0.14, green));
}`)
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = dyeCloth(diffuseColor.rgb);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = dyeCloth(totalEmissiveRadiance);");
  };
  mat.customProgramCacheKey = () => "cloth:" + cloth;
  dyed[cloth].set(base, mat);
  return mat;
}

/** the bones the chest piece is built on (engine/rig.ts armourParts) */
const CHEST_BONES = new Set(["spine", "chest", "armL", "armR"]);

/**
 * Dresses a hero body in the soft chest piece `code` names, if any. Call it before the body goes on the rig (RealSkin):
 * leather's rigid chest is left out there, because the dyed clothes are the jerkin. `body` is that wearer's own clone.
 */
export function wearCloth(rig: Rig, body: THREE.Object3D, code: string | undefined) {
  const cloth = clothOf(code);
  if (!cloth) return;
  if (cloth === "leather" && rig.armour) {
    rig.armour = rig.armour.filter((p) => !CHEST_BONES.has(p.bone));
    rig.armourCode = "soft-chest:" + rig.armourCode;
  }
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => dye(x, cloth)) : dye(m.material, cloth);
  });
}

/**
 * The code-built body under a hero skin draws no triangles but was still sent to the GPU as an empty draw. Off every layer it
 * is skipped, while its bones and all they carry (its children, on their own layers) still draw.
 */
export const skipHiddenBody = (rig: Rig) => rig.mesh.layers.disableAll();

/**
 * What is really drawn on a body, for the browser checks: which cloth, are there armour plates and on which bones, what is in
 * which hand, and what is strapped to the shield arm. All read from the body itself, never from what it was told to wear.
 */
export function drawnGear(rig: Rig, held: THREE.Object3D | null) {
  let cloth = "", plates = false, hand = "";
  const on = new Set<string>();
  rig.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name === "real-skin-armour") {
      plates = true;
      const bones = (m as THREE.SkinnedMesh).skeleton.bones, si = m.geometry.getAttribute("skinIndex");
      for (let i = 0; i < si.count; i++) on.add(bones[si.getX(i)].name.replace(/^mixamorig:?/, ""));
    }
    else for (const x of [m.material].flat()) if (x.customProgramCacheKey().startsWith("cloth:")) cloth = x.customProgramCacheKey().slice(6);
  });
  for (let o = held?.parent; o && !hand; o = o.parent) hand = o === rig.sockets.gripR ? "right" : o === rig.sockets.gripL ? "left" : "";
  // the hero skin moves whatever hangs on a bone into that bone's anchor
  const arm = rig.group.getObjectByName("skin-anchor:foreL") ?? rig.bones.foreL;
  let shields = 0;
  for (const c of arm.children) {
    let meshes = 0;
    if (!(c as THREE.Bone).isBone && c.visible) c.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) meshes++; });
    if (meshes) shields++;
  }
  return { cloth, plates, hand, held: held?.name ?? "", on: [...on].sort().join(" "), shields };
}
