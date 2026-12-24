import { NOTICE_TURN, OWN_HOME, homeChimney, homeTurn, noticePaneColor, turnGlow } from "../engine/home-windows";
import { BOARD } from "./noticeboard-sight";
import * as THREE from "three";
import { boxUV } from "../engine/kit";
import type { Ctx } from "./props";
import { Frame, groundMin, put } from "./props";
import { buildHome } from "../look/homes";

/** K1's small, reusable vocabulary. All pieces are code-built and batched by material. */
export type VillageHouseSpec = {
  roof?: "thatch" | "shingle";
  chimney?: boolean;
  doorX?: number;
  h?: number;
  seed?: number;
  stoneGround?: boolean;
};

export type VillageHouse = { frame: Frame; door: THREE.Vector3; base: number };

const WOOD = 0x4a3f34;
/**
 * A lantern on a post at the noticeboard's side: the next thing to walk to once you have found home.
 * It joins the village's own batches and halos, so it adds no draw and no light.
 */
export function noticeLantern(ctx: Ctx) {
  const side = 1.45, x = BOARD.x + Math.cos(BOARD.rot) * side, z = BOARD.z - Math.sin(BOARD.rot) * side;
  const f = new Frame(x, ctx.h(x, z), z, BOARD.rot);
  put(ctx, "flat", boxUV(0.16, 2.3, 0.16), f, 0, 1.15, 0, 0, 0, 0, WOOD);
  put(ctx, "window", new THREE.BoxGeometry(0.34, 0.42, 0.34), f, 0, 2.53, 0, 0, 0, 0, noticePaneColor(), false);
  for (const dx of [-0.17, 0.17]) for (const dz of [-0.17, 0.17]) put(ctx, "metal", boxUV(0.04, 0.46, 0.04), f, dx, 2.53, dz, 0, 0, 0, 0x2e3034, false);
  put(ctx, "metal", boxUV(0.46, 0.06, 0.46), f, 0, 2.31, 0, 0, 0, 0, 0x2e3034, false);
  put(ctx, "metal", new THREE.ConeGeometry(0.34, 0.22, 4), f, 0, 2.87, 0, 0, Math.PI / 4, 0, 0x2e3034, false);
  const p = f.at(0, 2.53, 0);
  ctx.glows.push(turnGlow(p, 2.6, NOTICE_TURN));
  ctx.col.box(x, z, 0.24, 0.24, BOARD.rot);
}

/** Assemble one Hearthfen house from the K1 pieces. The same function is usable by future zones. */
export function buildVillageHouse(ctx: Ctx, x: number, z: number, w: number, d: number, rot: number, spec: VillageHouseSpec = {}): VillageHouse {
  const base = groundMin(ctx, x, z, w, d, rot), f = new Frame(x, base, z, rot);
  const plinth = 0.55, h = spec.h ?? 2.7, seed = spec.seed ?? 0, doorX = spec.doorX ?? 0;
  const windows = ([[-w / 2 + 1.1, d / 2 + 0.06, 0], [w / 2 - 1.1, d / 2 + 0.06, 0], [0, -d / 2 - 0.06, Math.PI]] as const).filter(([wx, , yaw]) => yaw !== 0 || Math.abs(wx - doorX) >= 1.25);
  const home = buildHome(ctx, f, { w, d, h, plinth, pitch: 0.92, over: 0.55, roof: spec.roof ?? "thatch", stone: spec.stoneGround ? h : 0, doorX, chimney: spec.chimney !== false, seed, windows, flowers: true });
  const door = f.at(doorX, 0, d / 2 + 1.28);
  for (const p of home.panes) ctx.glows.push(turnGlow(p, 2.2, homeTurn(seed)));
  if (home.chimney) {
    homeChimney(home.chimney, seed);
    ctx.smoke.push(home.chimney);
  }
  ctx.col.box(x, z, w + 0.5, d + 0.5, rot);
  if (spec.seed === OWN_HOME) noticeLantern(ctx); // raised with your house, the pair you steer by at dusk
  return { frame: f, door, base };
}

