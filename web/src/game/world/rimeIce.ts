import * as THREE from "three";
import type { CaveLayout } from "../data/caves";
import { WATER } from "../engine/kit";
import { tag } from "../engine/tag";
import type { CaveShell } from "./cave";

/** Rimefall's ice, built facet by facet and lit by the cave where it stands. Points are cave-local; the mesh is in world metres. */
export type P = [number, number, number];
export const ICE = new THREE.Color(0x9fd4f2), FROST = new THREE.Color(0xdcecff);

export function iceMaker(ox: number, shell: CaveShell, r: () => number) {
  const pos: number[] = [], ice: number[] = [], shine: number[] = [], wake: number[] = [];
  const bake = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const maker = {
    /** What the light must have run to before a height wakes; the mouth's ice does not use it. */
    wakeAt: (_y: number) => 0,
    /** One facet, lit by the cave and by the way it faces; `burn` is how much light the ice holds at each corner. */
    facet(p: [P, P, P], color: THREE.Color, burn: P) {
      n.crossVectors(a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]), b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])).normalize();
      const face = 0.5 + 0.5 * Math.abs(n.x * 0.55 + n.y * 0.35 - n.z * 0.75), spark = r();
      p.forEach((v, i) => {
        shell.lightAt(ox + v[0], v[1], v[2], bake);
        pos.push(ox + v[0], v[1], v[2]);
        ice.push(color.r * face * (bake.r * 0.6 + burn[i]), color.g * face * (bake.g * 0.6 + burn[i]), color.b * face * (bake.b * 0.6 + burn[i]));
        shine.push(spark, burn[i]);
        wake.push(maker.wakeAt(v[1]));
      });
    },
    /** A tapering spike from `foot` (radius `w`) to `tip`, slightly swollen part way: an icicle down, a frost blade up. */
    spike(foot: P, tip: P, w: number, sides: number, color: THREE.Color, burn: [number, number]) {
      const turn = r() * 6.28, mid = 0.45;
      const ring = (k: number, rad: number): P[] => Array.from({ length: sides }, (_, i) => {
        const t = turn + i / sides * Math.PI * 2;
        return [foot[0] + (tip[0] - foot[0]) * k + Math.cos(t) * rad, foot[1] + (tip[1] - foot[1]) * k, foot[2] + (tip[2] - foot[2]) * k + Math.sin(t) * rad];
      });
      const f = ring(0, w), m = ring(mid, w * 0.62), mb = burn[0] + (burn[1] - burn[0]) * mid;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        maker.facet([f[i], f[j], m[i]], color, [burn[0], burn[0], mb]);
        maker.facet([f[j], m[j], m[i]], color, [burn[0], mb, mb]);
        maker.facet([m[i], m[j], tip], color, [mb, mb, burn[1]]);
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("aIce", new THREE.Float32BufferAttribute(ice, 3));
      g.setAttribute("aShine", new THREE.Float32BufferAttribute(shine, 2));
      g.setAttribute("aWake", new THREE.Float32BufferAttribute(wake, 1));
      return g;
    },
  };
  return maker;
}

export type Uniform = { value: number };

/** A frost bloom: a tall blade in a ring of leaning ones, that wakes when the light has run to `at`. */
export function bloom(ice: ReturnType<typeof iceMaker>, L: CaveLayout, b: { x: number; z: number; at: number }, low: boolean, r: () => number) {
  ice.wakeAt = () => b.at;
  const y = L.floor(b.x, b.z) - 0.05, turn = r() * 6.28, k = low ? 6 : 8, big = 1.25 + r() * 0.45;
  ice.spike([b.x, y, b.z], [b.x, y + 0.6 * big, b.z], 0.1, 4, FROST, [0.12, 0.6]);
  for (let i = 0; i < k; i++) {
    const t = turn + i / k * 6.28, out = (0.2 + r() * 0.14) * big;
    ice.spike([b.x + Math.cos(t) * 0.04, y, b.z + Math.sin(t) * 0.04], [b.x + Math.cos(t) * out, y + (0.26 + r() * 0.2) * big, b.z + Math.sin(t) * out], 0.075, 3, i % 2 ? ICE : FROST, [0.08, 0.5]);
  }
}

