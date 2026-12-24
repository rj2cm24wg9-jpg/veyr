import * as THREE from "three";
import { BODY } from "./people-cut.ts";

/**
 * The Jewelled Circlet: the one thing worn on the head that is made here and not in a file, because a band of gold must lie
 * close on every brow and round every head of hair. It is measured on the person: the line their head and hair cut in a plane
 * through the brow, drawn tight like a cord, is the inside of the band.
 */
type Shape = { position: Int16Array; section: ArrayLike<number>; index: ArrayLike<number> };

const GOLD = new THREE.Color(0xd9a441), RUBY = new THREE.Color(0x8e0f1c), SAPPHIRE = new THREE.Color(0x1a3f9c);
const HEAD = new Set<number>([BODY.face, BODY.scalp, BODY.hair]);
/** the plane: above the eyes, metres, and how much higher it lies behind than in front */
const OVER = 0.052, TILT = 0.1;

/** The cord round everything of the head the plane cuts, as its distance from the middle at `n` even angles; 0 looks ahead. */
function girth(shapes: Shape[], unit: number, y0: number, z0: number, n: number) {
  const cut: [number, number][] = [];
  for (const { position: p, section: s, index: t } of shapes) {
    for (let i = 0; i < t.length; i += 3) {
      if (!HEAD.has(s[t[i]])) continue;
      for (let e = 0; e < 3; e++) {
        const a = t[i + e] * 4, b = t[i + ((e + 1) % 3)] * 4;
        const off = (k: number) => p[k + 1] * unit - y0 + (p[k + 2] * unit - z0) * TILT, da = off(a), db = off(b);
        if (da < 0 === db < 0) continue;
        const k = da / (da - db);
        cut.push([(p[a] + (p[b] - p[a]) * k) * unit, (p[a + 2] + (p[b + 2] - p[a + 2]) * k) * unit - z0]);
      }
    }
  }
  // how far the cord stands off in each direction: the hull is what lies inside all of them
  const reach = Array.from({ length: n }, (_, i) => { const x = Math.sin((i / n) * 2 * Math.PI), z = Math.cos((i / n) * 2 * Math.PI); let far = 0; for (const c of cut) far = Math.max(far, c[0] * x + c[1] * z); return far; });
  return reach.map((_, i) => { let r = Infinity; for (let j = 0; j < n; j++) { const c = Math.cos(((i - j) / n) * 2 * Math.PI); if (c > 0.2) r = Math.min(r, reach[j] / c); } return r; });
}

