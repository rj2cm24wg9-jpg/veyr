import * as THREE from "three";
import { fbm, lerp, smoothstep } from "../engine/noise.ts";

/**
 * The far woods: ridges one behind another, their skylines broken by treetops, each paler than the one before it. One
 * closed band a ridge, so the whole horizon stays a few thousand triangles in the draw it already had.
 */
export type Ridge = {
  /** metres from the middle, height of the hills, and how far apart the treetops stand */
  far: number; high: number; tooth: number;
  color: THREE.Color; seed: number;
};
const spike = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** How high the wooded skyline stands at an angle. Joins up with itself after a full turn. */
export function skyline(r: Ridge, a: number) {
  const x = Math.cos(a), z = Math.sin(a);
  return r.high * (0.3 + 1.0 * smoothstep(0.22, 0.8, fbm(x * 2.1 + r.seed * 5.3, z * 2.1 - r.seed, 4)) + 0.22 * (fbm(x * 9 + r.seed, z * 9, 2) - 0.5));
}

/** `open(x, z)` leaves a gap where something else stands on the horizon. */
export function ridges(cx: number, cz: number, list: readonly Ridge[], open: (x: number, z: number) => boolean) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color(), pale = new THREE.Color();
  for (const r of list) {
    const n = Math.round((Math.PI * 2 * r.far) / r.tooth) & ~1, base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = ((i % n) / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), h = skyline(r, a), s = spike((i % n) + r.seed * 977);
      const bump = r.far * (1 + 0.05 * (fbm(ca * 6 + r.seed, sa * 6, 2) - 0.5)), top = h + (i % 2 ? r.tooth * (0.45 + s * 0.95) : -r.tooth * 0.25 * s);
      const slope = (skyline(r, a + 0.03) - skyline(r, a - 0.03)) / (0.06 * r.far);
      // the foot stands in ground mist, the slope is dark with trees, the tops catch the light
      const rows: [number, number, number, number][] = [[-14, 1, 0.95, 0.5], [h * 0.42, 1.035, 1, 0.22], [h - r.tooth * 0.35, 1.07, 0.84, 0.05], [top, 1.075, 1.12, 0]];
      for (const [y, out, k, mist] of rows) {
        pos.push(cx + ca * bump * out, y, cz + sa * bump * out);
        const nx = -ca * 0.7 + sa * slope * 1.6, nz = -sa * 0.7 - ca * slope * 1.6, l = Math.hypot(nx, 0.75, nz);
        nor.push(nx / l, 0.75 / l, nz / l);
        c.copy(r.color).multiplyScalar(k * lerp(0.86, 1.14, fbm(ca * 14 + y * 0.05, sa * 14 + r.seed, 2)));
        c.lerp(pale.setRGB(0.48, 0.53, 0.58), mist);
        col.push(c.r, c.g, c.b);
        uv.push(0, 0);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      if (open(cx + Math.cos(a) * r.far, cz + Math.sin(a) * r.far)) continue;
      for (let k = 0; k < 3; k++) {
        const p = base + i * 4 + k, q = p + 4;
        idx.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/**
 * The far woods take the haze of the hour like all the land in front of them. Their way through it is counted short, or a
 * ridge half a kilometre off would never show: on a clear day a third of the nearest and two thirds of the last is haze,
 * and in a storm they go.
 */
export const HAZE_SHARE = 0.6;
export function ridgeMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>
#ifdef USE_FOG
	vAirRay *= ${HAZE_SHARE};
#endif`);
  };
  m.customProgramCacheKey = () => "ridges";
  return m;
}