/** Once the light is going home, waves of it run back down the way it came: toward 0. */
const HOMEWARD = "uHome * pow(0.5 + 0.5 * sin(w * 0.55 + uWTime * 3.4), 5.0)";

/** Ice that wakes amber as the light runs through it: `uReach` is how many metres down its way the light has come, `end` where the way ends. */
export function wakingIce(geometry: THREE.BufferGeometry, uReach: Uniform, uHome: Uniform, end: number) {
  return tag(new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uWTime: WATER.uWTime, uReach, uHome },
    vertexShader: `attribute vec3 aIce; attribute vec2 aShine; attribute float aWake; varying vec3 vIce; varying vec2 vShine; varying float vWake; varying float vFar;
      void main(){ vIce = aIce; vShine = aShine; vWake = aWake; vec4 v = modelViewMatrix * vec4(position, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uWTime; uniform float uReach; uniform float uHome; varying vec3 vIce; varying vec2 vShine; varying float vWake; varying float vFar;
      const float END = ${end.toFixed(1)};
      float home(float w){ return ${HOMEWARD}; }
      void main(){
        // asleep it is dull ice; the light flares as it arrives, then stays and breathes
        float d = uReach - vWake, lit = smoothstep(0.0, 1.2, d), flare = lit * exp(-max(d, 0.0) * 0.55);
        float breath = 0.85 + 0.15 * sin(uWTime * 1.3 - vWake * 0.8) + 1.5 * home(vWake) * step(vWake, END);
        float twinkle = pow(max(0.0, sin(uWTime * (0.5 + vShine.x) + vShine.x * 61.0)), 24.0) * step(0.6, vShine.x);
        vec3 c = vIce * mix(0.6 * exp(-vFar * 0.03), 1.0, lit);
        float amber = 1.0 - smoothstep(END + 2.5, END + 6.5, vWake);
        // the warmth thins as it climbs the fall, and the last of the ice stays blue
        vec3 warm = mix(vec3(0.3, 0.5, 0.8), vec3(0.95, 0.36, 0.05), amber);
        c = mix(c, c * vec3(0.62, 0.3, 0.1), lit * amber);
        c += warm * lit * breath * (0.2 + 0.8 * vShine.y) * (0.55 + 0.45 * vShine.x);
        c += mix(warm, vec3(1.0, 0.85, 0.55), 0.4) * (flare * 0.6 + twinkle * 0.3 * lit) * (0.3 + vShine.y);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })), "prop");
}

/** Amber light lying on the floor and hanging in the air, woken with the ice that throws it: one draw call. */
export function lightPools(ox: number, floor: (x: number, z: number) => number) {
  const pos: number[] = [], corner: number[] = [], glow: number[] = [], index: number[] = [];
  const quad = (p: number[][], wake: number, power: number) => {
    const n = pos.length / 3;
    p.forEach((v, i) => { pos.push(ox + v[0], v[1], v[2]); corner.push(i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1); glow.push(wake, power); });
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  return {
    quad,
    floor: (x: number, z: number, s: number, wake: number, power: number) =>
      quad([[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, c]) => [x + a, floor(x + a, z + c) + 0.07, z + c]), wake, power),
    mesh(uReach: Uniform, uHome: Uniform, end: number) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("aCorner", new THREE.Float32BufferAttribute(corner, 2));
      g.setAttribute("aGlow", new THREE.Float32BufferAttribute(glow, 2));
      g.setIndex(index);
      const mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uWTime: WATER.uWTime, uReach, uHome },
        vertexShader: `attribute vec2 aCorner; attribute vec2 aGlow; uniform float uReach; uniform float uWTime; uniform float uHome; varying vec2 vC; varying float vK;
          float home(float w){ return ${HOMEWARD}; }
          void main(){ float d = uReach - aGlow.x, lit = smoothstep(0.0, 1.2, d); vC = aCorner;
            vK = aGlow.y * lit * (1.0 + 1.2 * exp(-max(d, 0.0) * 0.55) + 2.4 * home(aGlow.x) * step(aGlow.x, ${end.toFixed(1)})); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vC; varying float vK; void main(){ float k = max(0.0, 1.0 - length(vC)); gl_FragColor = vec4(vec3(1.0, 0.47, 0.12) * k * k * vK, 1.0); }`,
      })), "fx");
      mesh.renderOrder = 3;
      return mesh;
    },
  };
}
