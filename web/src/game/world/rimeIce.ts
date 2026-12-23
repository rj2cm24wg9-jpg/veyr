import * as THREE from "three";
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
