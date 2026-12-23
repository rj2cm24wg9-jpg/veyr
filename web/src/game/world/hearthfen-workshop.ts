import { Vector3 } from "three";
import { lowTier } from "../engine/lowTier.ts";
import { trodden } from "./hearthfen-ground.ts";
import { frame, lantern, unpackMarket } from "./hearthfen-market.ts";
import { WORKSHOP_MESH } from "./hearthfen-workshop-meshes.ts";
import type { Ctx } from "./props";

/**
 * Tanic's open-air workshop, along the front of his house: where a new player's first errand sends them. A bench, a
 * cart wheel half built, a finished one, boards seasoning in a rack and a log on the horses. It joins the village's own
 * batches, so it adds no draw. Scenery only: nothing is saved or sent.
 */
const TURN = Math.PI / 2 - 0.08;
/** The ground under the middle of the house's front wall: +x runs south along the wall, +z out towards the bell. */
export const WORKSHOP = { x: -11.5 + Math.sin(TURN) * 2.5, z: 10 + Math.cos(TURN) * 2.5, yaw: TURN } as const;
/** What stops a walker, in the workshop's own metres: x, z, width, depth */
const SOLID = [
  [-2.5, 0.72, 2.2, 0.75], [-4.0, 1.32, 0.95, 0.4], [2.95, 0.42, 1.2, 0.5], [4.3, 0.55, 0.5, 0.5], [-6.25, 0.45, 1.8, 0.95], [-6.1, 2.52, 2.1, 0.75],
] as const;

export function buildWorkshop(ctx: Ctx) {
  const at = frame(ctx, WORKSHOP), p = new Vector3();
  ctx.batch.add("flat", ctx.M.flat, unpackMarket(WORKSHOP_MESH, lowTier()).applyMatrix4(at));
  trodden(ctx, at, -2.9, 1.3, 2.7, 1.6, 8);
  lantern(ctx, at, -5.5, 1.98, 0.68);
  for (const [x, z, w, d] of SOLID) {
    p.set(x, 0, z).applyMatrix4(at);
    ctx.col.box(p.x, p.z, w, d, TURN);
  }
  const c = Math.cos(TURN), s = Math.sin(TURN);
  /** true under the furniture and on the trodden, dusty ground between it, so no grass grows through */
  const covers = (x: number, z: number) => {
    const dx = x - WORKSHOP.x, dz = z - WORKSHOP.z, u = dx * c - dz * s, v = dx * s + dz * c;
    return (u > -7.4 && u < -1.3 && v > -0.2 && v < (u < -3.6 ? 3.2 : 1.7)) || (u > 2.3 && u < 4.7 && v > 0 && v < 1);
  };
  return { covers };
}
