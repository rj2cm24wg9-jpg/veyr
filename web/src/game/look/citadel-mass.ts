/**
 * The Dead Citadel as the wasteland sees it, across the ash.
 * Curtain walls of uneven height with a broken roofline, towers and stumps of towers, dark slits, a few still lit. The haze
 * lies thickest at its foot, so it stands up out of the ash instead of being pasted on it. In the zone's own batches.
 */
import * as THREE from "three";
import { boxUV, tint } from "../engine/kit.ts";
import { put, type Ctx, type Frame } from "../world/props.ts";

const h01 = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const DARK = new THREE.Color(0x0c0b0f), HAZE = new THREE.Color(2.6, 2.1, 1.6), C = new THREE.Color();

export function citadelMass(ctx: Ctx, m: Frame, mesa: { width: number; height: number; depth: number }) {
  /** a block from height `lo` to `hi`, hazed by how low it lies */
  const hazed = (g: THREE.BufferGeometry, x: number, y: number, z: number, tone = 1, ry = 0, rz = 0) =>
    put(ctx, "stoneDark", tint(g, (_x, py) => C.copy(HAZE).lerp(DARK, Math.min(1, Math.max(0, (y + py) / 34) ** 0.7)).multiplyScalar(tone)), m, x, y, z, 0, ry, rz);
  const block = (w: number, lo: number, hi: number, d: number, x: number, z: number, tone = 1, rz = 0) => hazed(boxUV(w, hi - lo, d), x, (lo + hi) / 2, z, tone, 0, rz);
  const front = -mesa.depth / 2;
  const slit = (x: number, y: number, z: number, lit: boolean, w = 0.7, h = 2.6) =>
    put(ctx, "flat", new THREE.PlaneGeometry(w, h), m, x, y, z, 0, Math.PI, 0, lit ? 0x8affc0 : 0x08070a, false);
  // the curtain, in lengths: each its own height and a little proud of or behind the next, one fallen in
  const N = 9, w = mesa.width / N;
  for (let i = 0; i < N; i++) {
    const x = (i - (N - 1) / 2) * w, fallen = i === 2 || i === 6, top = mesa.height * (fallen ? 0.6 : 0.8 + 0.2 * h01(i + 3)), out = 1.8 * h01(i + 20);
    block(w + 0.5, -4, top, mesa.depth - 4, x, out, 0.85 + 0.3 * h01(i + 40));
    // what is left of the battlements: teeth missing, the broken lengths stepped down like a stair
    const teeth = 4;
    for (let k = 0; k < teeth; k++) {
      const roll = h01(i * 7 + k * 3.1);
      if (!fallen && roll < 0.3) continue;
      const tall = fallen ? 1 + 6.5 * roll * (k === 0 || k === teeth - 1 ? 1 : 0.35) : 1.6 + 1.5 * roll;
      block(fallen ? w / teeth : 1.25, top - 0.4, top + tall, 2.4, x + ((k + 0.5) / teeth - 0.5) * w, front + 3.2 + out, 0.9, fallen ? (roll - 0.5) * 0.14 : 0);
    }
    for (let k = 0; k < 3; k++) if (h01(i * 5 + k * 11) > 0.35) slit(x + (h01(i + k * 9) - 0.5) * w * 0.7, top * (0.42 + 0.17 * k), front + 1.9 + out, h01(i * 13 + k) > 0.86, 1.1, 4);
  }
  // [x, half width at the foot, height, z, roofed]
  const TOWERS = [[0, 8, 52, -2, 1], [-26, 5.4, 41, -4, 1], [26, 5.2, 34, -4, 0], [-13, 3.4, 33, -12, 0], [13, 3.4, 37, -12, 1]] as const;
  for (const [x, r, top, z, roofed] of TOWERS) {
    hazed(new THREE.CylinderGeometry(r * 0.88, r * 1.08, top + 4, 8), x, top / 2 - 2, z, 0.95, Math.PI / 8);
    if (roofed) {
      hazed(new THREE.CylinderGeometry(r * 1.12, r * 0.9, r * 0.45, 8), x, top + r * 0.2, z, 0.8, Math.PI / 8);
      hazed(new THREE.ConeGeometry(r * 1.05, r * 2.5, 8), x, top + r * 1.65, z, 0.7, Math.PI / 8, x ? 0.03 : 0);
    } else for (let k = 0; k < 7; k++) {
      // the crown has come down: a ragged ring, high on one side
      const a = (k / 7) * Math.PI * 2, tall = 1 + 7 * Math.max(0, Math.cos(a - 1)) * (0.5 + 0.5 * h01(k + x));
      hazed(boxUV(r * 0.75, tall, 1.3), x + Math.sin(a) * r * 0.76, top + tall / 2 - 0.3, z + Math.cos(a) * r * 0.76, 0.85, a);
    }
    for (let k = 0; k < 4; k++) slit(x + (h01(k + x) - 0.5) * r * 0.5, top * 0.5 + k * top * 0.13, z - r * 1.02, k === 2 || (x !== 0 && k === 1), 1.1, 4);
  }
}
