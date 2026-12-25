import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Quaternion, Vector3 } from "three";
import { tint } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * The bandits' tents and beds: old canvas slung over lashed poles, sagging between them, patched, muddy at the hem,
 * laced shut behind and open to the fire. All of it joins the mesh the camp's canvas was already drawn with, on the
 * ground the plain tents stood on.
 */
const HIGH = 2.1, OUT = 1.26, WOOD = 0x4f3d2b, ROPE = 0x7d6b4c;

/** A stick from a to b, in the tent's own frame. */
export function pole(a: Vector3, b: Vector3, r: number, sides = 5) {
  const d = b.clone().sub(a);
  const g = new CylinderGeometry(r * 0.8, r, d.length(), sides, 1, true);
  return g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Canvas has two sides: a sheet of points [columns][rows], once as seen from without and once from within, where it is dark. */
export function sheet(at: (i: number, j: number) => Vector3, cols: number, rows: number, paint: (p: Vector3, i: number, j: number, inside: boolean) => Color) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const inside of [false, true]) {
    const base = pos.length / 3;
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
      const p = at(i, j), c = paint(p, i, j, inside);
      pos.push(p.x, p.y, p.z);
      col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const a = base + i * (rows + 1) + j, b = a + rows + 1;
      if (inside) idx.push(a, b, a + 1, b, b + 1, a + 1);
      else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** `w` metres of ridge along the frame's x; the open end is the one nearer `fire`. */
export function banditTent(put: typeof Put, ctx: Ctx, f: Frame, w: number, color: number, fire: { x: number; z: number }) {
  const near = (x: number) => { const p = f.at(x, 0, 0); return Math.hypot(p.x - fire.x, p.z - fire.z); };
  const front = near(1) < near(-1) ? 1 : -1;
  const r = rng(Math.round(w * 100) + (color & 0xff)), half = w / 2;
  const cloth = new Color(color), mud = new Color(0x3b2f22), patch = new Color(color).lerp(new Color(0x8d5a3a), 0.55), dark = new Color(0x2b231b), out = new Color();
  const COLS = 6, ROWS = 8, patchI = 1 + Math.floor(r() * 4), patchJ = r() < 0.5 ? 1 : 5;
  const fall = (x: number) => 0.17 * (1 - (x / half) ** 2); // the ridge sags between its poles
  put(ctx, "flat", sheet((i, j) => {
    const x = -half + (w * i) / COLS, t = j / ROWS * 2 - 1, k = Math.abs(t); // -1 one hem, 0 the ridge, 1 the other
    const belly = Math.sin(k * Math.PI) * (0.07 + 0.05 * Math.cos(i * 2.1)); // and the slopes hang in
    const hem = k === 1 ? (i % 2 ? 0.1 : -0.04) : 0; // lifted between the pegs
    return new Vector3(x * (1 + 0.05 * k), (HIGH - fall(x)) * (1 - k) - belly * 0.8 + hem, Math.sign(t) * (k * OUT - belly * 0.5));
  }, COLS, ROWS, (p, i, j, inside) => {
    if (inside) return out.copy(dark).lerp(cloth, 0.25);
    const sewn = (i === patchI || i === patchI + 1) && (j === patchJ || j === patchJ + 1);
    out.copy(sewn ? patch : cloth).multiplyScalar(i % 2 ? 0.86 : 1.06); // breadths of cloth
    return out.lerp(mud, Math.max(0, 0.75 - p.y * 1.5));
  }), f, 0, 0, 0);
  // the far end laced shut, its foot tucked in
  put(ctx, "flat", sheet((i, j) => {
    const z = -front * (i / 4 * 2 - 1) * OUT * 0.97 * (1 - j / 3);
    return new Vector3(-front * (half - 0.05 - 0.09 * Math.sin((j / 3) * Math.PI)), (HIGH - 0.04) * (j / 3), z);
  }, 4, 3, (p, i, _j, inside) => out.copy(inside ? dark : cloth).multiplyScalar(i === 2 ? 0.62 : 0.88).lerp(mud, Math.max(0, 0.6 - p.y))), f, 0, 0, 0);
  // and one flap of the near end thrown back over the slope's edge
  const e = front * half;
  put(ctx, "flat", sheet((i, j) => new Vector3(e + front * (0.03 + 0.16 * i * (1 - j / 3)), 0.04 + (HIGH - 0.12) * (j / 3), OUT * (1 - j / 3) - i * 0.3 * (1 - j / 3)),
    1, 3, (p, _i, _j, inside) => out.copy(cloth).multiplyScalar(inside ? 0.6 : 0.95).lerp(mud, Math.max(0, 0.6 - p.y))), f, 0, 0, 0);

  const stick = (a: Vector3, b: Vector3, rad: number, c: number, sides = 5) => put(ctx, "flat", tint(pole(a, b, rad, sides), c), f, 0, 0, 0);
  for (const s of [-1, 1]) {
    const x = s * (half + 0.03);
    // two poles crossed and lashed at the ridge
    for (const q of [-1, 1]) stick(new Vector3(x, -0.1, q * 1.2), new Vector3(x, HIGH + 0.3, -q * 0.17), 0.045, WOOD);
    put(ctx, "flat", new CylinderGeometry(0.085, 0.085, 0.12, 6), f, x, HIGH - 0.02, 0, 0, 0, 0, ROPE, false);
    // a guy rope from the lashing to a peg
    const peg = new Vector3(s * (half + 1.05), 0.12, 0);
    stick(new Vector3(x, HIGH - 0.02, 0), peg, 0.014, ROPE, 3);
    stick(new Vector3(peg.x + s * 0.06, -0.08, 0), new Vector3(peg.x - s * 0.02, 0.2, 0), 0.03, WOOD, 4);
  }
  stick(new Vector3(-half - 0.12, HIGH - 0.03, 0), new Vector3(half + 0.12, HIGH - 0.03, 0), 0.04, WOOD);
  bed(put, ctx, f, -front * 0.1, 0.35, Math.PI / 2, 0x5b4a3c);
}

/** A straw-stuffed bed on the ground: a rumpled blanket and a rolled cloak for a pillow, which it returns. `x`, `z` and `turn` are in the frame. */
export function bed(put: typeof Put, ctx: Ctx, f: Frame, x: number, z: number, turn: number, color: number) {
  const g = new BoxGeometry(0.74, 0.13, 1.72, 3, 1, 4), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), pz = p.getZ(i), rim = Math.max(Math.abs(px) / 0.37, Math.abs(pz) / 0.86);
    if (p.getY(i) > 0) p.setY(i, (rim > 0.9 ? 0.0 : 0.065) + Math.sin(px * 9 + pz * 5) * 0.018);
  }
  g.computeVertexNormals();
  const wool = new Color(color), stripe = new Color(color).lerp(new Color(0xa08a62), 0.45), out = new Color();
  tint(g, (_x, _y, pz) => out.copy(Math.abs(pz + 0.43) < 0.05 || Math.abs(pz - 0.86) < 0.05 ? stripe : wool));
  put(ctx, "flat", g, f, x, 0.065, z, 0, turn, 0, 0xffffff, false);
  const roll = new CylinderGeometry(0.11, 0.11, 0.62, 7).rotateZ(Math.PI / 2).translate(0, 0.13, -0.74);
  put(ctx, "flat", roll, f, x, 0.03, z, 0, turn, 0, 0x7a6748, false);
  return [g, roll];
}
