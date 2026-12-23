import * as THREE from "three";
import type { Rig } from "../engine/rig";

// Village Wool (arm_cloth), the tunic every new character wakes in. The hero model already wears a fitted tunic, hood and
// cloak, dyed green: wool is those same clothes undyed, so it moves with the body, never clips and costs no triangles or
// draw calls. Only the green cloth changes; skin, leather, metal and the bow keep their colours.

/** The undyed wool, for the clothes of a body that has no texture (first-person sleeves, the code-built fallback). */
export const WOOL_COAT = 0x8c7a5c;

const undyed = new WeakMap<THREE.Material, THREE.Material>();

function woolOf(base: THREE.Material): THREE.Material {
  const hit = undyed.get(base);
  if (hit) return hit;
  const mat = base.clone();
  // one material per hero material for the session, like the hero's own
  mat.userData = { ...base.userData, owner: "shared" };
  mat.onBeforeCompile = (shader) => {
    // the hero's texture is its emissive map as well, so both are undyed
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
vec3 undye(vec3 c) {
  float green = 1.0 - max(c.r, c.b) / max(c.g, 0.001); // relative, so shaded folds count too
  float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, vec3(1.25, 0.98, 0.66) * light, smoothstep(0.03, 0.14, green));
}`)
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = undye(diffuseColor.rgb);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = undye(totalEmissiveRadiance);");
  };
  mat.customProgramCacheKey = () => "village-wool";
  undyed.set(base, mat);
  return mat;
}

/** What is drawn on a body, for the browser checks: is it wool, does it wear armour plates, and what is in which hand. */
export function drawnGear(rig: Rig, held: THREE.Object3D | null) {
  let wool = false, plates = false, hand = "";
  rig.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name === "real-skin-armour") plates = true;
    else if ([m.material].flat().some((x) => x.customProgramCacheKey() === "village-wool")) wool = true;
  });
  for (let o = held?.parent; o && !hand; o = o.parent) hand = o === rig.sockets.gripR ? "right" : o === rig.sockets.gripL ? "left" : "";
  return { wool, plates, hand, held: held?.name ?? "" };
}

/** Turns a hero body's green clothes to wool. Call it on that wearer's own clone of the model. */
export function wearWool(body: THREE.Object3D) {
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === "real-skin-armour") return;
    m.material = Array.isArray(m.material) ? m.material.map(woolOf) : woolOf(m.material);
  });
}
