/**
 * Banks of fog that lie on the water at dawn and in thick weather: three soft sheets over each stream, one draw, gone
 * when the air is clear. Where a sheet meets the bank it thins to nothing, so it never cuts the ground in a line.
 */
import * as THREE from "three";
import { GROUND_SKY } from "../engine/ground.ts";
import { tag } from "../engine/tag.ts";

const LAYERS = [0.25, 0.75, 1.45] as const;
type Line = readonly { x: number; z: number; y: number }[];

export function mistGeometry(lines: readonly { line: Line; half: number }[], heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [], soft: number[] = [], idx: number[] = [], ACROSS = 6;
  for (const { line, half } of lines) {
    const wide = half + 7;
    LAYERS.forEach((up, layer) => {
      const first = pos.length / 3;
      const at = line.filter((_, i) => i % 2 === 0 || i === line.length - 1);
      at.forEach((s, i) => {
        const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
        for (let k = 0; k <= ACROSS; k++) {
          const e = (k / ACROSS) * 2 - 1, x = s.x + nx * e * wide, z = s.z + nz * e * wide, y = s.y + up;
          pos.push(x, y, z);
          const clear = Math.min(1, Math.max(0, (y - heightAt(x, z)) / 0.7)), ends = Math.min(1, i / 2, (at.length - 1 - i) / 2);
          soft.push((1 - Math.abs(e) ** 3) * clear * ends, layer);
          if (i && k) {
            const q = first + i * (ACROSS + 1) + k;
            idx.push(q, q - 1, q - ACROSS - 2, q, q - ACROSS - 2, q - ACROSS - 1);
          }
        }
      });
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aSoft", new THREE.Float32BufferAttribute(soft, 2));
  g.setIndex(idx);
  return g;
}

/**
 * For the flat sheets of mist laid over the old lands. Close to the eye a sheet thins to nothing, and so does one seen
 * edge-on: it is haze in the middle distance, never a pale pane across the player and the ground at their feet.
 */
export function distantMist<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSheet;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvSheet = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSheet;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float sheetD = max(0.1, length(vSheet));
        diffuseColor.a *= smoothstep(6.0, 20.0, sheetD) * smoothstep(0.01, 0.1, abs(vSheet.y) / sheetD);`);
  };
  mat.customProgramCacheKey = () => "distant-mist";
  return mat;
}

export class MistBanks {
  readonly mesh: THREE.Mesh;
  readonly #u = { uTime: GROUND_SKY.uGrTime, uDrift: GROUND_SKY.uGrDrift, uThick: { value: 0 }, uLight: { value: new THREE.Color() } };

  constructor(parent: THREE.Object3D, lines: readonly { line: Line; half: number }[], heightAt: (x: number, z: number) => number) {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.#u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec2 aSoft; varying vec4 vM; varying vec3 vP;
        void main() {
          vP = (modelMatrix * vec4(position, 1.0)).xyz;
          vec4 mv = viewMatrix * vec4(vP, 1.0);
          // seen edge-on a sheet is a line: it fades before the eye comes level with it
          float slant = abs(cameraPosition.y - vP.y) / max(1.0, length(cameraPosition - vP));
          vM = vec4(aSoft, smoothstep(0.012, 0.09, slant), smoothstep(1.5, 7.0, -mv.z) * smoothstep(130.0, 70.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uThick; uniform vec2 uDrift; uniform vec3 uLight; varying vec4 vM; varying vec3 vP;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vP.xz * 0.11 + uDrift * (0.05 + 0.02 * vM.y) + vM.y * 7.0;
          float n = ns(p) * 0.55 + ns(p * 2.3 + uTime * 0.03) * 0.3 + ns(p * 5.1 - uTime * 0.05) * 0.15;
          float a = smoothstep(0.62 - 0.4 * uThick, 0.95 - 0.2 * uThick, n) * vM.x * vM.z * vM.w * (0.34 + 0.4 * uThick);
          if (a < 0.004) discard;
          gl_FragColor = vec4(uLight * (0.92 + 0.2 * n), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = tag(new THREE.Mesh(mistGeometry(lines, heightAt), mat), "fx");
    this.mesh.name = "mist-banks";
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, scene) => { if (scene.fog) this.#u.uLight.value.copy((scene as THREE.Scene).fog!.color).multiplyScalar(1.12).addScalar(0.015); };
    parent.add(this.mesh);
  }

  update(low: boolean) {
    const k = this.#u.uThick.value = GROUND_SKY.uGrMist.value;
    this.mesh.visible = !low && k > 0.12;
  }
}
