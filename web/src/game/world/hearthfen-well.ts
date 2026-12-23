import { Color, CylinderGeometry } from "three";
import { boxUV, tint } from "../engine/kit.ts";
import { lowTier } from "../engine/lowTier.ts";
import { buildHoney } from "./hearthfen-honey.ts";
import { WELL, frame, lantern, unpackMarket } from "./hearthfen-market.ts";
import { WELL_MESH, YARD_MESH } from "./hearthfen-well-meshes.ts";
import { buildSupper } from "./hearthfen-supper.ts";
import { buildWagon } from "./hearthfen-wagon.ts";
import { buildWorkshop } from "./hearthfen-workshop.ts";
import type { Ctx } from "./props";

/**
 * Hearthfen's well, and wash day beside it. The windlass is turned so the villager who stops at its east side stands
 * between the posts. Everything joins the village's own batches, so it adds no draw; its sign and bucket swing with the noticeboard's
 * (hearthfen-sway.ts). Scenery only: nothing is saved or sent.
 */
export { WELL };
/** What stands round the well and stops a walker: metres east and north of it, and how wide */
const PAILS = [[-1.15, -1.9, 0.18], [-0.5, -2.16, 0.18]] as const;
const TUB = [-2.05, -2.1, 0.44] as const, STOOL = [-1.62, -2.75, 0.18] as const;
const LINE = { x: -2.83, z: -1.1, w: 0.2, d: 3.15, yaw: 0.067 } as const;

/** `covers` is true on the flags and under the washing, so no grass grows through them. */
export function buildWellYard(ctx: Ctx) {
  const low = lowTier(), at = frame(ctx, WELL), yard = frame(ctx, { ...WELL, yaw: 0 });
  // the drum: green with damp at its foot, streaked dark below the stones the bucket is hauled over
  const drum = tint(new CylinderGeometry(1, 1.05, 0.9, low ? 12 : 16, 1, true).translate(0, 0.45, 0), (x, y, z) => {
    const foot = 1 - y / 0.9, wet = Math.max(0, z) * (0.6 + 0.4 * Math.sin(x * 9)), moss = Math.max(0, Math.sin(Math.atan2(z, x) * 3 + 0.8)) * foot;
    return new Color(1.04 - 0.58 * foot - 0.2 * wet, 1.0 - 0.56 * foot - 0.17 * wet + 0.1 * moss, 0.96 - 0.5 * foot - 0.16 * wet - 0.12 * moss);
  });
  ctx.batch.add("stone", ctx.M.stone, drum.applyMatrix4(at));
  ctx.batch.add("flat", ctx.M.flat, unpackMarket(WELL_MESH, low).applyMatrix4(at));
  ctx.batch.add("flat", ctx.M.flat, unpackMarket(YARD_MESH, low).applyMatrix4(yard));
  for (const s of [-1, 1]) ctx.batch.add("shingle", ctx.M.shingle, boxUV(2.7, 0.08, 1, 2, 2).rotateX(s * 0.6).translate(0, 2.42, s * 0.42).applyMatrix4(at));
  lantern(ctx, at, -1.55, 2, 0);

  ctx.col.circle(WELL.x, WELL.z, 1.15);
  for (const [x, z, r] of [...PAILS, TUB, STOOL]) ctx.col.circle(WELL.x + x, WELL.z + z, r);
  ctx.col.box(WELL.x + LINE.x, WELL.z + LINE.z, LINE.w, LINE.d, LINE.yaw);

  const covers = (x: number, z: number) => {
    const dx = x - WELL.x, dz = z - WELL.z;
    return Math.hypot(dx, dz) < (dz < 0.4 ? 2.1 : 1.2) || (dx > -3.2 && dx < -1.4 && dz > -3 && dz < 0.7);
  };
  return { covers };
}

/** The village's lived-in ground beyond the market stall: the well, Tanic's workshop, the supper table by the gate, the carter's wagon across from it and Penn's honey lean-to. */
export function buildWell(ctx: Ctx) {
  const yards = [buildWellYard(ctx), buildWorkshop(ctx), buildSupper(ctx), buildWagon(ctx), buildHoney(ctx)];
  return { covers: (x: number, z: number) => yards.some((y) => y.covers(x, z)) };
}
