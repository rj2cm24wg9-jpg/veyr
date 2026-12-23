import { Vector3 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import { HONEY_MESH } from "./hearthfen-honey-meshes.ts";
import { frame, lantern, unpackMarket } from "./hearthfen-market.ts";
import type { Ctx } from "./props";

/**
 * Old Penn's honey lean-to, against the end wall that faces the east road: where the hives' honey is pressed and the
 * candles are dipped. It joins the village's own batches, so it adds no draw. Scenery only: nothing is saved or sent.
 */
const HOUSE = { x: 14.5, z: -7, yaw: -Math.PI / 2 - 0.12, w: 6 } as const;
/** The ground under the middle of that wall; +z runs out towards the road. */
export const HONEY = { x: HOUSE.x + (Math.cos(HOUSE.yaw) * HOUSE.w) / 2, z: HOUSE.z - (Math.sin(HOUSE.yaw) * HOUSE.w) / 2, yaw: HOUSE.yaw + Math.PI / 2 } as const;
/** What stops a walker, in its own metres: x, z, width, depth. All one block: there is nowhere to be pinned. */
const SOLID = [0, 0.75, 4.6, 1.65] as const;

export function buildHoney(ctx: Ctx) {
  const at = frame(ctx, HONEY), p = new Vector3(SOLID[0], 0, SOLID[1]).applyMatrix4(at);
  ctx.batch.add("flat", ctx.M.flat, unpackMarket(HONEY_MESH, lowTier()).applyMatrix4(at));
  lantern(ctx, at, 0.45, 1.68, 1.5);
  ctx.col.box(p.x, p.z, SOLID[2], SOLID[3], HONEY.yaw);
  const c = Math.cos(HONEY.yaw), s = Math.sin(HONEY.yaw);
  /** true under the roof, so no grass grows through the floor */
  const covers = (x: number, z: number) => {
    const dx = x - HONEY.x, dz = z - HONEY.z, u = dx * c - dz * s, v = dx * s + dz * c;
    return Math.abs(u) < 2.4 && v > -0.2 && v < 1.75;
  };
  return { covers };
}
