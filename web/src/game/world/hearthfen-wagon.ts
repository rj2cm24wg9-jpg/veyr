import { Vector3 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import { frame, lantern, unpackMarket } from "./hearthfen-market.ts";
import { WAGON_MESH } from "./hearthfen-wagon-meshes.ts";
import type { Ctx } from "./props";

/**
 * The carter's covered wagon, pulled up on the west verge inside the south gate and half unloaded for the market: its
 * open tail faces whoever walks in. It joins the village's own batches, so it adds no draw. Scenery only: nothing is
 * saved or sent.
 */
export const WAGON = { x: -4.5, z: -20.2, yaw: 1.85 } as const;
/** What stops a walker, in the wagon's own metres: x, z, width, depth */
const SOLID = [[0.25, 0, 3.5, 1.7], [-2.25, 0, 1.6, 0.85], [0.65, 1.46, 2.3, 1.25]] as const;

export function buildWagon(ctx: Ctx) {
  const at = frame(ctx, WAGON), p = new Vector3();
  ctx.batch.add("flat", ctx.M.flat, unpackMarket(WAGON_MESH, lowTier()).applyMatrix4(at));
  lantern(ctx, at, 1.4, 1.96, 0);
  for (const [x, z, w, d] of SOLID) {
    p.set(x, 0, z).applyMatrix4(at);
    ctx.col.box(p.x, p.z, w, d, WAGON.yaw);
  }
  const c = Math.cos(WAGON.yaw), s = Math.sin(WAGON.yaw);
  /** true under the wagon and round the goods set down beside it, so no grass grows through */
  const covers = (x: number, z: number) => {
    const dx = x - WAGON.x, dz = z - WAGON.z, u = dx * c - dz * s, v = dx * s + dz * c;
    return (u > -1.6 && u < 2.1 && v > -0.9 && v < 0.95) || (u > -0.55 && u < 1.95 && v > 0 && v < 2.1);
  };
  return { covers };
}
