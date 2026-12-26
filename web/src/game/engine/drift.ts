import * as THREE from "three";
import { shared } from "./kit.ts";
import { tag } from "./tag.ts";
import { WIND_DIR } from "./wind.ts";

/** Lands with living woods and fields, by where they sit on the world's x axis (see ZONES[..].ox). */
const GREEN: readonly (readonly [number, number])[] = [[-400, 600], [2400, 3600], [4400, 5600]];
export const isGreen = (x: number, y = 0) => y > -4 && GREEN.some(([a, b]) => x > a && x < b);

export const DRIFT_BUDGET: Record<string, { leaves: number; pollen: number }> = {
  low: { leaves: 44, pollen: 56 },
  medium: { leaves: 80, pollen: 120 },
  high: { leaves: 120, pollen: 200 },
};

/** Falling leaves and floating pollen: one Points draw, no triangles, moved entirely in the vertex shader. */
export class DriftLayer {
  readonly points: THREE.Points;
  private readonly u = {
    uTime: shared.time,
    uCam: { value: new THREE.Vector3() },
    uBlown: { value: 0 },
    uPx: { value: 400 },
    uLight: { value: new THREE.Color(1, 1, 1) },
  };

  constructor(quality: string) {
    const b = DRIFT_BUDGET[quality] ?? DRIFT_BUDGET.low;
    const n = b.leaves + b.pollen;
    const at = new Float32Array(n * 3), seed = new Float32Array(n * 2);
    const h = (k: number, s: number) => { const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < n; i++) {
      at.set([h(i, 1), h(i, 2), h(i, 3)], i * 3);
      seed.set([i < b.leaves ? 1 : 0, h(i, 4)], i * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime, uBlown, uPx; uniform vec3 uCam;
        varying vec4 vTurn; varying vec4 vC;
        const vec3 BOX = vec3(20.0, 9.0, 20.0);
        void main() {
          float leaf = aSeed.x, s = aSeed.y, ph = s * 40.0;
          vec3 p = position * BOX;
          p.xz += vec2(${WIND_DIR[0]}, ${WIND_DIR[1]}) * uBlown * mix(0.35, 0.8 + s * 0.5, leaf);
          p.y -= uTime * mix(0.05, 0.75 + s * 0.45, leaf);
          // leaves swing from side to side as they fall; pollen wanders
          p.x += sin(uTime * mix(0.5, 1.7, leaf) + ph) * mix(0.8, 0.55, leaf);
          p.z += cos(uTime * mix(0.4, 1.3, leaf) + ph * 1.7) * mix(0.8, 0.45, leaf);
          p.y += sin(uTime * mix(0.6, 3.4, leaf) + ph) * mix(0.5, 0.1, leaf);
          vec3 c = uCam + vec3(0.0, 1.0, 0.0);
          vec3 o = mod(p - c, BOX) - BOX * 0.5;
          vec4 mv = viewMatrix * vec4(c + o, 1.0);
          float d = max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(mix(0.045, 0.08 + s * 0.06, leaf) * uPx / d, mix(1.5, 2.5, leaf), 22.0);
          // fade in at the box's edge and out between the lens and the hero, so nothing pops or covers a fight
          vec3 e = abs(o) / (BOX * 0.5);
          float a = (1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(3.0, 6.0, d);
          float spin = ph + uTime * (0.8 + s * 1.6);
          vTurn = vec4(cos(spin), sin(spin), 0.35 + 0.65 * abs(cos(uTime * (1.3 + s) + ph)), leaf);
          float tone = fract(s * 7.31);
          vec3 col = tone < 0.35 ? vec3(0.62, 0.36, 0.08) : tone < 0.6 ? vec3(0.5, 0.17, 0.05) : tone < 0.85 ? vec3(0.42, 0.27, 0.08) : vec3(0.24, 0.23, 0.08);
          vC = vec4(mix(vec3(1.0, 0.82, 0.45), col, leaf), a * mix(0.6 + 0.3 * sin(uTime * 1.1 + ph), 1.0, leaf));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec4 vTurn; varying vec4 vC;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          float a; float shade = 1.0;
          if (vTurn.w > 0.5) {
            q = vec2(q.x * vTurn.x - q.y * vTurn.y, q.x * vTurn.y + q.y * vTurn.x);
            float w = 0.52 * vTurn.z * (1.0 - q.y * q.y);
            a = 1.0 - smoothstep(w - 0.12, w, abs(q.x));
            shade = 0.72 + 0.28 * vTurn.z + (q.x > 0.0 ? 0.12 : -0.06);
          } else { a = max(0.0, 1.0 - dot(q, q)); a *= a * a; }
          a *= vC.a;
          if (a < 0.03) discard;
          gl_FragColor = vec4(vC.rgb * uLight * shade, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = tag(new THREE.Points(geo, mat), "fx");
    this.points.name = "drift";
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer, scene, camera) => {
      const t = renderer.getRenderTarget();
      this.u.uPx.value = (t ? t.height : renderer.getDrawingBufferSize(size).y) * 0.5 * camera.projectionMatrix.elements[5];
      // the air's own colour stands in for the light: warm at dusk, dim at night
      if (scene.fog) this.u.uLight.value.copy(scene.fog.color).multiplyScalar(1.5).addScalar(0.06);
    };
  }

  update(dt: number, centre: THREE.Vector3, snowing: boolean) {
    this.points.visible = !snowing && isGreen(centre.x, centre.y);
    this.u.uCam.value.copy(centre);
    this.u.uBlown.value += dt * 1.5 * shared.wind.value;
  }
}
