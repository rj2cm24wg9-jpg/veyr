import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { windyBaked, painted } from "../engine/kit.ts";
import { surface } from "../engine/surface.ts";
import { growBoulder } from "./stones.ts";
import { barkScan, wooded } from "./wood-shader.ts";

/**
 * Stones that are not the wood's own (a node to gather, a rockfall, a hearth ring) in the skin the boulders have: worn
 * edges, the scanned rock, moss and dirt at the foot, and ore running through them in seams. Medium and above.
 */
export type Stone = { tone?: number; moss?: boolean; /** what runs through it, and how richly; above 1 it glimmers */ ore?: number; rich?: number; /** 0 fine, 1 plain */ detail?: 0 | 1 };

let mat: THREE.Material | undefined;
function stoneMat() {
  if (mat) return mat;
  const m = wooded(painted(windyBaked(surface({ vertexColors: true, roughness: 0.94 }), 0), 0.7)), prev = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    if (!shader.fragmentShader.includes("vkSkin")) {
      // grown on a higher tier, then switched to Low: the ore is painted on in patches, or every ore would be the same grey rock
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aOre;").replace("#include <color_vertex>", `#include <color_vertex>
        vColor.rgb = mix(vColor.rgb, aOre.rgb, 0.85 * min(1.0, aOre.a) * step(0.55, fract(sin(dot(floor(position * 3.1), vec3(12.99, 78.23, 37.72))) * 4375.85)));`);
      return;
    }
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aOre; varying vec4 vOre;").replace("#include <color_vertex>", "#include <color_vertex>\nvOre = aOre;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vOre; float vkOre = 0.0;")
      .replace("#include <alphahash_fragment>", /* glsl */ `#include <alphahash_fragment>
        if (vOre.a > 0.0) {
          vec3 at = vPaintW * 2.3;
          float n1 = pNoise(at.xz + at.y * 0.8), n2 = pNoise(at.zy * 2.1 + 7.0), n3 = pNoise(at.xy * 7.0 + at.z * 5.0);
          float seam = (1.0 - smoothstep(0.012, 0.05, abs(n1 - 0.5 + (n2 - 0.5) * 0.35))) * smoothstep(0.38, 0.55, pNoise(at.yx * 0.6 + at.z * 0.5 + 3.0)), crust = smoothstep(0.74, 0.86, n2);
          vkOre = min(1.0, vOre.a) * clamp(seam + crust * 0.5, 0.0, 1.0) * smoothstep(0.15, 0.5, n3 + vkSkin.a * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, vOre.rgb * (0.2 + 0.9 * vkSkin.a), 0.85 * vkOre * (1.0 - vkSoft));
        }`)
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, vkOre); metalnessFactor = 0.35 * vkOre;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vOre.rgb * vkOre * max(0.0, vOre.a - 1.0);");
  };
  m.customProgramCacheKey = () => `${key.call(m)}|crag`;
  m.userData.owner = "shared";
  return (mat = m);
}

const box = new THREE.Box3(), was = new THREE.Vector3(), now = new THREE.Vector3(), mid = new THREE.Vector3(), mid2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
/** Put a grown boulder where each of `rocks` stands under `parent`, filling the same box, all of them in one mesh; the old ones go. */
export function dressStones(parent: THREE.Object3D, rocks: readonly THREE.Mesh[], look: Stone): THREE.Mesh {
  const ore = new THREE.Color(look.ore ?? 0), geos = rocks.map((rock, i) => {
    rock.updateMatrix();
    const g = growBoulder((i * 2) % 5 + 1, look.moss ?? true, look.tone)[look.detail ?? 1].clone().applyQuaternion(turn.setFromAxisAngle(up, i * 2.4 + rock.position.x));
    const old = rock.geometry.clone().applyMatrix4(rock.matrix);
    old.computeBoundingBox();
    box.copy(old.boundingBox!).getSize(was);
    box.getCenter(mid);
    g.computeBoundingBox();
    g.boundingBox!.getSize(now);
    g.boundingBox!.getCenter(mid2);
    g.translate(-mid2.x, -mid2.y, -mid2.z).scale(was.x / now.x, was.y / now.y, was.z / now.z).translate(mid.x, mid.y, mid.z);
    old.dispose();
    const n = g.getAttribute("position").count;
    g.setAttribute("aOre", new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, k) => [ore.r, ore.g, ore.b, look.ore === undefined ? 0 : look.rich ?? 1][k % 4]), 4));
    parent.remove(rock);
    rock.geometry.dispose();
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos)!, stoneMat());
  for (const g of geos) g.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** What each kind of stone node is made of, and how it is worked through. */
const NODES: Record<string, Stone | undefined> = {
  stone: { tone: 0x9a948a, detail: 0 },
  copper: { tone: 0x7d7268, ore: 0xb0662c, moss: false },
  coal: { tone: 0x6a6660, ore: 0x101013, moss: false },
  iron: { tone: 0x6a6c70, ore: 0x6a5146, moss: false, detail: 0 },
  blackiron: { tone: 0x4c4c52, ore: 0x1c2030, moss: false, detail: 0 },
};
/** A node's loose rocks, dressed; null for a node that is no rock. */
export function dressNode(kind: string, g: THREE.Object3D): THREE.Mesh | null {
  const look = NODES[kind];
  return look ? dressStones(g, g.children.slice() as THREE.Mesh[], look) : null;
}

/** Corners that meet share a normal unless the edge between their faces is sharp: a facet's edge worn round. `part` keeps things apart. */
export function wornNormals(pos: ArrayLike<number>, part: (i: number) => number, sharp = 0.2) {
  const n = pos.length / 3, face = new Float32Array(n * 3), out = new Float32Array(n * 3), at = new Map<string, number[]>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    c.fromArray(pos, i * 3);
    a.fromArray(pos, i * 3 + 3).sub(c);
    b.fromArray(pos, i * 3 + 6).sub(c);
    a.cross(b).normalize();
    for (let k = i; k < i + 3; k++) {
      a.toArray(face, k * 3);
      const key = `${part(k)},${[0, 1, 2].map((d) => Math.round(pos[k * 3 + d] * 500)).join()}`, list = at.get(key);
      if (list) list.push(k);
      else at.set(key, [k]);
    }
  }
  for (const list of at.values()) for (const i of list) {
    a.fromArray(face, i * 3);
    c.set(0, 0, 0);
    for (const k of list) if (a.dot(b.fromArray(face, k * 3)) > sharp) c.add(b);
    c.normalize().toArray(out, i * 3);
  }
  return out;
}

/** The ore rocks (world/seam-rock.ts) in scanned stone, their edges worn and their ore crusted into them. All their motion stays theirs. */
export function dressSeam(shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) {
  shader.uniforms.uWoodScan = barkScan(renderer);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vRest, vWorn; varying float vFirm;")
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      { mat4 rest = modelMatrix * instanceMatrix; vRest = (rest * vec4(position, 1.0)).xyz; vWorn = mat3(rest) * normal;
        vFirm = aLook.w > 0.5 || aLook.y < 0.5 ? 0.0 : 1.0; }`)
    // ore still in the rock sits down into it, a crust and not a stud
    .replace("#include <project_vertex>", `if (id > 0.5 && id < aLook.x + 0.5) { vec3 proud = normalize(vec3(aLump.x, 0.3, aLump.z) + 0.001); transformed -= proud * (0.07 + 0.45 * max(0.0, dot(position - aLump.xyz, proud))) * vFirm; }
      #include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform sampler2DArray uWoodScan; varying vec3 vRest, vWorn; varying float vFirm; vec3 vkTilt = vec3(0.0);")
    .replace("#include <alphahash_fragment>", /* glsl */ `#include <alphahash_fragment>
      {
        vec3 dx = dFdx(vRest), dy = dFdy(vRest), w = pow(abs(normalize(vWorn)), vec3(4.0)), p = vRest * 0.55;
        w /= w.x + w.y + w.z; dx *= 0.55; dy *= 0.55;
        vec4 a = textureGrad(uWoodScan, vec3(p.zy, 3.0), dx.zy, dy.zy), b = textureGrad(uWoodScan, vec3(p.xz, 3.0), dx.xz, dy.xz), c = textureGrad(uWoodScan, vec3(p.xy, 3.0), dx.xy, dy.xy);
        vec4 skin = a * w.x + b * w.y + c * w.z;
        vkTilt = vec3(0.0, a.yx * 2.0 - 1.0) * w.x + vec3(b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0) * w.y + vec3(c.xy * 2.0 - 1.0, 0.0) * w.z;
        float tone = skin.b / 0.42;
        if (vPart > 0.5) {
          // ore is not cut glass: stone still clings to it in the hollows
          diffuseColor.rgb *= 0.36 + 0.38 * tone;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.105, 0.09) * tone, 0.85 * smoothstep(0.6, 0.44, skin.a) * (1.0 - vHot));
        } else {
          diffuseColor.rgb *= mix(1.0, tone, 0.9) * vec3(1.36, 1.26, 1.04);
          // earth splashed up its foot
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.058, 0.036) * tone, 0.75 * vFirm * smoothstep(0.55, 0.05, vRock.y + (skin.a - 0.5) * 0.5));
        }
      }`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      normal = normalize(mix(normal, normalize((viewMatrix * vec4(vWorn, 0.0)).xyz), 0.85 * vFirm) + (viewMatrix * vec4(vkTilt * 0.9, 0.0)).xyz);`);
}
