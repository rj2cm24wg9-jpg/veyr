import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from "three";
import type { Ctx } from "./props";

/**
 * The old market paving: what is left of a flagged square, sunk into the earth where people still stand and cross. An
 * apron before the stall and a crossing over the lane to the well. Flat stones, their edges lost in the dirt, on the
 * real ground, so nothing to trip on or collide with; they join the village's "flat" batch, so they add no draw.
 */
const STONE = 0.64, GONE = 0.13;
const TONES = [0x94876c, 0x83765d, 0x9f9070, 0x757250].map((c) => new Color(c)), MUD = new Color(0x65543a);

/** A run of flags `long` by `wide` metres round x, z of `m`, along its x. `sunk` (0 to 1) is how far the ground has taken it. */
export type Run = { m: Matrix4; x: number; z: number; long: number; wide: number; seed: number; sunk: number };

export function paving(ctx: Ctx, runs: readonly Run[]) {
  const pos: number[] = [], col: number[] = [], spots: { x: number; z: number }[] = [], p = new Vector3(), c = new Color();
  for (const { m, x, z, long, wide, seed, sunk } of runs) {
    let s = seed;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const rows = Math.max(1, Math.round(wide / STONE)), n = Math.round(long / STONE);
    for (let row = 0; row < rows; row++) for (let k = 0; k < n; k++) {
      const u = ((k + (row % 2 ? 0.75 : 0.25)) / n - 0.5) * long + (r() - 0.5) * 0.1, v = ((row + 0.5) / rows - 0.5) * wide + (r() - 0.5) * 0.12;
      const turn = (r() - 0.5) * 0.36, tone = TONES[Math.floor(r() * TONES.length)], light = 0.88 + r() * 0.2, lost = r();
      if (lost < GONE + sunk * 0.08) continue;
      const mud = Math.min(0.75, sunk * (0.35 + r() * 0.6)), size = 1 - mud * 0.25, corners: number[][] = [];
      // squarish, one in three with a corner knocked off
      const shape = r() < 0.34 ? [0.72, 2.3, 3.7, 4.55, 5.65] : [0.74, 2.36, 3.88, 5.5];
      for (const a of shape) {
        const q = STONE * size * (0.6 + r() * 0.1);
        p.set(x + u + Math.cos(a + turn) * q * 1.04, 0, z + v + Math.sin(a + turn) * q * 0.92).applyMatrix4(m);
        c.copy(tone).multiplyScalar(light * (0.8 + 0.3 * r())).lerp(MUD, Math.min(1, 0.45 + mud * 0.4 + r() * 0.5));
        corners.push([p.x, ctx.h(p.x, p.z) + 0.028, p.z, c.r, c.g, c.b]);
      }
      // the clean, worn middle, fading to earth at the edge
      const mid = corners[0].map((_, i) => corners.reduce((q, w) => q + w[i], 0) / corners.length), sides = corners.length;
      c.copy(tone).multiplyScalar(light).lerp(MUD, mud * 0.5);
      corners.push([mid[0], ctx.h(mid[0], mid[2]) + 0.028, mid[2], c.r, c.g, c.b]);
      for (let t = 0; t < sides; t++) for (const i of [sides, (t + 1) % sides, t]) { pos.push(...corners[i].slice(0, 3)); col.push(...corners[i].slice(3)); }
      spots.push({ x: mid[0], z: mid[2] });
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3));
  ctx.batch.add("flat", ctx.M.flat, g, false);
  /** true on a stone, so no grass grows through it */
  return { spots, covers: (x: number, z: number) => spots.some((q) => Math.hypot(q.x - x, q.z - z) < STONE * 0.6) };
}
