import * as THREE from "three";
import { tag } from "./tag.ts";

/**
 * Fireflies around the player after dark: one Points object, moved on the CPU so each one keeps to the
 * ground it is over. A fly left behind reappears ahead, so a small number covers the whole land.
 */

/** Half the side of the square of air the flies live in, around the player. */
export const FIREFLY_REACH = 16;

/** Wraps `v` into [centre - reach, centre + reach). */
export function wrapAround(v: number, centre: number, reach = FIREFLY_REACH) {
  const span = reach * 2;
  return centre - reach + ((((v - centre + reach) % span) + span) % span);
}

export function createFireflies(count: number, scale: { value: number }) {
  const home = new Float32Array(count * 2);
  const ground = new Float32Array(count);
  const seed = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const glow = new Float32Array(count);
  let s = 0x1f3a9b;
  const random = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    home[i * 2] = (random() * 2 - 1) * FIREFLY_REACH;
    home[i * 2 + 1] = (random() * 2 - 1) * FIREFLY_REACH;
    seed.set([random(), random(), random()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const glowAttr = new THREE.BufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("glow", glowAttr);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScale: scale },
    vertexShader: /* glsl */ `
      attribute float glow; uniform float uScale; varying float vG;
      void main() {
        vG = glow;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(0.22 * uScale / max(0.1, -mv.z), 2.0, 40.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vG;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = dot(d, d) * 4.0;
        float core = exp(-r * 14.0), halo = exp(-r * 3.5) * 0.4;
        gl_FragColor = vec4(vec3(1.9, 1.7, 0.42) * core + vec3(0.7, 0.75, 0.16) * halo, (core + halo) * vG * (1.0 - r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = tag(new THREE.Points(geo, mat), "fx", "shared");
  points.name = "fireflies";
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 6;
  let fresh = true;

  return {
    points,
    /** `strength` 0 hides them; `groundAt` is the current zone's height function. */
    update(time: number, x: number, z: number, strength: number, groundAt: (x: number, z: number) => number) {
      points.visible = strength > 0.01;
      if (!points.visible) { fresh = true; return; }
      for (let i = 0; i < count; i++) {
        const hx = wrapAround(home[i * 2], x), hz = wrapAround(home[i * 2 + 1], z);
        if (fresh || Math.abs(hx - home[i * 2]) > 0.01 || Math.abs(hz - home[i * 2 + 1]) > 0.01) {
          home[i * 2] = hx;
          home[i * 2 + 1] = hz;
          ground[i] = groundAt(hx, hz);
        }
        const a = seed[i * 3], b = seed[i * 3 + 1], c = seed[i * 3 + 2];
        pos[i * 3] = hx + Math.sin(time * (0.25 + a * 0.3) + b * 9) * 1.1 + Math.sin(time * 0.9 + c * 7) * 0.25;
        pos[i * 3 + 1] = ground[i] + 0.35 + b * 1.5 + Math.sin(time * (0.5 + c * 0.6) + a * 11) * 0.25;
        pos[i * 3 + 2] = hz + Math.cos(time * (0.2 + c * 0.3) + a * 9) * 1.1;
        // a slow blink, dark for part of each cycle
        const blink = Math.max(0, Math.sin(time * (0.9 + a * 1.1) + c * Math.PI * 2) + 0.35) / 1.35;
        glow[i] = strength * blink;
      }
      fresh = false;
      posAttr.needsUpdate = true;
      glowAttr.needsUpdate = true;
    },
  };
}
