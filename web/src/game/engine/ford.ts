/**
 * WATER-01: a ford of stepping stones. Some stand dry and some lie awash, so whoever crosses keeps their pace and wets
 * their feet. The stones say how high the going is, whether it is under water there, and where the river's face
 * (engine/river.ts) should break against them. Everything follows from where the ford is laid, so every player has the
 * same one and nothing is saved.
 *
 * A cairn on either bank shows from a way off where to cross, and carries a lamp: it is lit for whoever comes over to it.
 */
import * as THREE from "three";
import type { Station } from "./river.ts";

/** Most stones one ford may have: the size of the shader's list. */
export const STONES = 9;
/** How far to either side of the line of stones a foot still finds one. */
const TREAD = 0.75;
/** How far up or down stream of the stones somebody is still crossing at the ford. */
const BESIDE = 3.2;
/** A cairn's stones, each on the last: how wide, how high its top. */
const PILE: [number, number][] = [[0.36, 0.2], [0.29, 0.38], [0.22, 0.54], [0.15, 0.67]];
export const CAIRN = 0.67;

export type Stone = { x: number; z: number; r: number; /** its top against the water's face: below 0 it is awash */ top: number };

export class Ford {
  readonly stones: Stone[];
  readonly face: number;
  /** the middle, and how far out anything of the ford reaches */
  readonly at: { x: number; z: number; r: number };

  /** one by each end, a stride downstream of the way */
  readonly cairns: { x: number; z: number }[];
  private way: { tx: number; tz: number };

  /** Laid square across the stream at a station; `reach` is how far from the middle the outermost stones lie. */
  constructor(s: Station, reach: number) {
    this.face = s.y;
    this.stones = Array.from({ length: STONES }, (_, i) => {
      const across = (i / (STONES - 1)) * 2 - 1;
      const off = Math.sin(i * 2.4 + 0.6) * 0.17;
      const edge = i === 0 || i === STONES - 1;
      return {
        x: s.x - s.tz * across * reach + s.tx * off,
        z: s.z + s.tx * across * reach + s.tz * off,
        r: 0.46 + 0.08 * Math.sin(i * 1.7 + 1),
        top: edge ? 0.14 : i % 2 ? 0.07 : -0.09,
      };
    });
    this.at = { x: s.x, z: s.z, r: reach + 2.6 };
    this.way = { tx: s.tx, tz: s.tz };
    this.bank = reach - 0.35;
    this.cairns = [-1, 1].map((k) => ({ x: s.x - s.tz * k * (reach + 1.9) + s.tx * 1.15, z: s.z + s.tx * k * (reach + 1.9) + s.tz * 1.15 }));
  }

  private bank: number;
  /** -1 or 1 on a bank by the ford, 0 in the water between, null away from it: over the stones or wading beside them is all one. */
  side(x: number, z: number): -1 | 0 | 1 | null {
    const dx = x - this.at.x, dz = z - this.at.z, { tx, tz } = this.way;
    const across = dz * tx - dx * tz;
    if (Math.abs(dx * tx + dz * tz) > BESIDE || Math.abs(across) > this.at.r + 1.5) return null;
    return across > this.bank ? 1 : across < -this.bank ? -1 : 0;
  }

  /** How high the going is over the water's face, or null off the stones. A stride carries from one to the next. */
  private tread(x: number, z: number): number | null {
    if (Math.abs(x - this.at.x) > this.at.r || Math.abs(z - this.at.z) > this.at.r) return null;
    let best = TREAD, top: number | null = null;
    for (let i = 0; i + 1 < this.stones.length; i++) {
      const a = this.stones[i], b = this.stones[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - a.x - dx * k, z - a.z - dz * k);
      if (d < best) { best = d; top = a.top + (b.top - a.top) * k; }
    }
    return top;
  }

  /** The height to stand at, or -Infinity off the stones. */
  heightAt(x: number, z: number): number {
    const t = this.tread(x, z);
    return t === null ? -Infinity : this.face + t;
  }

  /** On the stones, wet or dry. */
  on(x: number, z: number): boolean {
    return this.tread(x, z) !== null;
  }

  /** Which stone is underfoot, or -1. */
  stoneAt(x: number, z: number): number {
    if (!this.on(x, z)) return -1;
    let best = 0;
    this.stones.forEach((s, i) => { const b = this.stones[best]; if (Math.hypot(x - s.x, z - s.z) < Math.hypot(x - b.x, z - b.z)) best = i; });
    return best;
  }

