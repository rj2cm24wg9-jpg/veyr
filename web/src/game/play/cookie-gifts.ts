// Cookie's Blade and Cookie's Pickaxe as they look in a hand and on a back: a wind-up toy's things, painted wood over brass.
// Looks only, like Bram's two gifts. weapons.ts asks for them (scripts/thorn-maul/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";

export const COOKIE_BLADE_URL = "/models/shared_weapon_sword_cookie.glb";
export const COOKIE_PICK_URL = "/models/shared_tool_pickaxe_cookie.glb";
const BLADE_GRIP = 0.128, PICK_GRIP = 0.12;

type P = readonly [number, number, number];
const RED: P = [168, 62, 50], BRASS: P = [196, 142, 66], WORN: P = [150, 104, 46], IVORY: P = [214, 198, 168], DARK: P = [44, 34, 30];

// The small versions: no more triangles than the plain shapes they replace. Millimetres, foot on y = 0, flat in the x plane.
class Small {
  rows: number[] = [];
  tri(a: P, b: P, c: P, k: P) { for (const v of [a, b, c]) this.rows.push(...v, ...k); }
  quad(a: P, b: P, c: P, d: P, k: P) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  /** Rings of points going up, joined side by side, each side painted by `paint(stretch, side)`. */
  loft(rings: P[][], paint: (i: number, j: number) => P, caps = true) {
    const n = rings[0].length;
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      this.quad(rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k], paint(i, j));
    }
    if (!caps) return;
    const last = rings[rings.length - 1];
    for (let j = 1; j + 1 < n; j++) {
      this.tri(rings[0][0], rings[0][j], rings[0][j + 1], paint(0, 0));
      this.tri(last[0], last[j + 1], last[j], paint(rings.length - 2, 0));
    }
  }
}
/** Counter-clockwise seen from below, so that `loft` faces outward. */
const ring = (y: number, rx: number, rz: number, n: number, x = 0): P[] =>
  Array.from({ length: n }, (_, j) => [x + Math.cos((2 * Math.PI * j) / n) * rx, y, Math.sin((2 * Math.PI * j) / n) * rz] as const);

function smallBlade() {
  const s = new Small();
  const board = (y: number, w: number, t: number): P[] => [[w, y, 0], [w * 0.66, y, t], [-w * 0.66, y, t], [-w, y, 0], [-w * 0.66, y, -t], [w * 0.66, y, -t]];
  s.loft([board(250, 50, 16), board(400, 54, 16), board(970, 62, 14), board(1120, 5, 3)], (i, j) => (i === 2 || j % 3 !== 1 ? BRASS : i ? RED : IVORY));
  for (let i = 0; i < 6; i++) {
    const y = 370 + i * 100, x = -53 - i;
    s.loft([[[x, y - 20, -9], [x, y - 20, 9], [x - 20, y - 12, 9], [x - 20, y - 12, -9]], [[x, y + 20, -9], [x, y + 20, 9], [x - 20, y + 12, 9], [x - 20, y + 12, -9]]], () => WORN);
  }
  s.loft([ring(215, 134, 15, 4), ring(255, 134, 15, 4)], () => BRASS);
  for (const z of [-1, 1]) {
    const disc = (r: number, d: number): P[] => Array.from({ length: 6 }, (_, j) => [Math.cos((j * Math.PI) / 3) * r * z, 235 + Math.sin((j * Math.PI) / 3) * r, d * z] as const);
    for (const [r, d, k] of [[56, 34, BRASS], [32, 40, IVORY]] as const) { const c = disc(r, d); for (let j = 1; j < 5; j++) s.tri(c[0], c[j], c[j + 1], k); }
    s.tri([-10 * z, 222, 43 * z], [10 * z, 222, 43 * z], [0, 254, 43 * z], DARK);
  }
  s.loft([ring(62, 20, 20, 5), ring(210, 23, 23, 5)], () => IVORY, false);
  s.loft([ring(48, 22, 22, 5), ring(74, 25, 25, 5)], () => BRASS);
  for (const x of [-24, 24]) s.loft([ring(2, 6, 6, 4, x), ring(24, 22, 6, 4, x), ring(46, 6, 6, 4, x)], () => BRASS);
  return s.rows;
}

function smallPick() {
  const s = new Small();
  s.loft([ring(0, 24, 24, 3), ring(270, 21, 21, 3), ring(780, 25, 25, 3)], (i) => (i ? RED : IVORY), false);
  // the head: a bow of brass, from tip to tip
  for (const x of [-1, 1]) {
    const at = (d: number, y: number, h: number, t: number): P[] => [[d * x, y + h, 0], [d * x, y, t * x], [d * x, y - h, 0], [d * x, y, -t * x]];
    const a = at(0, 690, 46, 38), b = at(170, 668, 24, 22), tip: P = [290 * x, 590, 0];
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      s.quad(a[j], a[k], b[k], b[j], BRASS);
      s.tri(b[j], b[k], tip, WORN);
    }
  }
  for (const z of [-1, 1]) {
    s.quad([-32 * z, 690, 41 * z], [0, 658, 41 * z], [32 * z, 690, 41 * z], [0, 722, 41 * z], IVORY);
  }
  return s.rows;
}

export const cookieBlade = (full: boolean) => heldLook(facets(smallBlade(), "cookie-blade", BLADE_GRIP), BLADE_GRIP, full ? COOKIE_BLADE_URL : null);
export const cookiePick = (full: boolean) => heldLook(facets(smallPick(), "cookie-pick", PICK_GRIP), PICK_GRIP, full ? COOKIE_PICK_URL : null);
