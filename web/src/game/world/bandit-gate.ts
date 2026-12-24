import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, TorusGeometry, Vector3 } from "three";
import { rng } from "../engine/noise.ts";
import { pole, sheet } from "./bandit-tent.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * The way into the bandits' camp, where the old quarry road runs between the ends of their stakes: a tall pole either
 * side, an iron basket of live coals at its head, and a torn cloth with their mark on it hung facing the road.
 * Everything joins meshes the camp is already drawn with, and the light is the game's own glows.
 */
export const BASKET = 3.15, CLOTH = { wide: 0.95, long: 1.55, top: 2.62 };
const WOOD = 0x6e553c, IRON = 0x3a3634;

/**
 * One pole. `f` looks into the camp along x, so the cloth hangs on the side travellers come from (-x). `side` is which
 * side of the road it stands on along z (1 or -1): the cloth is hung towards the road, and torn differently on each.
 */
export function banditGatePole(put: typeof Put, ctx: Ctx, f: Frame, side: 1 | -1) {
  const r = rng(side > 0 ? 41 : 67), V = (x: number, y: number, z: number) => new Vector3(x, y, z);
  put(ctx, "bark", pole(V(0, -0.3, side * 0.12), V(0, BASKET, 0), 0.085, 7), f, 0, 0, 0, 0, 0, 0, WOOD);
  for (const x of [-1, 1]) put(ctx, "bark", pole(V(x * 0.55, -0.1, side * 0.35), V(0, 1.05, side * 0.06), 0.055), f, 0, 0, 0, 0, 0, 0, WOOD);
  // the arm the cloth hangs from, a little askew
  const z0 = side * 0.18, z1 = -side * (CLOTH.wide + 0.12);
  put(ctx, "bark", pole(V(-0.12, CLOTH.top + 0.06, z0), V(-0.12, CLOTH.top - 0.02, z1), 0.045), f, 0, 0, 0, 0, 0, 0, WOOD);

  // the basket: two hoops and the bars between them, heaped over with coals
  for (const [y, wide] of [[0.02, 0.17], [0.34, 0.29]]) put(ctx, "metal", new TorusGeometry(wide, 0.024, 4, 10).rotateX(Math.PI / 2), f, 0, BASKET + y, 0, 0, 0, 0, IRON, false);
  for (let k = 0; k < 7; k++) {
    const q = (k / 7) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    put(ctx, "metal", pole(V(c * 0.16, BASKET, s * 0.16), V(c * 0.31, BASKET + 0.42, s * 0.31), 0.022, 4), f, 0, 0, 0, 0, 0, 0, IRON, false);
  }
  for (let k = 0; k < 15; k++) {
    const q = k * 2.4, out = 0.23 * Math.sqrt(k / 15), s = 0.085 + r() * 0.05;
    const hot = k % 4 !== 3; // here and there one burnt out
    put(ctx, hot ? "ember" : "bark", new IcosahedronGeometry(s, 0), f, Math.cos(q) * out, BASKET + 0.44 - out * 0.75 + r() * 0.05, Math.sin(q) * out, r() * 3, r() * 3, 0, hot ? 0xffffff : 0x2e2723, false);
  }

  // the cloth. u runs out along the arm, v down from it
  const tear = Array.from({ length: 9 }, () => r() * 0.32), sway = side * 0.7;
  const at = (u: number, v: number) => {
    const fold = 0.05 * Math.sin(u * 9 + sway) * (0.35 + v), k = Math.min(7, Math.floor(u * 8)), ragged = tear[k] + (tear[k + 1] - tear[k]) * (u * 8 - k);
    return V(-0.17 - fold - 0.1 * v * v, CLOTH.top - v * CLOTH.long + ragged * v ** 6, -side * (0.06 + u * CLOTH.wide * (1 - 0.08 * v)));
  };
  const red = new Color(0x66302a), lit = new Color(0x84503a), mud = new Color(0x3c2620), back = new Color(0x4a1f15), out = new Color();
  const cloth = sheet((i, j) => at(side > 0 ? 1 - i / 8 : i / 8, j / 6), 8, 6, (_p, i, j, inside) => {
    if (inside) return out.copy(back);
    out.copy(red).lerp(lit, Math.max(0, 0.7 - j * 0.28)); // the coals above it catch the top
    return out.lerp(mud, Math.max(0, (j - 3) * 0.2)).multiplyScalar(i % 2 ? 0.86 : 1.06);
  });
  put(ctx, "flat", cloth, f, 0, 0, 0);

  // their mark, daubed on in bone white: two blades crossed, a guard to each
  const pos: number[] = [], col: number[] = [], bone = new Color(0xc4ae86), worn = new Color(0x9a7a58), dab = new Color();
  const daub = (a: [number, number], b: [number, number], wide: number, point = 1) => {
    const n = 4, du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), pu = (-dv / l) * wide, pv = (du / l) * wide * 0.62;
    const thin = (k: number) => point + (1 - point) * Math.min(1, k / 2); // a blade comes to its point
    const on = (k: number, s: number) => at(Math.min(1, Math.max(0, a[0] + (du * k) / n + pu * s * thin(k))), a[1] + (dv * k) / n + pv * s * thin(k)).add(V(-0.03, 0, 0));
    for (let k = 0; k < n; k++) {
      const p = [on(k, -1), on(k + 1, -1), on(k + 1, 1), on(k, 1)];
      const face = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).x < 0; // turned to the road
      for (const q of face ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(p[q].x, p[q].y, p[q].z); dab.copy(worn).lerp(bone, 0.3 + 0.7 * r()); col.push(dab.r, dab.g, dab.b); }
    }
  };
  daub([0.22, 0.14], [0.78, 0.62], 0.048, 0.15);
  daub([0.78, 0.14], [0.22, 0.62], 0.048, 0.15);
  daub([0.58, 0.57], [0.75, 0.46], 0.03);
  daub([0.42, 0.57], [0.25, 0.46], 0.03);
  const mark = new BufferGeometry();
  mark.setAttribute("position", new Float32BufferAttribute(pos, 3));
  mark.setAttribute("color", new Float32BufferAttribute(col, 3));
  mark.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
  mark.computeVertexNormals();
  put(ctx, "flat", mark, f, 0, 0, 0, 0, 0, 0, 0xffffff, false);

  const g = f.at(-0.1, BASKET + 0.45, 0);
  ctx.glows.push({ x: g.x, y: g.y, z: g.z, size: 3.4, color: 0xff8a38 });
}
