import * as THREE from "three";
import { boxUV } from "../engine/kit.ts";
import { lowTier } from "../engine/lowTier.ts";
import { put, type Ctx, type Frame } from "../world/props.ts";

/** What a mason adds to a plain curtain wall. All of it stands inside the colliders the plain wall has; Low keeps the plain wall. */

const luck = (a: number, b: number) => {
  const x = Math.sin(a * 91.7 + b * 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/** A merlon: capped, no two quite the same height, a few of them broken off. */
export function merlon(ctx: Ctx, f: Frame, w: number, h: number, d: number, x: number, y: number, z: number, yaw = 0) {
  const k = luck(f.x + x * 3.1, f.z + z * 2.3), broken = !lowTier() && k > 0.88;
  const tall = lowTier() ? h : broken ? h * (0.35 + 2 * (k - 0.88)) : h * (0.92 + 0.14 * luck(x, k));
  const foot = y - h / 2;
  put(ctx, "stone", boxUV(w, tall, d, 2, 2), f, x, foot + tall / 2, z, 0, yaw, broken ? 0.12 : 0);
  if (!lowTier() && !broken) put(ctx, "stone", boxUV(w + 0.14, 0.13, d + 0.14, 2, 2), f, x, foot + tall + 0.05, z, 0, yaw, 0, 0xc8c0b0);
}

/** Stepped buttress against the face that looks along `side` in z; `out` is how far its foot reaches. */
export function buttress(ctx: Ctx, f: Frame, x: number, face: number, side: 1 | -1, tall: number, out: number) {
  if (lowTier()) return;
  put(ctx, "stone", boxUV(1.0, tall * 0.55, out, 2, 2), f, x, tall * 0.275, face + (side * out) / 2, 0, 0, 0, 0xe4dccc);
  put(ctx, "stone", boxUV(0.84, tall * 0.35, out * 0.62, 2, 2), f, x, tall * 0.7, face + side * out * 0.31, 0, 0, 0, 0xe4dccc);
  // weathered caps that throw the rain clear
  put(ctx, "stone", boxUV(1.08, 0.12, out * 1.05, 2, 2), f, x, tall * 0.56, face + side * out * 0.52, side * 0.5, 0, 0, 0xb8b0a0);
  put(ctx, "stone", boxUV(0.92, 0.12, out * 0.8, 2, 2), f, x, tall * 0.885, face + side * out * 0.34, side * 0.6, 0, 0, 0xb8b0a0);
}

/** A row of stone brackets under a wall-walk, with the course they carry. */
export function corbels(ctx: Ctx, f: Frame, len: number, y: number, face: number, side: 1 | -1) {
  if (lowTier()) return;
  const n = Math.max(2, Math.round(len / 0.95));
  for (let i = 0; i < n; i++) put(ctx, "stone", boxUV(0.26, 0.42, 0.34, 2, 2), f, -len / 2 + (len * (i + 0.5)) / n, y - 0.21, face + side * 0.1, side * 0.32, 0, 0, 0xd0c8b8);
}

/** An iron-bound cresset or arrow loop's stone surround: a dark slit that has a frame, so it reads as a hole and not a mark. */
export function loop(ctx: Ctx, f: Frame, x: number, y: number, face: number, side: 1 | -1) {
  if (lowTier()) return;
  put(ctx, "flat", new THREE.BoxGeometry(0.16, 1.1, 0.1), f, x, y, face + side * 0.02, 0, 0, 0, 0x14110e, false);
  for (const s of [-1, 1]) put(ctx, "stone", boxUV(0.2, 1.35, 0.16, 2, 2), f, x + s * 0.18, y, face + side * 0.04, 0, 0, 0, 0xc8c0b0);
  put(ctx, "stone", boxUV(0.62, 0.18, 0.2, 2, 2), f, x, y + 0.72, face + side * 0.05, 0, 0, 0, 0xd8d0c0);
}

/**
 * A hall's roof timbers: stone corbels above head height, wall posts, braces and a tie beam across, with old hangings between
 * them on the long walls. The hall runs along z. Nothing hangs low enough to touch.
 */
export function trusses(ctx: Ctx, f: Frame, x0: number, x1: number, z0: number, z1: number, high: number, hangings: readonly number[]) {
  if (lowTier()) return;
  const n = Math.max(2, Math.round((z1 - z0) / 5)), foot = 2.95, oak = 0x5a4632;
  for (let i = 0; i <= n; i++) {
    const z = z0 + 0.55 + ((z1 - z0 - 1.1) * i) / n;
    put(ctx, "timber", new THREE.BoxGeometry(x1 - x0, 0.42, 0.36), f, (x0 + x1) / 2, high - 0.45, z, 0, 0, 0, oak);
    for (const [x, s] of [[x0, 1], [x1, -1]] as const) {
      put(ctx, "stoneDark", boxUV(0.5, 0.34, 0.5, 2, 2), f, x + s * 0.5, foot, z, 0, 0, s * 0.12, 0xb8b0a8);
      put(ctx, "stoneDark", boxUV(0.34, 0.3, 0.38, 2, 2), f, x + s * 0.42, foot - 0.3, z, 0, 0, s * 0.3, 0xa8a098);
      put(ctx, "timber", new THREE.BoxGeometry(0.3, high - foot - 0.7, 0.32), f, x + s * 0.47, (high + foot) / 2 - 0.2, z, 0, 0, 0, oak);
      put(ctx, "timber", new THREE.BoxGeometry(2.1, 0.24, 0.24), f, x + s * 1.3, high - 1.35, z, 0, 0, s * 0.82, oak);
      if (i === n || !hangings.length) continue;
      const mid = z + (z1 - z0 - 1.1) / n / 2, k = luck(i + z0, s * 3 + 5);
      if (k < 0.35) continue;
      // hung from a rail, a little askew, its foot worn into tails
      const w = 1.5, tall = 2.6 + k, cloth = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, -tall], [w / 4, -tall + 0.35 * k], [0, -tall - 0.25], [-w / 4, -tall + 0.5 * k], [-w / 2, -tall + 0.1]].map(([a, b]) => new THREE.Vector2(a, b)));
      const g = new THREE.ShapeGeometry(cloth), uv = g.getAttribute("uv");
      for (let v = 0; v < uv.count; v++) uv.setX(v, uv.getX(v) + 200); // cloth (look/lay.ts)
      put(ctx, "flat", g, f, x + s * 0.42, high - 1.1, mid, 0, s * Math.PI / 2, 0.02 * (k - 0.5), hangings[i % hangings.length]);
      put(ctx, "timber", new THREE.BoxGeometry(0.07, 0.07, w + 0.3), f, x + s * 0.43, high - 1.08, mid, 0, 0, 0, oak);
    }
  }
}
