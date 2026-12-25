import * as THREE from "three";
import { lowTier } from "../engine/lowTier.ts";
import { decoderReady } from "../engine/ktx2.ts";

/**
 * What the shared foliage material draws besides painted leaves: scanned bark and rock on whatever carries `aBark`
 * (look/mesh.ts), moss where it would grow, and leaves that let the sun through. Medium and above; Low keeps its plain
 * patch and downloads nothing. One array texture, so it costs one sampler: normal x, y, tone (0.42 is the average), height.
 */
const URL = "textures/shared_tree_surface_array.ktx2";
const NEUTRAL = new Uint8Array(Array.from({ length: 4 }, () => [128, 128, 107, 128]).flat());

function placeholder() {
  const t = new THREE.DataArrayTexture(NEUTRAL, 1, 1, 4);
  t.needsUpdate = true;
  return t;
}
const scan: { value: THREE.Texture } = { value: placeholder() };
let asked = false;

/** Fetch the scan the first time a program that needs it is built. Until it lands, or if it never does, wood is plain. */
function fetchScan(renderer: THREE.WebGLRenderer | null | undefined) {
  if (asked || !renderer?.getContext) return;
  asked = true;
  void import("three/examples/jsm/loaders/KTX2Loader.js").then(async ({ KTX2Loader }) => {
    const loader = await decoderReady(new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).setWorkerLimit(1).detectSupport(renderer));
    try {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}${URL}`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = 4;
      t.colorSpace = THREE.NoColorSpace;
      t.userData.owner = "shared";
      t.needsUpdate = true;
      const old = scan.value;
      scan.value = t;
      old.dispose();
    } finally {
      loader.dispose();
    }
  }).catch((e: unknown) => console.warn("[woods] bark scan not loaded", e));
}

/**
 * How near the eye a leaf gives way, in metres. The camera is held off trunks, not off crowns: looking down under a
 * tree, the leaves in front of the lens hid the traveller and the ground. Game.ts sets it from the boom every frame.
 */
export const LEAF_CLEAR = { value: 0.9 };
/** `boom`: metres from the camera to the traveller it follows, 0 when it follows nobody or looks out of their eyes. */
export const clearLeaves = (boom: number) => { LEAF_CLEAR.value = Math.min(4.5, Math.max(0.9, boom * 0.62)); };
const CLEAR_PARS = "uniform float uLeafClear;";
const CLEAR_GLSL = /* glsl */ `if (vLeafy > 0.5) {
  // in clumps the size of a leaf: what is left still reads as a spray, where a grain per pixel read as a net
  float off = length(vViewPosition) / uLeafClear;
  if (off < 1.3) diffuseColor.a *= smoothstep(0.95, 1.05, off + (pNoise(vPaintW.xz * 8.0 + vPaintW.y * vec2(5.3, 7.1)) - 0.5) * 0.6);
}
#include <alphatest_fragment>`;

const PARS = /* glsl */ `
${CLEAR_PARS}
uniform sampler2DArray uWoodScan;
varying vec4 vBark; varying float vLeafy;
vec4 vkSkin = vec4(0.5, 0.5, 0.42, 0.5); vec3 vkTilt = vec3(0.0); vec2 vkDx = vec2(0.0), vkDy = vec2(0.0); float vkKind = 0.0, vkSoft = 0.0, vkGlow = 0.0;`;

const SKIN_GLSL = /* glsl */ `
{
  vkDx = dFdx(vBark.xy); vkDy = dFdy(vBark.xy);
  vec3 wdx = dFdx(vPaintW), wdy = dFdy(vPaintW);
  vec3 fdx = dFdx(vViewPosition), fdy = dFdy(vViewPosition);
  float vdist = length(vViewPosition);
  if (vLeafy > 0.5) {
    // a card seen along its edge is a line, not a leaf: let it go
    float face = abs(dot(normalize(cross(fdx, fdy)), vViewPosition / vdist));
    diffuseColor.a *= mix(smoothstep(0.04, 0.3, face), 1.0, smoothstep(45.0, 90.0, vdist));
    vkGlow = 1.0;
  } else if (vBark.z > 0.5) {
    vkKind = floor(vBark.z + 0.5);
    vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix);
    float moss = max(0.0, vBark.w), n1 = pNoise(vPaintW.xz * 1.7 + vPaintW.y * 1.1), n2 = pNoise(vPaintW.zx * 6.3 + vPaintW.yy * 5.1 + 9.0);
    if (vkKind > 3.5) {
      vec3 w = pow(abs(wn), vec3(5.0)); w /= w.x + w.y + w.z;
      vec3 p = vPaintW * 0.42; wdx *= 0.42; wdy *= 0.42;
      vec4 a = textureGrad(uWoodScan, vec3(p.zy, 3.0), wdx.zy, wdy.zy), b = textureGrad(uWoodScan, vec3(p.xz, 3.0), wdx.xz, wdy.xz), c = textureGrad(uWoodScan, vec3(p.xy, 3.0), wdx.xy, wdy.xy);
      vkSkin = a * w.x + b * w.y + c * w.z;
      vec2 ta = a.xy * 2.0 - 1.0, tb = b.xy * 2.0 - 1.0, tc = c.xy * 2.0 - 1.0;
      vkTilt = vec3(0.0, ta.y, ta.x) * w.x + vec3(tb.x, 0.0, tb.y) * w.y + vec3(tc.x, tc.y, 0.0) * w.z;
      moss *= smoothstep(0.25, 0.8, wn.y + (n1 - 0.5) * 0.7);
    } else {
      vkSkin = textureGrad(uWoodScan, vec3(vBark.xy, vkKind - 1.0), vkDx, vkDy);
      // moss: the side turned from the sun, low down, and on whatever lies flat
      moss *= smoothstep(0.1, 0.75, 0.42 + wn.z * 0.42 + wn.y * 0.7 + (n1 - 0.5) * 0.9);
      if (vkKind > 2.5) {
        // birch: dark dashes across the stem, black rough plates at its foot
        float dash = smoothstep(0.66, 0.78, pNoise(vec2(vBark.x * 2.6 + 3.0, vPaintW.y * 9.0))) * smoothstep(0.3, 0.6, pNoise(vec2(vBark.x * 1.3, vPaintW.y * 1.1) + 31.0));
        float foot = smoothstep(0.45, 0.8, vBark.w * 1.9 + n1 * 0.5 - 0.32);
        diffuseColor.rgb *= mix(1.0, 0.2, max(dash, foot * smoothstep(0.62, 0.35, vkSkin.a + n2 * 0.3)));
      }
    }
    float tone = vkSkin.b / 0.42;
    diffuseColor.rgb *= mix(tone, 1.0, 0.12) * (0.86 + 0.28 * n1);
    // lichen in pale scabs, then moss from the hollows out
    if (vkKind < 1.5 || vkKind > 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.34, 0.27) * tone, 0.4 * smoothstep(0.72, 0.86, n2) * smoothstep(0.4, 0.7, n1));
    float grown = smoothstep(0.34, 0.72, moss + (n2 - 0.5) * 0.5 + (0.5 - vkSkin.a) * 0.28);
    vkSoft = grown * 0.85;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.045, 0.065, 0.018), vec3(0.125, 0.16, 0.04), n2 * 0.6 + tone * 0.25), vkSoft);
  }
}
${CLEAR_GLSL}`;

const NORMAL_GLSL = /* glsl */ `#include <normal_fragment_maps>
if (vLeafy > 0.5) normal = normalize(vNormal); // a crown is lit as one mass, whichever way a card faces
else if (vkKind > 0.5) {
  float give = (1.0 - vkSoft * 0.7) * mix(1.25, 0.5, smoothstep(12.0, 60.0, length(vViewPosition)));
  if (vkKind > 3.5) normal = normalize(normal + (viewMatrix * vec4(vkTilt * give, 0.0)).xyz);
  else {
    vec3 q0 = cross(dFdy(-vViewPosition), normal), q1 = cross(normal, dFdx(-vViewPosition));
    vec3 T = q0 * vkDx.x + q1 * vkDy.x, B = q0 * vkDx.y + q1 * vkDy.y;
    float det = max(dot(T, T), dot(B, B)), k = det == 0.0 ? 0.0 : inversesqrt(det);
    vec2 t = (vkSkin.xy * 2.0 - 1.0) * give;
    normal = normalize(T * (t.x * k) + B * (t.y * k) + normal);
  }
}`;

/** Light that comes through a leaf from behind it: strongest looking toward the sun, and only where the sun reaches. */
const THROUGH_GLSL = /* glsl */ `#include <lights_physical_pars_fragment>
void RE_Direct_Wood(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  if (vkGlow > 0.0) {
    float nl = dot(geometryNormal, directLight.direction), at = max(0.0, -dot(geometryViewDir, directLight.direction));
    float through = 0.34 * smoothstep(0.35, -0.7, nl) + 0.75 * pow(at, 5.0) * smoothstep(0.7, -0.3, nl);
    reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(1.12, 1.18, 0.42) * (through * RECIPROCAL_PI);
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Wood`;

/** The scan for another material's use: asks for it if nobody has yet. */
export function barkScan(renderer: THREE.WebGLRenderer) {
  fetchScan(renderer);
  return scan;
}

/** Give the foliage material its bark, rock, moss and lit-through leaves. Wraps `painted(windyBaked(...))`, whose names it reads. */
export function wooded<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    const low = lowTier();
    // a tree's own tone (look/woodland.ts) is for its leaves; its wood takes only the brightness kept in w
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vBark; varying float vLeafy;")
      .replace("#include <color_vertex>", `#include <color_vertex>
        vBark = aBark; vLeafy = step(0.03, uv.x);
        #ifdef USE_BATCHING_COLOR
          if (vLeafy < 0.5) vColor.rgb = color * vColor.a;
          vColor.a = 1.0;
        #endif`);
    shader.uniforms.uLeafClear = LEAF_CLEAR;
    if (low || !shader.fragmentShader.includes("#include <lights_physical_pars_fragment>")) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${CLEAR_PARS}\nvarying float vLeafy;`)
        .replace("#include <alphatest_fragment>", CLEAR_GLSL)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif (vLeafy > 0.5) normal = normalize(vNormal);");
      return;
    }
    fetchScan(renderer);
    shader.uniforms.uWoodScan = scan;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PARS}`)
      .replace("#include <alphatest_fragment>", SKIN_GLSL)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vkKind > 0.5) roughnessFactor = mix(0.97, 0.74, vkSkin.a * (1.0 - vkSoft));")
      .replace("#include <normal_fragment_maps>", NORMAL_GLSL)
      .replace("#include <lights_physical_pars_fragment>", THROUGH_GLSL);
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|wood${lowTier() ? 1 : 2}`;
  return mat;
}
