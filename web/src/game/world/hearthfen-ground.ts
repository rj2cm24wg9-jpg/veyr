import { BufferGeometry, Color, Float32BufferAttribute, Vector3, type Matrix4 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import type { Ctx } from "./props";

const EARTH = new Color(0x6f6040), TURF = new Color(0x57673a), EDGE = EARTH.clone().lerp(TURF, 0.35);

/**
 * Grass worn to earth where people stand and work: an uneven patch laid on the real ground, fading into the turf at its
 * rim. With `lane` its front (+z) runs on, bare, to meet a road. Centre and radii are in the piece's own metres. It joins the village's "flat" batch, so it adds no draw.
 */
export function trodden(ctx: Ctx, m: Matrix4, x: number, z: number, rx: number, rz: number, seed: number, lane = false) {
  const SIDES = lowTier() ? 6 : 9;
  const p = new Vector3(), pos: number[] = [], col: number[] = [];
  const put = (side: number, ring: number) => {
    const i = side % SIDES, a = (i / SIDES) * Math.PI * 2;
    const on = lane && ring > 1 && Math.sin(a) > 0.6;
    const r = ring && (ring > 1 ? (on ? 1.4 : 1) + 0.22 * Math.sin(i * 2.4 + seed) : 0.5 + 0.12 * Math.sin(i * 3.7 + seed));
    p.set(x + Math.cos(a) * rx * r, 0, z + Math.sin(a) * rz * r).applyMatrix4(m);
    pos.push(p.x, ctx.h(p.x, p.z) + (ring > 1 ? 0.004 : 0.022), p.z);
    col.push(...(ring > 1 ? (on ? EDGE : TURF) : EARTH).toArray());
  };
  for (let i = 0; i < SIDES; i++) for (const [s, r] of [[0, 0], [i + 1, 1], [i, 1], [i, 1], [i + 1, 1], [i + 1, 2], [i, 1], [i + 1, 2], [i, 2]]) put(s, r);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  ctx.batch.add("flat", ctx.M.flat, g, false);
}
