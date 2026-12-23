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

/** The archer's own colours, which a look on the first coat and the default skin keeps: characters made so far do not change. */
export type ArcherPaint = { coat: number; skin: number };

/** linear brightness of the painted green cloth: a coat drawn at its swatch colour where the cloth is this bright */
const CLOTH_LUM = 0.11;

/** Per vertex, how much of it the head and neck carry (0..1): the face is the only skin the hooded archer shows. */
function headWeights(mesh: THREE.SkinnedMesh): void {
  const g = mesh.geometry;
  if (g.getAttribute("headW")) return;
  const at = mesh.skeleton.bones.map((b) => /Head|headfront|Neck/.test(b.name));
  const si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight");
  const out = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (at[si.getComponent(i, k)]) out[i] += sw.getComponent(i, k);
  g.setAttribute("headW", new THREE.BufferAttribute(out, 1));
}

/**
 * The Unmarked wears one hooded body with one painted texture. Its green cloth takes the chosen coat and its face the
 * chosen skin, in the shader, keeping the painted folds and shadow; leather, linen and metal stay as they are.
 */
export function dyeArcher(model: THREE.Object3D, look: Pick<HumanLook, "skin" | "coat" | "archer">): void {
  const paint = look.archer;
  if (!paint || (look.coat === paint.coat && look.skin === paint.skin)) return;
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
    headWeights(mesh);
    const src = mesh.material as THREE.MeshStandardMaterial;
    const key = `${src.uuid}:${look.coat}:${look.skin}`;
    let out = dyed.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!out) {
      out = src.clone();
      out.userData.owner = "shared";
      const uniforms = {
        uCoat: { value: new THREE.Color(look.coat) },
        uCoatOn: { value: look.coat === paint.coat ? 0 : 1 },
        uSkin: { value: new THREE.Color(1, 1, 1) },
      };
      const to = new THREE.Color(look.skin), from = new THREE.Color(paint.skin);
      uniforms.uSkin.value.setRGB(to.r / from.r, to.g / from.g, to.b / from.b);
      out.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float headW;\nvarying float vHeadW;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeadW = headW;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
uniform vec3 uCoat;
uniform float uCoatOn;
uniform vec3 uSkin;
varying float vHeadW;
vec3 archerDye(vec3 c) {
  float green = smoothstep(0.04, 0.22, (c.g - max(c.r, c.b)) / max(c.g, 0.001));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float face = smoothstep(0.25, 0.5, vHeadW) * (1.0 - green) * smoothstep(0.06, 0.16, lum);
  return mix(mix(c, c * uSkin, face), uCoat * (lum / CLOTH_LUM), green * uCoatOn);
}`.replace("CLOTH_LUM", CLOTH_LUM.toFixed(3)))
          // the body lights itself with its own texture as well, so both are dyed
          .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = archerDye(diffuseColor.rgb);")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = archerDye(totalEmissiveRadiance);");
      };
      out.customProgramCacheKey = () => "archer-dye";
      dyed.set(key, out);
    }
    mesh.material = out;
  });
}
