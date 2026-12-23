import { Vector3 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import { SUPPER } from "./hearthfen-closing.ts";
import { trodden } from "./hearthfen-ground.ts";
import { frame, lantern, unpackMarket } from "./hearthfen-market.ts";
import { RAIL_MESH, SUPPER_MESH } from "./hearthfen-supper-meshes.ts";
import type { Ctx } from "./props";

/**
 * Where the market eats: a long table under an awning on the green behind the noticeboard, and the rail by the gate
 * where travellers leave saddle and packs. It joins the village's own batches, so it adds no draw. Scenery only:
 * nothing is saved or sent, and there is no fire here, because every fire in the game can be used.
 */
export { SUPPER };
export const RAIL = { x: 6.1, z: -18.6, yaw: -1.75 } as const;
/** What stops a walker, in each piece's own metres: x, z, width, depth */
const SOLID = [
  [SUPPER, [[0, 0, 2.7, 1.9], [-1.9, 1.3, 0.14, 0.14], [1.9, 1.3, 0.14, 0.14], [-1.9, -1.3, 0.14, 0.14], [1.9, -1.3, 0.14, 0.14], [2.3, -0.1, 1.1, 1.5], [2.32, 0.95, 0.5, 0.5]]],
  [RAIL, [[0.05, 0.2, 3, 0.75]]],
] as const;

export function buildSupper(ctx: Ctx) {
  const low = lowTier(), p = new Vector3();
  for (const [spot, mesh] of [[SUPPER, SUPPER_MESH], [RAIL, RAIL_MESH]] as const) ctx.batch.add("flat", ctx.M.flat, unpackMarket(mesh, low).applyMatrix4(frame(ctx, spot)));
  trodden(ctx, frame(ctx, SUPPER), 0, 0.1, 2.5, 1.9, 3);
  lantern(ctx, frame(ctx, SUPPER), 0, 1.84, 1.3);
  for (const [spot, boxes] of SOLID) for (const [x, z, w, d] of boxes) {
    p.set(x, 0, z).applyMatrix4(frame(ctx, spot));
    ctx.col.box(p.x, p.z, w, d, spot.yaw);
  }
  const within = (s: typeof SUPPER | typeof RAIL, x: number, z: number, left: number, right: number, back: number, front: number) => {
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.yaw), i = Math.sin(s.yaw), u = dx * c - dz * i, v = dx * i + dz * c;
    return u > left && u < right && v > back && v < front;
  };
  /** true under the awning, where feet have worn the grass away, and along the rail */
  const covers = (x: number, z: number) => within(SUPPER, x, z, -1.8, 3, -1.3, 1.4) || within(RAIL, x, z, -1.6, 1.6, -0.2, 0.75);
  return { covers };
}
