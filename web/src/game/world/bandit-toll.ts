import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry } from "three";
import { boxUV } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * What these five live on: the road's tolls. An iron-bound coffer, and a table where the day's takings are counted.
 *
 * Draws: none of their own. Wood, iron, cloth and the candle's flame all join meshes the camp has already.
 */
const OAK = 0x9a7a62, IRON = 0x5a5550, GOLD = 0xd8a840, HALF = 0.36;
export const COFFER = { width: 1.1, depth: 0.72, side: 0.5, arch: 0.27 };

/** Half a drum lying along x, flat side down: a lid, or, thin, the iron that goes over one. */
const arch = (radius: number, long: number) => new CylinderGeometry(radius, radius, long, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, COFFER.arch / HALF, 1);

/** `f` looks out from its lock. */
export function banditCoffer(put: typeof Put, ctx: Ctx, f: Frame) {
  const { width: w, depth: d, side: h, arch: up } = COFFER;
  put(ctx, "planksDark", boxUV(w, h, d, 1, 1), f, 0, 0.06 + h / 2, 0, 0, 0, 0, OAK);
  put(ctx, "planksDark", arch(HALF, w), f, 0, 0.06 + h, 0, 0, 0, 0, 0xa88a70);
  for (const s of [-1, 1]) put(ctx, "planksDark", new BoxGeometry(0.16, 0.08, d - 0.06), f, s * (w / 2 - 0.14), 0.04, 0, 0, 0, 0, 0x6a5444); // feet
  // the iron: a band round the foot, one under the lid, and three straps up the front and over
  for (const y of [0.1, 0.06 + h - 0.03]) put(ctx, "metal", new BoxGeometry(w + 0.03, 0.06, d + 0.03), f, 0, y, 0, 0, 0, 0, IRON, false);
  for (const x of [-0.42, 0, 0.42]) {
    put(ctx, "metal", new BoxGeometry(0.085, h, d + 0.045), f, x, 0.06 + h / 2, 0, 0, 0, 0, IRON, false);
    put(ctx, "metal", arch(HALF + 0.022, 0.085), f, x, 0.06 + h, 0, 0, 0, 0, IRON, false);
    for (const y of [0.22, 0.38]) put(ctx, "metal", new IcosahedronGeometry(0.02, 0), f, x, y, d / 2 + 0.028, 0, 0, 0, 0x8a8478, false); // rivets
  }
  // hasp and padlock, and a ring at each end to carry it by
  put(ctx, "metal", new BoxGeometry(0.13, 0.17, 0.03), f, 0, 0.06 + h, d / 2 + 0.035, 0, 0, 0, 0x77716a, false);
  put(ctx, "metal", new TorusGeometry(0.05, 0.014, 5, 8, Math.PI), f, 0, 0.44, d / 2 + 0.06, 0, 0, 0, 0x8a8478, false);
  put(ctx, "metal", new BoxGeometry(0.15, 0.13, 0.055), f, 0, 0.385, d / 2 + 0.06, 0, 0, 0, 0x8c7440, false);
  for (const s of [-1, 1]) put(ctx, "metal", new TorusGeometry(0.075, 0.014, 5, 10), f, s * (w / 2 + 0.03), 0.33, 0, 0, Math.PI / 2, 0, IRON, false);
  return 0.06 + h + up;
}