/** Points seen from the head joint. `eyes`: the height of the eyes and the middle of the head, from the ground, metres. */
export function circletGeometry(shapes: Shape[], unit: number, joint: THREE.Vector3, light: boolean) {
  let eyes = 0, n = 0, front = -Infinity, back = Infinity;
  for (const { position: p, section: s } of shapes) for (let i = 0; i < s.length; i++) {
    if (s[i] === BODY.eyes) { eyes += p[i * 4 + 1] * unit; n++; }
    if (s[i] === BODY.scalp) { front = Math.max(front, p[i * 4 + 2] * unit); back = Math.min(back, p[i * 4 + 2] * unit); }
  }
  const z0 = (front + back) / 2, y0 = eyes / n + OVER, around = light ? 40 : 96, r = girth(shapes, unit, y0, z0, around);
  const at: number[] = [], normal: number[] = [], colour: number[] = [], index: number[] = [];
  const put = (p: THREE.Vector3, q: THREE.Vector3, c: THREE.Color) => { at.push(p.x - joint.x, p.y - joint.y, p.z - joint.z); normal.push(q.x, q.y, q.z); colour.push(c.r, c.g, c.b); };
  // the section of the band, from under its lower edge over the front to behind its upper edge: how far up, how far out (mm)
  const band = light ? [[0, 0], [0, 2.6], [0.5, 1.6], [1, 2.6], [1, 0]] : [[0, 0], [0, 2.2], [0.1, 3], [0.22, 2.4], [0.3, 1.5], [0.5, 1.9], [0.7, 1.5], [0.78, 2.4], [0.9, 3], [1, 2.2], [1, 0]];
  const turn = (i: number) => { const a = Math.atan2(Math.sin((i / around) * 2 * Math.PI), Math.cos((i / around) * 2 * Math.PI)); return a; };
  // narrow behind, a point over the brow, two lesser ones beside it
  const tall = (a: number) => 0.0085 + 0.0165 * Math.exp(-((a / 0.2) ** 2)) + 0.0065 * (Math.exp(-(((a - 0.62) / 0.13) ** 2)) + Math.exp(-(((a + 0.62) / 0.13) ** 2)));
  const out = new THREE.Vector3(), up = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const where = (a: number, rr: number, h: number, mm: number, into: THREE.Vector3) => into.set(Math.sin(a) * (rr + 0.0008 + mm / 1000), 0, Math.cos(a) * (rr + 0.0008 + mm / 1000)).setY(y0 - Math.cos(a) * rr * TILT + h).setZ(into.z + z0);
  for (let j = 0; j + 1 < band.length; j++) {
    // every face of the section has its own points: the edges of worked metal are sharp
    const [u0, o0] = band[j], [u1, o1] = band[j + 1], base = at.length / 3;
    for (let i = 0; i <= around; i++) {
      const a = turn(i % around), rr = r[i % around], h = tall(a);
      out.set(Math.sin(a), 0, Math.cos(a));
      q.copy(out).multiplyScalar((u1 - u0) * h * 1000).addScaledVector(up.set(0, 1, 0), o0 - o1).normalize();
      put(where(a, rr, u0 * h, o0, p), q, GOLD);
      put(where(a, rr, u1 * h, o1, p), q, GOLD);
      if (i < around) { const k = base + i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  }
  // stones in their settings: a ruby over the brow, sapphires in the lesser points
  const stone = (a: number, w: number, tallness: number, c: THREE.Color) => {
    const i = ((a / (2 * Math.PI)) * around + around) % around, i0 = Math.floor(i), rr = r[i0] + (r[(i0 + 1) % around] - r[i0]) * (i - i0);
    const middle = where(a, rr, tall(a) * 0.5, 1.6, new THREE.Vector3()), side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    out.set(Math.sin(a), 0, Math.cos(a));
    const rings: [number, number, THREE.Color][] = light ? [[1.25, 0.1, GOLD], [1.05, 0.55, GOLD], [0.95, 0.5, c], [0, 1, c]] : [[1.35, 0, GOLD], [1.3, 0.5, GOLD], [1.12, 0.6, GOLD], [1, 0.4, c], [0.8, 0.8, c], [0.45, 1, c], [0, 1.02, c]], step = light ? 8 : 16, base = at.length / 3;
    for (const [wide, high, col] of rings) for (let k = 0; k <= step; k++) {
      const t = (k / step) * 2 * Math.PI, x = Math.cos(t), y = Math.sin(t);
      p.copy(middle).addScaledVector(side, x * wide * w).addScaledVector(out, high * w * 0.75);
      p.y += y * wide * w * tallness;
      q.copy(side).multiplyScalar(x * wide).addScaledVector(out, 0.35 + high);
      q.y += y * wide;
      put(p, q.normalize(), col);
    }
    for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < step; k++) { const b = base + j * (step + 1) + k; index.push(b, b + 1, b + step + 1, b + 1, b + step + 2, b + step + 1); }
  };
  stone(0, 0.0052, 1.35, RUBY);
  stone(0.62, 0.0036, 1.2, SAPPHIRE);
  stone(-0.62, 0.0036, 1.2, SAPPHIRE);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)).setAttribute("color", new THREE.Float32BufferAttribute(colour, 3)).setIndex(index);
  g.computeBoundingSphere();
  g.userData.owner = "shared";
  return g;
}

let gold: THREE.MeshStandardMaterial | null = null;
export function circletMaterial() {
  if (!gold) { gold = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.34, side: THREE.DoubleSide }); gold.userData.owner = "shared"; }
  return gold;
}
