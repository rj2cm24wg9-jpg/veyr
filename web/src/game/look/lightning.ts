/**
 * A bolt from the cloud to the land: a jagged trunk with its branches and the glow it lights in the cloud above, built
 * when it strikes and drawn as one mesh while it lasts. The same flash is handed to everything under the sky
 * (weathered.ts), so walls and roofs are lit from the side it fell on.
 */
import * as THREE from "three";
import { tag } from "../engine/tag.ts";
import { SKY_NOW } from "./weathered.ts";

const TRUNK = 26, BRANCHES = 5, TWIG = 7, SEGS = TRUNK + BRANCHES * TWIG;

/** How bright a stroke is `t` seconds after it lands: it stutters, as real ones do. `calm` is one slow, dim swell. */
export function strokeAt(t: number, calm: boolean): number {
  if (t < 0) return 0;
  if (calm) return t > 1.6 ? 0 : 0.22 * Math.sin((t / 1.6) * Math.PI) ** 2;
  const beat = (at: number, high: number, last: number) => (t < at ? 0 : high * Math.exp(-(t - at) / last));
  const v = Math.max(beat(0, 1, 0.05), beat(0.11, 0.75, 0.05), beat(0.21, 0.95, 0.16));
  return v < 0.01 ? 0 : v;
}

const VERT = /* glsl */ `
attribute vec3 aNext; attribute vec3 aSide; // x -1..1 across, y half width in metres, z 0 trunk .. 1 twig tip, 2 the cloud's glow
varying vec3 vB;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.0);
  if (aSide.z > 1.5) { a.xy += aNext.xy; vB = vec3(aNext.xy / aSide.y, 2.0); gl_Position = projectionMatrix * a; return; }
  vec4 b = viewMatrix * vec4(aNext, 1.0);
  vec2 along = b.xy - a.xy;
  vec2 side = normalize(vec2(-along.y, along.x) + 1e-5);
  // never thinner than can be seen
  float wide = max(aSide.y, -a.z * 0.0035);
  a.xy += side * aSide.x * wide;
  vB = vec3(aSide.x, 0.0, aSide.z);
  gl_Position = projectionMatrix * a;
}`;
const FRAG = /* glsl */ `
uniform float uLit; varying vec3 vB;
void main() {
  vec3 c;
  if (vB.z > 1.5) { float r = length(vB.xy * vec2(0.75, 1.5)); c = vec3(0.32, 0.38, 0.66) * pow(max(0.0, 1.0 - r), 2.2) * uLit * 1.5; }
  else {
    float x = abs(vB.x), core = smoothstep(0.34, 0.08, x), halo = pow(max(0.0, 1.0 - x), 2.5);
    c = (vec3(1.0, 0.98, 1.05) * core * 7.0 + vec3(0.42, 0.5, 1.0) * halo * 1.4) * uLit * (1.0 - 0.75 * vB.z);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Lightning {
  readonly mesh: THREE.Mesh;
  readonly #lit = { value: 0 };
  readonly #calm: boolean;
  #t = 99;
  #was = 0;
  #look = new THREE.Vector3(0, 0, -1);

  constructor(calm: boolean) {
    this.#calm = calm;
    const n = (SEGS + 1) * 4, g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const name of ["position", "aNext", "aSide"]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ uniforms: { uLit: this.#lit }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mesh = tag(new THREE.Mesh(g, mat), "fx");
    this.mesh.name = "lightning";
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.mesh.onBeforeRender = (_r, _s, camera) => { camera.getWorldDirection(this.#look); };
  }

  /** Strike `far` metres off, `turn` radians round the horizon, in front of or behind whoever is looking. */
  strike(eye: THREE.Vector3, turn: number, far: number, rand: () => number = Math.random) {
    const g = this.mesh.geometry, P = g.getAttribute("position").array as Float32Array, N = g.getAttribute("aNext").array as Float32Array, S = g.getAttribute("aSide").array as Float32Array;
    let q = 0;
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, wide: number, tip: number) => {
      // both ends of the ribbon are turned to the eye by the shader: the far end looks back along it
      for (const [end, side] of [[0, -1], [0, 1], [1, 1], [1, -1]]) {
        P.set(end ? [bx, by, bz] : [ax, ay, az], q);
        N.set(end ? [2 * bx - ax, 2 * by - ay, 2 * bz - az] : [bx, by, bz], q);
        S.set([side, wide, tip], q);
        q += 3;
      }
    };
    const top = far * 0.62, x0 = eye.x + Math.sin(turn) * far, z0 = eye.z + Math.cos(turn) * far, ux = Math.cos(turn), uz = -Math.sin(turn);
    let off = 0, y = top;
    const step = (top + 14) / TRUNK, at: [number, number][] = [[0, top]];
    let lean = (rand() - 0.5) * 0.7;
    for (let i = 0; i < TRUNK; i++) {
      const o = off + ((rand() - 0.5) * 1.7 + lean) * step, ny = y - step * (0.7 + rand() * 0.6);
      seg(x0 + ux * off, eye.y + y, z0 + uz * off, x0 + ux * o, eye.y + ny, z0 + uz * o, far * 0.0085 * (1 - (0.45 * i) / TRUNK), 0);
      off = o;
      y = ny;
      if (rand() < 0.3) lean = (rand() - 0.5) * 0.9;
      at.push([off, y]);
    }
    for (let b = 0; b < BRANCHES; b++) {
      let [bo, by] = at[2 + Math.floor(rand() * (TRUNK * 0.65))];
      const way = rand() < 0.5 ? -1 : 1, s = step * (0.55 + rand() * 0.5);
      for (let i = 0; i < TWIG; i++) {
        const o = bo + (way * (0.5 + rand() * 0.6) + (rand() - 0.5) * 0.9) * s, ny = by - s * (0.35 + rand() * 0.75);
        seg(x0 + ux * bo, eye.y + by, z0 + uz * bo, x0 + ux * o, eye.y + ny, z0 + uz * o, far * 0.004 * (1 - (0.6 * i) / TWIG), 0.25 + (0.75 * i) / TWIG);
        bo = o;
        by = ny;
      }
    }
    const wide = far * 0.85;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      P.set([x0, eye.y + top * 0.95, z0], q);
      N.set([sx * wide * 1.3, sy * wide * 0.66, 0], q);
      S.set([0, wide, 2], q);
      q += 3;
    }
    for (const name of ["position", "aNext", "aSide"]) g.getAttribute(name).needsUpdate = true;
    // toward the stroke, and well up: the cloud is what lights the land
    const l = Math.hypot(1, 0.62);
    SKY_NOW[8] = Math.sin(turn) / l;
    SKY_NOW[9] = 0.62 / l;
    SKY_NOW[10] = Math.cos(turn) / l;
    this.#t = 0;
  }

  /** `glow` is the game's own stroke (it jumps up when one lands, and the thunder follows it): a bolt goes with it. */
  update(dt: number, glow: number, eye: THREE.Vector3, camera?: THREE.Camera) {
    this.#t += dt;
    if (glow > this.#was + 0.3) {
      if (camera) camera.getWorldDirection(this.#look);
      // two in three where the player is looking
      const ahead = Math.atan2(this.#look.x, this.#look.z), turn = Math.random() < 0.67 ? ahead + (Math.random() - 0.5) * 0.9 : Math.random() * Math.PI * 2;
      this.strike(eye, turn, 170 + Math.random() * 130);
    }
    this.#was = glow;
    const lit = strokeAt(this.#t, this.#calm);
    this.#lit.value = lit;
    this.mesh.visible = lit > 0;
    SKY_NOW[11] = lit * 1.6;
  }
}