const TOP = 0.74;
/** `f` looks out across the table at whoever must pay. The collider for it: 1.5 by 0.72. */
export function banditTollTable(put: typeof Put, ctx: Ctx, f: Frame) {
  const r = rng(77);
  for (const [z, x, tone] of [[-0.24, 0.03, 0xa08468], [0, -0.05, 0x8e7258], [0.24, 0.02, 0xa88c70]] as const) put(ctx, "planks", boxUV(1.5, 0.05, 0.225, 1, 1), f, x, TOP - 0.025, z, 0, (r() - 0.5) * 0.02, 0, tone);
  for (const s of [-1, 1]) {
    for (const lean of [-1, 1]) put(ctx, "bark", new CylinderGeometry(0.03, 0.036, 0.86, 6), f, s * 0.55, TOP / 2 - 0.02, 0, lean * 0.62, 0, 0, 0x6a5644);
    put(ctx, "bark", new CylinderGeometry(0.03, 0.03, 0.62, 5).rotateX(Math.PI / 2), f, s * 0.55, TOP - 0.075, 0, 0, 0, 0, 0x5c4a3a, false);
  }
  put(ctx, "bark", new CylinderGeometry(0.2, 0.22, 0.42, 9), f, 0.15, 0.21, -0.72, 0, 0, 0, 0x7a6450); // the counter's stump
  // the count: stacks in a row, a heap still to do, and a few that rolled
  const coin = (x: number, y: number, z: number, tall: number) => put(ctx, "metal", new CylinderGeometry(0.042, 0.042, tall, 8), f, x, TOP + y + tall / 2, z, 0, r() * 6, 0, r() < 0.3 ? 0xb8bcc0 : GOLD, false);
  for (let k = 0; k < 6; k++) coin(-0.52 + k * 0.105, 0, 0.16 + (r() - 0.5) * 0.03, 0.05 + ((k * 5) % 7) * 0.016);
  for (let k = 0; k < 26; k++) {
    // round and round from the top of the heap down, each lying on those under it
    const q = k * 2.39996, far = Math.sqrt(k / 25);
    put(ctx, "metal", new CylinderGeometry(0.042, 0.042, 0.012, 7), f, 0.36 + Math.cos(q) * far * 0.2, TOP + 0.008 + (1 - far) * 0.085, 0.06 + Math.sin(q) * far * 0.14, Math.sin(q) * (1 - far * 0.8) * 0.7 + (r() - 0.5) * 0.3 * (1 - far), 0, -Math.cos(q) * (1 - far * 0.8) * 0.7, r() < 0.2 ? 0xb8bcc0 : GOLD, false);
  }
  // somebody's purse, cut from its strings, and the candle it was counted by
  put(ctx, "flat", new IcosahedronGeometry(0.1, 1).scale(1.15, 0.7, 0.9), f, -0.42, TOP + 0.06, -0.14, 0, 0.5, 0, 0x6e3528);
  put(ctx, "flat", new CylinderGeometry(0.055, 0.03, 0.07, 7), f, -0.31, TOP + 0.075, -0.17, 0, 0, -1.2, 0x7d4030, false);
  put(ctx, "flat", new CylinderGeometry(0.03, 0.036, 0.12, 7), f, 0.02, TOP + 0.06, -0.16, 0, 0, 0, 0xd8ccb0, false);
  put(ctx, "ember", new IcosahedronGeometry(0.02, 0).scale(0.8, 1.9, 0.8), f, 0.02, TOP + 0.155, -0.16, 0, 0, 0, 0xffffff, false);
  const flame = f.at(0.02, TOP + 0.17, -0.16);
  ctx.glows.push({ x: flame.x, y: flame.y, z: flame.z, size: 1.7, color: 0xffa040 });
  // the tally of carts, chalked in fives on a board against the table's leg
  const back = -0.24, foot = 0.5;
  put(ctx, "planksDark", boxUV(0.62, 0.62, 0.035, 1, 1), f, 0.34, 0.3, foot, back, 0, 0.03, 0x54463c);
  const chalk = (x: number, y: number, long: number, roll: number) => put(ctx, "flat", new BoxGeometry(0.015, long, 0.006).rotateZ(roll), f, 0.34 + x, 0.3 + y * Math.cos(back), foot + 0.022 + y * Math.sin(back), back, 0, 0, 0xd8d0be, false);
  for (const [cx, cy, n] of [[-0.14, 0.15, 5], [0.14, 0.15, 5], [-0.14, -0.08, 5], [0.12, -0.08, 3]] as const) {
    for (let k = 0; k < Math.min(4, n); k++) chalk(cx - 0.075 + k * 0.05, cy, 0.14 + r() * 0.03, (r() - 0.5) * 0.12);
    if (n === 5) chalk(cx, cy, 0.24, 1.05);
  }
}
