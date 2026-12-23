import * as THREE from "three";
import { CHALK_STONES } from "../data/warden-chain";
import { tint } from "../engine/kit";
import { Frame, put, type Ctx } from "./props";

const CHALK = 0xf2ebdc;
const H = 2.5;
/** fingers of the open hand: the way each leans, where it leaves the palm, its length */
const FINGERS = [[0.42, 0.24], [0.13, 0.31], [-0.14, 0.29], [-0.42, 0.21]] as const;

/** A hewn standing stone, 0.62 m thick, narrowing upward. Its front stays flat so the chalk lies on it. */
function standingStone(seed: number) {
  const g = new THREE.BoxGeometry(1.2, H, 0.62, 3, 5, 1);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const t = y / H + 0.5;
    const wave = Math.sin(y * 3.1 + seed) * 0.05 + Math.sin(y * 7.3 + seed * 2.7 + Math.sign(x) * 2) * 0.03;
    p.setXYZ(i, x * (1.08 - 0.34 * t * t) + wave, y + (t > 0.99 ? -0.34 * Math.abs(x - 0.18) + Math.sin(seed) * x * 0.12 : 0), z > 0 ? z : z * (1.1 - 0.35 * t));
  }
  g.computeVertexNormals();
  const grey = new THREE.Color(0x8d8578), dark = new THREE.Color(0x4f493f), moss = new THREE.Color(0x5f6b38);
  return tint(g, (x, y, z, _nx, ny) => {
    const t = y / H + 0.5;
    const c = grey.clone().lerp(dark, Math.max(0, 0.75 - t * 1.6) + 0.14 * (Math.sin(x * 9 + y * 5 + seed) + 1) * 0.5);
    return c.lerp(moss, ny > 0.5 ? 0.85 : t > 0.85 || t < 0.25 ? 0.4 * (z > 0 ? 0.7 : 1) : 0);
  });
}

/**
 * The waystones between the forest path and Bram's grove, each with a child's chalk hand whose fingers
 * point the way (quests q_chalk_hands and q_warden_oath). All of it goes into a batch the overworld already
 * draws, so it adds no draw call.
 */
export function chalkStones(ctx: Ctx) {
  CHALK_STONES.forEach((s, i) => {
    const f = new Frame(s.x, ctx.h(s.x, s.z), s.z, s.face);
    put(ctx, "flat", standingStone(i * 1.9 + 0.6), f, 0, H / 2 - 0.3, 0);
    const chalk = (g: THREE.BufferGeometry) => put(ctx, "flat", g.rotateZ(s.turn), f, 0, 1.42, 0.325, 0, 0, 0, CHALK, false);
    chalk(new THREE.CircleGeometry(0.15, 9));
    for (const [lean, len] of FINGERS) chalk(new THREE.PlaneGeometry(0.068, len).translate(0, 0.13 + len / 2, 0).rotateZ(lean));
    chalk(new THREE.PlaneGeometry(0.075, 0.2).translate(0, 0.2, 0).rotateZ(1.25));
    ctx.col.circle(s.x, s.z, 0.65);
  });
}