  /** On the stones with the water over them. */
  awash(x: number, z: number): boolean {
    const t = this.tread(x, z);
    return t !== null && t < 0;
  }

  /** One worn slab for each stone, in world space, standing on the bed. */
  geometries(bedAt: (x: number, z: number) => number): THREE.BufferGeometry[] {
    const cairns = this.cairns.flatMap(({ x, z }, c) => {
      const y = bedAt(x, z);
      // (shaded as dry stone, however low the bank)
      return PILE.map(([r, top], n) => slab({ x: x + 0.05 * Math.sin(n * 2.1 + c), z: z + 0.05 * Math.cos(n * 2.9 + c), r, top }, y, y + (n ? PILE[n - 1][1] - 0.04 : -0.2), 20 + c * 7 + n, 1.18));
    });
    return [...this.stones.map((s, n) => slab(s, this.face, Math.min(bedAt(s.x, s.z) - 0.15, this.face + s.top - 0.3), n)), ...cairns];
  }
}

/** Rings of a slab, as shares of its width: the worn crown and its rounded rim, then the shoulder and the foot. */
const CROWN = 0.62, RIM = 0.93, SIDES = 9;
/** The outline is worn, not round. */
const edge = (s: Stone, seed: number, i: number, out: number): [number, number] => {
  const a = (i / SIDES) * Math.PI * 2 + seed;
  const r = s.r * out * (1 + 0.13 * Math.sin(a * 2 + seed * 2.1) + 0.06 * Math.sin(a * 5 + seed));
  return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r];
};

/** The top of a slab again, a hair higher, for the wet that feet carry onto it; `w` is 1 in the middle and 0 at the rim. */
export function film(s: Stone, face: number, seed: number): { at: [number, number, number, number][]; idx: number[] } {
  const top = face + s.top + 0.007;
  const at: [number, number, number, number][] = [[s.x, top + 0.008, s.z, 1]], idx: number[] = [];
  [[CROWN, top, 0.6], [RIM, top - 0.025, 0]].forEach(([out, y, w], k) => {
    for (let i = 0; i < SIDES; i++) {
      const [x, z] = edge(s, seed, i, out);
      at.push([x, y, z, w]);
      const j = (i + 1) % SIDES, here = 1 + k * SIDES, up = here - SIDES;
      if (k === 0) idx.push(0, here + j, here + i);
      else idx.push(up + i, up + j, here + i, up + j, here + j, here + i);
    }
  });
  return { at, idx };
}

/** `spread` is how wide the foot is: under water it draws in, or its side shows from above as a pale panel. */
function slab(s: Stone, face: number, foot: number, seed: number, spread = 0.7): THREE.BufferGeometry {
  const top = face + s.top;
  // out from the middle and down: the worn crown, its rounded rim, the shoulder, the foot
  const rings: [number, number][] = [[CROWN, top], [RIM, top - 0.025], [1.05, top - 0.11], [spread, foot]];
  const pos = [s.x, top + 0.008, s.z], idx: number[] = [];
  rings.forEach(([out, y], k) => {
    for (let i = 0; i < SIDES; i++) {
      const [x, z] = edge(s, seed, i, out);
      pos.push(x, y, z);
      const j = (i + 1) % SIDES, here = 1 + k * SIDES, up = here - SIDES;
      if (k === 0) idx.push(0, here + j, here + i);
      else idx.push(up + i, up + j, here + i, up + j, here + j, here + i);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const uv: number[] = [], col: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    uv.push(x * 0.5 + seed * 0.37, z * 0.5 + y * 0.5);
    // pale where feet wear it, dark where the water keeps it wet, a little moss on the shoulders of the dry ones
    const wet = Math.min(1, Math.max(0, (face + 0.09 - y) / 0.12));
    // (the crowns of a ford's stones are trodden pale: that is what shows the way over from the bank)
    const trodden = spread < 1 && i / 3 <= SIDES ? (s.top > 0 ? 0.36 : 0.3) : 0;
    const shade = (0.2 + trodden + 0.03 * Math.sin(seed * 3.3) + 0.03 * Math.sin(x * 7.3 + z * 5.1) + (i === 0 ? 0.03 : 0)) * (1 - 0.5 * wet) * Math.exp(-3 * Math.max(0, face - 0.12 - y));
    const moss = s.top > 0 && i > 0 && y > face ? 0.35 + 0.3 * Math.sin(x * 9 + z * 7) : 0;
    col.push(shade * (1 - moss * 0.45), shade * (0.95 - moss * 0.12), shade * (0.86 - moss * 0.5));
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
