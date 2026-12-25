import * as THREE from "three";
import { isOre, MATTER, type Matter } from "../data/strata.ts";
import { hash3, noise3 } from "../data/strata.ts";
import { type Cell, cellKey, type DigField, LAMP } from "../world/digField.ts";
import type { Sign } from "../world/geology.ts";
import { cutTexture } from "./digTexture.ts";
import { groundTexture } from "./ground.ts";
import { tag, tagOf } from "./tag.ts";

/**
 * Draws a DigField. The rules work in one-metre blocks; what is seen is a smooth skin over them. Each
 * corner of the block grid that touches both ground and air becomes one vertex, set at the average of the
 * places where ground meets air around it, so walls run straight and edges are worn round.
 *
 * Where the grass is untouched a vertex sits exactly on the terrain's own height, so the patch that
 * replaces the terrain's 2 m squares near a hole meets them without a seam. Only the 16 m pieces around a
 * change are ever rebuilt.
 */
export const PIECE = 16;
const N = PIECE + 2;
const LIGHT_REACH = 9;
const FADE = 0.74;

export type Lawn = { color: readonly [number, number, number]; splat: readonly [number, number, number] };
type Skin = { position: number[]; normal: number[]; color: number[]; own: number[]; dig: number[]; at: number[]; kind: number[]; vein: number[]; index: number[] };
export type Built = {
  /**
   * color and dig.x are what a corner's neighbours come to between them, the same whichever block asks, so they run on
   * across a join; own and dig.w are the one block's. at is each corner odd or even, from which a face knows its middle.
   * kind is shared too: how much of the ground there is granite, slate and basalt; its last is 1 on every corner of a block of ore, -1 on one of gems 2 on the crystals themselves and 3 on dripstone.
   * vein is shared: the colour of the ore round a corner, times how much of the ground there is ore, and that share. A block of gems has its own colour there and no share.
   */
  rock: Skin;
  lawn: { position: number[]; normal: number[]; color: number[]; splat: number[]; index: number[] };
  /** Crystals standing on exposed gems, in the same form as the rock and drawn along with it. */
  gem: Skin;
  /** Stone the water has laid down in old hollows: it hangs from their roofs and stands on their floors. */
  drip: Skin;
  /** Exposed ore, gems aside: where a lump sits, which way it faces, what it is, and the light it stands in. */
  ore: { x: number; y: number; z: number; nx: number; ny: number; nz: number; matter: Matter; lit: Lit; key: number }[];
  /** Every block of ore with a face showing here, by its cell, and the light on the brightest of its faces. */
  bare: Map<string, { m: Matter; lit: Lit }>;
};
/** How much daylight comes to a place, and how much light from lamps hung near it, each from 0 to 1. */
type Lit = readonly [number, number];
export type Piece = readonly [number, number, number];
export const pieceOf = ([i, j, l]: Cell): Piece => [Math.floor(i / PIECE), Math.floor(j / PIECE), Math.floor(l / PIECE)];

/** Is this 2 m terrain square drawn by the dig skin instead of the terrain? */
export function squareOpen(f: DigField, a: number, b: number) {
  for (let i = a * 2 - 1; i <= a * 2 + 2; i++) for (let l = b * 2 - 1; l <= b * 2 + 2; l++) {
    if (!f.touched(i, l)) continue;
    const top = Math.floor(f.height(i + 0.5, l + 0.5) + 0.5);
    for (let j = top - 3; j <= top + 2; j++) if (f.change(i, j, l) !== undefined) return true;
  }
  return false;
}

const W = N + LIGHT_REACH * 2;
/** Room to look a piece over in, used again for every piece: what `daylight` returns holds only until it is next called. */
const SUN = new Float32Array(W ** 3), GLOW = new Float32Array(W ** 3), MARK = new Uint8Array(W ** 3), LINE = new Int32Array(W ** 3);
/** How high the ground stands in and around that room, as far off as `daylit` looks. */
const T = W + 16, TOPS = new Float32Array(T ** 2);
/** In MARK: somebody changed this block; somebody can have come to this open one. In SUN, less than nothing: rock. */
const CHANGED = 1, FOUND = 2, ROCK = -2;
/** Where a block's neighbours are in those: the six it shares a face with first, then those it only touches. */
const NEXT = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((c) => [a, b, c]))).filter((d) => d.some(Boolean))
  .sort((p, q) => Math.hypot(...p) - Math.hypot(...q)).map(([a, b, c]) => (a * W + b) * W + c);
/**
 * Daylight in the open blocks in and around a piece: 1 under the open sky, less down a narrow shaft, fading with every block of the way in. `shut` tells
 * an open block of a hollow nobody has broken into yet: it is all inside the rock looked at, so nobody can see it.
 */
export function daylight(f: DigField, [pi, pj, pl]: Piece) {
  const i0 = pi * PIECE - 1 - LIGHT_REACH, j0 = pj * PIECE - 1 - LIGHT_REACH, l0 = pl * PIECE - 1 - LIGHT_REACH;
  const at = (i: number, j: number, l: number) => ((i - i0) * W + (j - j0)) * W + (l - l0);
  SUN.fill(-1); GLOW.fill(0); MARK.fill(0); TOPS.fill(NaN);
  const edge: number[] = [], dim: number[] = [], lamps: number[] = [];
  const top = (i: number, l: number) => {
    const k = (i - i0 + 8) * T + l - l0 + 8, y = TOPS[k];
    return y === y ? y : TOPS[k] = f.surface(i + 0.5, l + 0.5);
  };
  let open = 0, lost = 0;
  const see = (n: number, a: number, b: number, c: number) => {
    const i = i0 + a, j = j0 + b, l = l0 + c, change = f.change(i, j, l);
    if (change !== undefined) MARK[n] = CHANGED;
    if (f.fills(change, i, j, l)) { SUN[n] = ROCK; return; }
    const sky = f.sky(i, j, l);
    SUN[n] = !sky ? 0 : f.depth(i, j, l) > 1 ? f.daylit(i, j, l, top) : 1;
    if (change === LAMP) lamps.push(n);
    if (sky) (SUN[n] === 1 ? edge : dim).push(n);
    // the open air is not searched, only counted as light where a hole meets it
    if (!sky || f.depth(i, j, l) >= -1.5) LINE[open++] = n;
    // a hollow that comes this near the end of what is looked at may well go on beyond it
    if (sky || change !== undefined || Math.min(a, b, c) < 2 || Math.max(a, b, c) > W - 3) MARK[n] |= FOUND; else lost++;
  };
  for (let a = LIGHT_REACH; a < LIGHT_REACH + N; a++) for (let b = LIGHT_REACH; b < LIGHT_REACH + N; b++) for (let c = LIGHT_REACH; c < LIGHT_REACH + N; c++) see((a * W + b) * W + c, a, b, c);
  for (let k = 0; k < open; k++) {
    const n = LINE[k], a = Math.floor(n / W / W), b = Math.floor(n / W) % W, c = n % W;
    for (const [x, y, z] of AROUND) {
      const p = a + x, q = b + y, r = c + z, m = (p * W + q) * W + r;
      if (p < 0 || q < 0 || r < 0 || p >= W || q >= W || r >= W) continue;
      if (SUN[m] === -1) see(m, p, q, r);
      if (MARK[m] & CHANGED && !(MARK[n] & FOUND)) { MARK[n] |= FOUND; lost--; }
    }
  }
  if (lost) {
    let end = 0;
    for (let n = 0; n < MARK.length; n++) if (MARK[n] & FOUND) LINE[end++] = n;
    for (let k = 0; k < end; k++) for (const d of NEXT) {
      const m = LINE[k] + d;
      if (SUN[m] >= 0 && !(MARK[m] & FOUND)) { MARK[m] |= FOUND; LINE[end++] = m; }
    }
  }
  /** `from`, brightest first: taking whichever is brighter, the next of those or the next reached, each block is reached first by the most light it can have. */
  const spread = (from: number[], field: Float32Array, fade: number) => {
    let end = 0;
    for (let k = 0, next = 0; next < from.length || k < end;) {
      const n = k < end && !(next < from.length && field[from[next]] > field[LINE[k]]) ? LINE[k++] : from[next++], v = Math.fround(field[n] * fade);
      if (v < 0.03) continue;
      const b = Math.floor(n / W) % W, c = n % W;
      for (let d = 0; d < 6; d++) {
        const m = n + NEXT[d];
        if (Math.abs(Math.floor(m / W) % W - b) > 1 || Math.abs(m % W - c) > 1 || !(SUN[m] >= 0) || field[m] >= v) continue;
        field[m] = v;
        LINE[end++] = m;
      }
    }
  };
  spread(edge.concat(dim.sort((p, q) => SUN[q] - SUN[p])), SUN, FADE);
  for (const n of lamps) GLOW[n] = 1;
  spread(lamps, GLOW, 0.8);
  return Object.assign((i: number, j: number, l: number): readonly [number, number] => { const n = at(i, j, l); return [Math.max(0, SUN[n]), GLOW[n]]; },
    { shut: (i: number, j: number, l: number) => { const n = at(i, j, l); return SUN[n] >= 0 && !(MARK[n] & FOUND); } });
}
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

const ores = new Map<Matter, THREE.Color>();
const oreOf = (m: Matter) => {
  let c = ores.get(m);
  if (!c) ores.set(m, c = new THREE.Color(MATTER[m].color));
  return c;
};
const isGem = (m: Matter) => m === "amethyst" || m === "sapphire" || m === "ruby";
/** How far crystals may stand out from a floor, a roof and a wall: the eye comes near the last two, and must never look inside one. */
const STANDS = [0.3, 0.1, 0.15] as const;
/** One block face of gems: a few tall crystals with small points crowding their feet, all leaning out from one root. */
function crystals(g: Skin, m: Matter, quad: number[][], n: readonly number[], lit: readonly [number, number], rnd: (n: number) => number) {
  const c = oreOf(m), t = [Math.abs(n[1]), Math.abs(n[2]), Math.abs(n[0])], b = [t[1], t[2], t[0]];
  const cap = STANDS[n[1] > 0 ? 0 : n[1] < 0 ? 1 : 2], cu = 0.36 + 0.28 * rnd(0), cv = 0.36 + 0.28 * rnd(1), spin = rnd(2) * 6.283;
  for (let k = 0; k < 11; k++) {
    const h = (i: number) => rnd(10 + k * 8 + i), tall = k < 4, turn = spin + k * 2.4 + h(0) * 0.7, off = k ? (tall ? 0.05 : 0.09) + (tall ? 0.04 : 0.09) * h(1) : 0;
    const u = cu + Math.cos(turn) * off, v = cv + Math.sin(turn) * off, lean = k ? 0.45 + 0.5 * h(2) : 0.3 * h(2) + 0.12;
    let length = tall ? 0.15 + 0.12 * h(3) : 0.08 + 0.09 * h(3), wide = tall ? 0.026 + 0.02 * h(4) : 0.02 + 0.016 * h(4), sides = tall ? 6 : 5, sunk = 0.04 + wide;
    const flat = [0, 1, 2].map((i) => t[i] * Math.cos(turn) + b[i] * Math.sin(turn));
    // the skin is two triangles, not a smooth sheet: stand on the one that is really there, deep enough to bury the whole foot
    const [o, p, q, s, w] = u + v < 1 ? [quad[0], quad[2], quad[1], u, v] : [quad[3], quad[1], quad[2], 1 - u, 1 - v];
    const pq = [0, 1, 2].map((i) => p[i] - o[i]), oq = [0, 1, 2].map((i) => q[i] - o[i]), slope = [0, 1, 2].map((i) => pq[(i + 1) % 3] * oq[(i + 2) % 3] - pq[(i + 2) % 3] * oq[(i + 1) % 3]);
    const dot = (x: readonly number[], y: readonly number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], side = n[0] + n[1] + n[2] > 0 ? -1 : 1, outward = side / (Math.hypot(...slope) || 1);
    const z = 3 - quad.indexOf(o), far = quad[z], pf = [0, 1, 2].map((i) => p[i] - far[i]), qf = [0, 1, 2].map((i) => q[i] - far[i]), cross = [0, 1, 2].map((i) => pf[(i + 1) % 3] * qf[(i + 2) % 3] - pf[(i + 2) % 3] * qf[(i + 1) % 3]);
    // which side is out goes by how the corners run: on a worn-off corner of rock half the face can stand on edge, or lean back past it
    const fold = cross.map((x) => x * -side / (Math.hypot(...cross) || 1));
    // however the rock bulges here, a crystal may reach no farther than `cap` from the block's own face: one too long lies over further, and only then is shorter
    const stand = [0, 1, 2].map((i) => o[i] + (p[i] - o[i]) * s + (q[i] - o[i]) * w), room = Math.round(dot(quad[0], n)) + cap - dot(stand, n) - wide * 0.8;
    const up = Math.max(0.12, Math.min(Math.cos(lean), room / length)), out = Math.sqrt(1 - up * up);
    // never lean into rising rock: go the other way, and where that still lies too flat, on either half of a folded face, stand up just enough to root
    const lay = (way: number) => [0, 1, 2].map((i) => n[i] * up + flat[i] * out * way), half = slope.map((x) => x * outward);
    let d = lay(1);
    if (dot(d, half) < 0.45) d = lay(-1);
    for (const m of [fold, half]) {
      const low = dot(d, m);
      if (low < 0.45) { const keep = Math.sqrt((1 - 0.45 * 0.45) / Math.max(1e-6, 1 - low * low)); d = d.map((x, i) => (x - m[i] * low) * keep + m[i] * 0.45); }
    }
    const aside = Math.abs(dot(d, t)) < 0.8 ? t : b, on = dot(d, aside), rest = Math.sqrt(1 - on * on), e = aside.map((x, i) => (x - d[i] * on) / rest);
    const f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
    const over = dot(d, n);
    if (over > 0) length = Math.max(0.05, Math.min(length, room / over));
    const root = stand.map((x, i) => x - d[i] * sunk);
    const ring = (along: number, size: number, i: number) => { const a = (i + h(5)) / sides * 6.283, x = Math.cos(a) * size, y = Math.sin(a) * size; return [0, 1, 2].map((q) => root[q] + d[q] * along + e[q] * x + f[q] * y); };
    const neck = sunk + length * (0.6 + 0.14 * h(6)), tip = [0, 1, 2].map((q) => root[q] + d[q] * (sunk + length) + e[q] * wide * 0.3 * (h(7) - 0.5));
    const face = (p: number[][], glow: number[], cut: number) => {
      const [x, y, z] = [0, 1, 2].map((q) => { const a = (q + 1) % 3, w = (q + 2) % 3; return (p[1][a] - p[0][a]) * (p[2][w] - p[0][w]) - (p[1][w] - p[0][w]) * (p[2][a] - p[0][a]); });
      const long = Math.hypot(x, y, z) || 1, at = g.position.length / 3;
      p.forEach((v, i) => {
        g.position.push(...v); g.normal.push(x / long, y / long, z / long);
        const tone = [c.r * glow[i], c.g * glow[i], c.b * glow[i]];
        g.color.push(...tone); g.own.push(...tone);
        g.dig.push(1, lit[0], lit[1], 1); g.at.push(0, 0, 0); g.kind.push(0, 0, 0, 2); g.vein.push(c.r, c.g, c.b, cut);
      });
      g.index.push(at, at + 1, at + 2); if (p.length > 3) g.index.push(at, at + 2, at + 3);
    };
    for (let i = 0; i < sides; i++) {
      const cut = rnd(100 + k * 12 + i);
      if (!tall) { face([ring(0, wide * 1.15, i), ring(0, wide * 1.15, i + 1), tip], [0.22, 0.22, 1], cut); continue; }
      face([ring(0, wide * 0.85, i), ring(0, wide * 0.85, i + 1), ring(neck, wide, i + 1), ring(neck, wide, i)], [0.2, 0.2, 0.62, 0.62], cut);
      face([ring(neck, wide, i), ring(neck, wide, i + 1), tip], [0.62, 0.62, 1.05], 1 - cut);
    }
  }
}
/** Room kept for a miner's head under hanging stone, and the tallest that stands: neither stops a miner, so an eye must never come inside one. */
const HEADROOM = 2.15, BY_WALL = 1.9, KNEE = 0.34, CHEST = 1.25;
/** How far hung or standing stone may reach from the block it grows on. */
const HANGS = 2.4, HANG_BLOCKS = 5; // a pillar runs through five blocks
const dripTone = new THREE.Color();
const PALE = new THREE.Color(0.44, 0.4, 0.355);
/** One tapering stone from `y0` to `y1`, `wide` at the root. Its shape: 0 hangs, 1 stands, 2 is a pillar joining roof and floor. */
function dripstone(g: Skin, fine: boolean, x: number, z: number, y0: number, y1: number, wide: number, shape: 0 | 1 | 2, foot: THREE.Color, c: THREE.Color, lit: readonly [number, number], rnd: (n: number) => number) {
  const big = wide > 0.09, sides = fine ? big ? 8 : 5 : big ? 5 : 4, rings = fine ? shape === 2 ? 8 : big ? 6 : 3 : shape === 2 ? 6 : big ? 3 : 1, first = g.position.length / 3, long = y1 - y0, sway = (rnd(0) - 0.5) * 0.1, turn = rnd(1) * 6.283;
  const thick = (t: number) => shape === 2 ? 0.42 + 0.58 * (2 * t - 1) ** 2 : shape ? 0.72 * Math.sqrt(1 - t) + 0.28 * (1 - t) ** 3 : 0.72 * (1 - t) ** 0.8 + 0.28 * (1 - t) ** 5;
  for (let k = 0; k <= rings; k++) {
    const t = k / rings, end = k === rings && shape !== 2, swell = 1 + (k && !end ? (rnd(10 + k) - 0.5) * 0.34 : 0), size = end ? wide * 0.05 : wide * thick(t) * swell;
    const fall = (thick(Math.max(0, t - 0.08)) - thick(Math.min(1, t + 0.08))) * wide / (0.16 * long);
    for (let i = 0; i < sides; i++) {
      const a = turn + i / sides * 6.283, flute = 1 + 0.12 * Math.cos(i * 2.4 + turn * 3), cx = Math.cos(a), cz = Math.sin(a), m = Math.hypot(1, fall);
      g.position.push(x + cx * size * flute + sway * t * t, y0 + long * t, z + cz * size * flute + sway * t * (1 - t));
      g.normal.push(cx / m, fall / m, cz / m);
      // the foot has the colour of the rock it grew on
      const far = shape === 2 ? 1 - Math.abs(2 * t - 1) : t, m1 = Math.min(1, far * 1.4), dim = 0.8 + 0.2 * m1, tone = [(foot.r + (c.r - foot.r) * m1) * dim, (foot.g + (c.g - foot.g) * m1) * dim, (foot.b + (c.b - foot.b) * m1) * dim];
      g.color.push(...tone); g.own.push(...tone);
      g.dig.push(1, lit[0], lit[1], 1); g.at.push(0, 0, 0); g.kind.push(0, 0, 0, 3); g.vein.push(0.5, 0.46, 0.4, shape === 2 ? 0 : t);
      if (k === rings) continue;
      const p = first + k * sides + i, q = first + k * sides + (i + 1) % sides;
      if (long > 0) g.index.push(p, p + sides, q, q, p + sides, q + sides); else g.index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
}
/** What has grown on one level face of an old hollow: `at` is the open block, `skin` gives the point of the worn rock under a point of the face. */
function dripstones(f: DigField, g: Skin, fine: boolean, [i, j, l]: Cell, floor: boolean, skin: (u: number, v: number) => number[], foot: THREE.Color, c: THREE.Color, lit: readonly [number, number]) {
  // all is placed by the ground as nature made it, or stones would jump about whenever a miner digs or hangs a lamp beside
  // them; what has since been dug and built only decides whether one still stands, and how far it may hang
  const rock = (a: number, b: number, d: number) => f.rock(a, b, d);
  const wild = (a: number, b: number, d: number) => !rock(a, b, d) && f.depth(a, b, d) > 0;
  if (!wild(i, j, l) || f.change(i, floor ? j - 1 : j + 1, l) !== undefined || (floor && (f.change(i, j, l) === LAMP || f.solid(i, j + 1, l)))) return;
  let low = j, high = j;
  while (high - low < 12 && wild(i, low - 1, l)) low--;
  while (high - low < 12 && wild(i, high + 1, l)) high++;
  const tall = high + 1 - low;
  if (tall < 3) return;
  // it gathers where water found a way: thick in some places, none in others, and the same places above and below
  const h = (n: number) => hash3(i, low, l, 300 + n), wet = noise3(i * 0.31, low * 0.2, l * 0.31, f.seed + 40);
  // and a great cavern has whole stretches of bare floor to cross between its groves of stone
  const grove = Math.min(1.15, Math.max(0.1, (noise3(i * 0.09, low * 0.1, l * 0.09, f.seed + 41) - 0.36) * 4.2));
  if (h(0) > (wet - 0.34) * 2.2 * grove) return;
  const side = (a: number, b: number) => rock(i + a, low, l + b) && rock(i + a, low + 1, l + b);
  const wx = side(1, 0) ? 1 : side(-1, 0) ? -1 : 0, wz = side(0, 1) ? 1 : side(0, -1) ? -1 : 0;
  const lean = (w: number, n: number) => w ? 0.5 + w * 0.36 : 0.5 + (h(n) - 0.5) * 0.5, u = lean(wx, 1), v = lean(wz, 2);
  const own = (n: number) => (k: number) => hash3(i * 7 + n, low, l, (floor ? 400 : 500) + k);
  // its whole foot has to be in solid ground
  const seated = (x: number, y: number, z: number, w: number) => [0, 1, 2, 3].every((n) => f.solid(Math.floor(x + (n < 2 ? w : -w)), Math.floor(y), Math.floor(z + (n & 1 ? w : -w))));
  // in a corner the two have met
  const walled = (is: typeof rock) => Array.from({ length: tall }, (_, n) => low + n).every((y) => is(i + wx, y, l) && is(i, y, l + wz) && is(i + wx, y, l + wz));
  if (wx && wz && tall <= 5 && h(3) < 0.9 && walled(rock)) {
    if (!floor && walled((a, b, d) => f.solid(a, b, d)) && f.solid(i, low - 1, l) && Array.from({ length: tall }, (_, n) => low + n).every((y) => !f.solid(i, y, l) && f.change(i, y, l) !== LAMP)) dripstone(g, fine, i + u, l + v, high + 1.35, low - 0.35, 0.26 + 0.06 * h(4), 2, foot, c, lit, own(0));
    return;
  }
  // a foot must stay on its rock: where the next block over is open, keep in from that side
  const y0 = floor ? j - 1 : j + 1, near = (w: number, solid: boolean) => solid ? 0.06 : Math.min(0.5, w * 1.5 + 0.05);
  const whole = (a: number, b: number) => [-1, 0, 1].every((d) => rock(i + (a || d), y0, l + (b || d)));
  const lo = [whole(-1, 0), whole(0, -1)], hi = [whole(1, 0), whole(0, 1)], ledge = !(lo[0] && lo[1] && hi[0] && hi[1]);
  const keep = (x: number, a: number, w: number) => Math.min(1 - near(w, hi[a]), Math.max(near(w, lo[a]), x));
  // the highest ground a miner could stand on under any part of a stone
  const under = (x: number, z: number, w: number) => {
    let top = low;
    for (const p of [-w, 0, w]) for (const q of [-w, 0, w]) { const a = Math.floor(x + p), b = Math.floor(z + q); for (let y = high; y > top; y--) if (!f.solid(a, y, b) && f.solid(a, y - 1, b)) top = y; }
    return top;
  };
  const wall = wx || wz, many = 1 + Math.floor(h(floor ? 5 : 6) * (floor ? 2.6 : 3.4));
  for (let n = 0; n < many; n++) {
    const r = own(n), turn = h(7) * 6.283 + n * 2.3, off = n ? 0.26 + 0.12 * r(2) : 0, part = n ? 0.3 + 0.35 * r(3) : 1;
    const place = (w: number) => skin(keep(u + Math.cos(turn) * off, 0, w), keep(v + Math.sin(turn) * off, 1, w));
    if (floor) {
      const most = wall ? CHEST : KNEE, size = (wall ? 0.6 + (CHEST - 0.6) * h(8) : KNEE * (0.6 + 0.4 * h(8))) * part, wide = (wall ? 0.2 + 0.1 * h(8) : 0.18 + 0.08 * r(4)) * (n ? 0.55 : 1) * (ledge ? 0.7 : 1), [a, y, b] = place(wide);
      const top = Math.min(y + size, low + most), root = y - 0.22 - wide;
      if (top - y > 0.08 && seated(a, root, b, wide * 0.7)) dripstone(g, fine, a, b, root, top, wide, 1, foot, c, lit, r);
    } else {
      const room = high + 1 - low - (wall ? BY_WALL : HEADROOM), size = Math.min((0.6 + (HANGS - 0.8) * h(9) ** 1.3) * part, room), wide = Math.min(n ? 0.13 : 0.36, 0.09 + size * 0.15) * (ledge ? 0.7 : 1), [a, y, b] = place(wide), root = y + 0.22 + wide;
      const tip = Math.max(y - size, under(a, b, wide) + (wall ? BY_WALL : HEADROOM));
      if (y - tip > 0.12 && seated(a, root, b, wide * 0.7)) dripstone(g, fine, a, b, root, tip, wide, 0, foot, c, lit, r);
    }
  }
}
const tint = new Map<Matter, THREE.Color>();
const tintOf = (m: Matter) => {
  let c = tint.get(m);
  if (!c) tint.set(m, c = new THREE.Color(isOre(m) ? MATTER.stone.color : MATTER[m].color).lerp(new THREE.Color(MATTER[m].color), isOre(m) ? 0.1 : 1));
  return c;
};

type Point = [number, number, number];
type Vert = { p: Point; n: Point; lawn: boolean };
/** Which way the land itself looks at a place. */
function lie(h: DigField["height"], x: number, z: number): Point {
  const a = h(x - 1, z) - h(x + 1, z), b = h(x, z - 1) - h(x, z + 1), m = Math.hypot(a, 2, b);
  return [a / m, 2 / m, b / m];
}
/**
 * Where the skin lies at a corner of the block grid and which way it looks there, from the eight blocks that meet in it: which are
 * solid, and which are just as nature left them. Bit 0 of a block's number says that it lies beyond the corner along x, bit 1 along y, bit 2 along z.
 */
function corner(h: DigField["height"], x: number, y: number, z: number, solid: number, plain: number): Vert {
  if (plain === 255) return { p: [x, h(x, z), z], n: lie(h, x, z), lawn: true };
  let nx = 0, ny = 0, nz = 0, sx = 0, sy = 0, sz = 0, count = 0, turf = 0, made = 0;
  for (let q = 0; q < 8; q++) {
    const s = solid >> q & 1 ? -1 : 1;
    nx += q & 1 ? s : -s; ny += q & 2 ? s : -s; nz += q & 4 ? s : -s;
    for (let axis = 0; axis < 3; axis++) {
      const t = q | 1 << axis;
      if (t === q || !((solid >> q ^ solid >> t) & 1)) continue;
      if (plain >> q & plain >> t & 1) turf++; else if (axis === 1) made++;
      sx += axis === 0 ? x : x + (q & 1) - 0.5;
      sy += axis === 1 ? y : y + (q >> 1 & 1) - 0.5;
      sz += axis === 2 ? z : z + (q >> 2) - 0.5;
      count++;
    }
  }
  const m = Math.hypot(nx, ny, nz) || 1, rough = turf ? 0 : 0.16, j = (s: number) => (hash3(x, y, z, s) - 0.5) * rough;
  count ||= 1;
  const px = sx / count + j(91), pz = sz / count + j(93);
  // turf keeps the land's own height right up to a hole, and meets halfway the top of a block somebody has made beside it
  const py = turf ? (Math.min(y + 0.5, Math.max(y - 0.5, h(px, pz))) * turf + y * made) / (turf + made) : sy / count + j(92) * 0.6;
  return { p: [px, py, pz], n: [nx / m, ny / m, nz / m], lawn: false };
}
/** The open sides of a block just as they are drawn: which way each faces, and its corners at (0,0) (1,0) (0,1) (1,1), two flat triangles that meet between the middle two. */
export function sidesOf(f: DigField, cell: Cell) {
  const sides: { n: Point; at: Point[] }[] = [];
  const point = ([x, y, z]: Point) => {
    let s = 0, p = 0;
    for (let q = 0; q < 8; q++) {
      const i = x + (q & 1) - 1, j = y + (q >> 1 & 1) - 1, l = z + (q >> 2) - 1, full = f.solid(i, j, l);
      if (full) s |= 1 << q;
      if (f.change(i, j, l) === undefined && full === f.depth(i, j, l) > 0) p |= 1 << q;
    }
    return corner(f.height, x, y, z, s, p).p;
  };
  for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
    const n: Point = [0, 0, 0]; n[axis] = way;
    if (f.solid(cell[0] + n[0], cell[1] + n[1], cell[2] + n[2])) continue;
    sides.push({ n, at: [0, 1, 2, 3].map((k) => { const c: Point = [...cell]; c[axis] += way > 0 ? 1 : 0; c[(axis + 1) % 3] += k & 1; c[(axis + 2) % 3] += k >> 1; return point(c); }) });
  }
  return sides;
}
/** How far the turf at the very edge of a hole has gone over to bare earth. */
const TRODDEN = 0.85;
/**
 * Has somebody worked the ground that meets at this corner of four columns? On a slope the grass there is drawn from corners of the grid that lie one above
 * the other: were each asked for itself, one would be soil and the next grass, and the soil would end in a hard line.
 */
function worked(f: DigField, x: number, z: number) {
  const tops = [0, 1, 2, 3].map((q) => Math.ceil(f.height(x + (q & 1) - 0.5, z + (q >> 1) - 0.5) - 0.5) - 1), low = Math.min(...tops), high = Math.max(...tops) + 1;
  for (let q = 0; q < 4; q++) {
    const i = x + (q & 1) - 1, l = z + (q >> 1) - 1;
    if (f.touched(i, l)) for (let j = low; j <= high; j++) if (f.change(i, j, l) !== undefined) return true;
  }
  return false;
}
/** `fine` gives dripstone its full roundness; without it a phone draws a third as many triangles in a cavern. */
export function buildPiece(f: DigField, piece: Piece, lawnAt: (x: number, z: number) => Lawn, fine = true): Built {
  const i0 = piece[0] * PIECE - 1, j0 = piece[1] * PIECE - 1, l0 = piece[2] * PIECE - 1;
  const skin = (): Skin => ({ position: [], normal: [], color: [], own: [], dig: [], at: [], kind: [], vein: [], index: [] });
  const out: Built = { rock: skin(), gem: skin(), drip: skin(), lawn: { position: [], normal: [], color: [], splat: [], index: [] }, ore: [], bare: new Map() };
  const solid = new Uint8Array(N * N * N), plain = new Uint8Array(N * N * N);
  const n3 = (a: number, b: number, c: number) => (a * N + b) * N + c;
  let filled = 0;
  for (let a = 0; a < N; a++) for (let c = 0; c < N; c++) for (let b = 0; b < N; b++) {
    const i = i0 + a, j = j0 + b, l = l0 + c, s = f.solid(i, j, l), n = n3(a, b, c);
    if (s) { solid[n] = 1; filled++; }
    // plain: exactly as nature left it, ground below the grass or sky above it
    if (f.change(i, j, l) === undefined && s === f.depth(i, j, l) > 0) plain[n] = 1;
  }
  if (!filled || filled === N * N * N) return out;
  const light = daylight(f, piece);
  // a hollow nobody has broken into is as good as rock until somebody does
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (let c = 0; c < N; c++) if (!solid[n3(a, b, c)] && light.shut(i0 + a, j0 + b, l0 + c)) { solid[n3(a, b, c)] = 1; filled++; }
  if (filled === N * N * N) return out;
  const ground: (Matter | undefined)[] = [];
  const matter = (a: number, b: number, c: number): Matter => ground[n3(a, b, c)] ??= f.matter(i0 + a, j0 + b, l0 + c) ?? "stone";
  const squares = new Map<number, boolean>();
  const drawn = (i: number, l: number) => {
    const a = Math.floor(i / 2), b = Math.floor(l / 2), k = a * 4096 + b;
    let v = squares.get(k);
    if (v === undefined) squares.set(k, v = squareOpen(f, a, b));
    return v;
  };

  const verts = new Map<number, Vert>();
  /** The skin's vertex at a grid corner; a, b, c index the block above-right-front of it. */
  const vert = (a: number, b: number, c: number): Vert => {
    const id = n3(a, b, c), known = verts.get(id);
    if (known) return known;
    let s = 0, p = 0;
    for (let q = 0; q < 8; q++) { const n = n3(a + (q & 1) - 1, b + (q >> 1 & 1) - 1, c + (q >> 2) - 1); s |= solid[n] << q; p |= plain[n] << q; }
    const v = corner(f.height, i0 + a, j0 + b, l0 + c, s, p);
    verts.set(id, v);
    return v;
  };

  const rockIds = new Map<number, number>(), lawnIds = new Map<number, number>();
  /** The corner as the block `own` shows it: one shape and one shared colour, and beside it the block's own, so stone looks like stone beside soil. */
  const onRock = (a: number, b: number, c: number, own: Matter) => {
    const id = n3(a, b, c) * 64 + MATTER[own].code, known = rockIds.get(id);
    if (known !== undefined) return known;
    const v = vert(a, b, c), g = out.rock;
    let r = 0, gr = 0, bl = 0, host = 0, rocky = 0, full = 0, sun = 0, glow = 0, air = 0;
    const kind = [0, 0, 0], vein = [0, 0, 0, 0];
    for (let q = 0; q < 8; q++) {
      const da = a + (q & 1) - 1, db = b + ((q >> 1) & 1) - 1, dc = c + (q >> 2) - 1;
      if (solid[n3(da, db, dc)]) {
        const m = matter(da, db, dc), t = tintOf(m);
        if (!isOre(m)) { r += t.r; gr += t.g; bl += t.b; host++; }
        rocky += MATTER[m].rock; full++;
        const k = m === "granite" ? 0 : m === "slate" ? 1 : m === "basalt" ? 2 : -1;
        if (k >= 0) kind[k]++;
        if (isOre(m) && !isGem(m)) { const o = oreOf(m); vein[0] += o.r; vein[1] += o.g; vein[2] += o.b; vein[3]++; }
      } else { const [s, w] = light(i0 + da, j0 + db, l0 + dc); sun += s; glow += w; air++; }
    }
    full ||= 1; air ||= 1;
    if (!host) { const t = tintOf(own); r = t.r; gr = t.g; bl = t.b; host = 1; }
    const shade = 0.88 + 0.24 * hash3(i0 + a, j0 + b, l0 + c, 95);
    // a corner deep in a nook sees less light
    const nook = 0.55 + 0.45 * Math.min(1, air / 4);
    const n = g.position.length / 3;
    g.position.push(...v.p); g.normal.push(...v.n);
    const mine = isOre(own) ? { r: r / host, g: gr / host, b: bl / host } : tintOf(own);
    g.color.push(r / host * shade, gr / host * shade, bl / host * shade);
    g.own.push(mine.r * shade, mine.g * shade, mine.b * shade);
    g.dig.push(rocky / full, sun / air * nook, glow / air * nook, MATTER[own].rock);
    g.at.push((i0 + a) & 1, (j0 + b) & 1, (l0 + c) & 1);
    g.kind.push(kind[0] / full, kind[1] / full, kind[2] / full, isGem(own) ? -1 : isOre(own) ? 1 : 0);
    if (isGem(own)) { const o = oreOf(own); g.vein.push(o.r, o.g, o.b, 0); }
    else g.vein.push(vein[0] / full, vein[1] / full, vein[2] / full, vein[3] / full);
    rockIds.set(id, n);
    return n;
  };
  const onLawn = (a: number, b: number, c: number) => {
    const id = n3(a, b, c), known = lawnIds.get(id);
    if (known !== undefined) return known;
    const v = vert(a, b, c), g = out.lawn, s = lawnAt(v.p[0], v.p[2]), n = g.position.length / 3;
    // beside ground that somebody has worked, the grass is trodden and scraped down to the soil
    const bare = worked(f, i0 + a, l0 + c) ? TRODDEN : 0, soil = tintOf("soil");
    g.position.push(...v.p); g.normal.push(...(v.lawn ? v.n : lie(f.height, v.p[0], v.p[2])));
    g.color.push(...[soil.r, soil.g, soil.b].map((c, k) => s.color[k] + (c - s.color[k]) * bare));
    // only the shares count for the painted ground; the photographed one reads how far it is worn off what they add up to over one
    g.splat.push(...[0, 1, 0].map((w, k) => (s.splat[k] + (w - s.splat[k]) * bare) * (1 + bare)));
    lawnIds.set(id, n);
    return n;
  };

  for (let a = 1; a <= PIECE; a++) for (let b = 1; b <= PIECE; b++) for (let c = 1; c <= PIECE; c++) {
    const here = n3(a, b, c), i = i0 + a, j = j0 + b, l = l0 + c;
    for (let axis = 0; axis < 3; axis++) {
      const da = axis === 0 ? 1 : 0, db = axis === 1 ? 1 : 0, dc = axis === 2 ? 1 : 0;
      const there = n3(a + da, b + db, c + dc);
      if (solid[here] === solid[there]) continue;
      const up = solid[here] === 1;
      const lawn = plain[here] && plain[there];
      // untouched grass is the terrain's to draw, except in the squares beside a hole
      if (lawn && !drawn(i, l)) continue;
      const [oi, oj, ol] = up ? [i, j, l] : [i + da, j + db, l + dc], m = up ? matter(a, b, c) : matter(a + da, b + db, c + dc);
      const at4 = axis === 0 ? [[a + 1, b, c], [a + 1, b + 1, c], [a + 1, b, c + 1], [a + 1, b + 1, c + 1]]
        : axis === 1 ? [[a, b + 1, c], [a, b + 1, c + 1], [a + 1, b + 1, c], [a + 1, b + 1, c + 1]]
        : [[a, b, c + 1], [a + 1, b, c + 1], [a, b + 1, c + 1], [a + 1, b + 1, c + 1]];
      // where a hillside steps down a block the side of the step has no area, unless what lies beside it has moved a corner
      if (lawn && axis !== 1 && at4.every(([x, y, z]) => vert(x, y, z).lawn)) continue;
      const q = at4.map(([x, y, z]) => lawn ? onLawn(x, y, z) : onRock(x, y, z, m));
      const idx = lawn ? out.lawn.index : out.rock.index;
      // the terrain splits its squares from (0,1) to (1,0); so does this
      if (up) idx.push(q[0], q[1], q[2], q[2], q[1], q[3]); else idx.push(q[0], q[2], q[1], q[2], q[3], q[1]);
      if (lawn) continue;
      if (axis === 1 && !isOre(m)) {
        const v3 = q.map((n) => out.rock.position.slice(n * 3, n * 3 + 3)), at: Cell = up ? [i, j + 1, l] : [i, j, l];
        // the skin is two triangles; corners go (0,0) (0,1) (1,0) (1,1)
        const skin = (u: number, v: number) => [0, 1, 2].map((a) => u + v < 1 ? v3[0][a] + (v3[2][a] - v3[0][a]) * u + (v3[1][a] - v3[0][a]) * v : v3[3][a] + (v3[1][a] - v3[3][a]) * (1 - u) + (v3[2][a] - v3[3][a]) * (1 - v));
        dripstones(f, out.drip, fine, at, up, skin, tintOf(m), dripTone.copy(tintOf(m)).lerp(PALE, 0.6), light(...at));
      }
      if (!isOre(m)) continue;
      const s = up ? 1 : -1, [ai, aj, al] = up ? [i + da, j + db, l + dc] : [i, j, l], lit = light(ai, aj, al);
      const block = [oi, oj, ol].join(), had = out.bare.get(block)?.lit;
      out.bare.set(block, { m, lit: had && had[0] + had[1] > lit[0] + lit[1] ? had : lit });
      if (isGem(m)) {
        crystals(out.gem, m, q.map((n) => out.rock.position.slice(n * 3, n * 3 + 3)), [da * s, db * s, dc * s], lit, (n) => hash3(oi * 3 + da, oj * 3 + db, ol * 3 + dc, (up ? 200 : 600) + n));
        continue;
      }
      out.ore.push({ x: oi + 0.5 + da * s * 0.44, y: oj + 0.5 + db * s * 0.44, z: ol + 0.5 + dc * s * 0.44, nx: da * s, ny: db * s, nz: dc * s,
        matter: m, lit, key: hash3(oi * 3 + da, oj * 3 + db, ol * 3 + dc, up ? 97 : 98) });
    }
  }
  return out;
}

/** Rain, snow and lightning (look/weathered.ts) reach as far into a hole as the sun does: that is known here even where no picture of the roofs is kept, as on Low. */
const weathered = (sky: string) => THREE.ShaderChunk.emissivemap_fragment.replace("vkOpen(skP, skN)", `smoothstep(0.35, 1.0, ${sky})`);

/**
 * Lamplight on rock: by day and always on Low, and at night on Medium and above. There the lens is stopped down by night and
 * the finished picture tinted blue (Game.ts), which left the same lamp a third of its light; down a hole the hour hardly counts.
 */
export const LAMPLIGHT = new THREE.Vector3(1.5, 1.0, 0.58), LAMPLIGHT_NIGHT = new THREE.Vector3(4.2, 2.7, 1.2);

/**
 * Cut ground: loose earth or bare rock laid on from three sides, lit by the sky it can see and by lamps.
 * Over the blocks' own colours lie level beds, each with its own tone and its own share of stones, so a wall
 * reads as ground laid down in order; bare rock is split into faces that each catch the light differently.
 *
 * Notes on the shader, in its order (kept here, since comments inside it are sent to every player):
 * - all three sides, always, by plain reads: explicit gradients cost far more than skipping the unseen sides saves, so the reads inside branches name their level instead
 * - where two walls meet back to back their normals can cancel out: never divide by that
 * - a corner's normal can lean far from a wall that ends there, and stones laid on from a side the wall does not face are drawn out into streaks: so in its middle a face leans to its own side, and only at its rim does it take what the corners say, which is the same for the face beyond; a side that sees the ground edge-on is left out even there
 * - nothing in the ground is ruled straight: the shapes are read through a slow bend
 * - slabs are drawn shorter than in the picture, or they run toward the eye as streaks along a tunnel; much shorter and the picture needs twice the reads
 * - the same shapes again at a third of the size, for a wall at arm's length; gone before they could shimmer, and not read at all beyond that
 * - the texture without its pebbles, for the faces of stones
 * - the beds lie level but not flat, and their edges are ragged
 * - each bed is as thick as its own number says, the next one filling what it leaves
 * - a block is itself in the middle and shares its rim with its neighbours, so two kinds of ground meet in a ragged line and not along a ruler
 * - (the axis the face looks along is a constant 0 here, so of the three products only the face's own is left)
 * - the line wanders, and goes round a stone, never through one; it must not follow the slabs, or soil rings each of them
 * - stones shrink away as the rock takes over, small ones and boulders alike, so that nothing is ever cut through; gravel is 0.35 rock by itself and keeps all of its own
 * - ore runs through its rock in veins that swell and pinch out, with flecks beside them; it takes the light and shade of the rock it lies in, and glints in the lamp
 * - gems have no veins: their block is a dark pocket crusted with small crystal, and the crystals that stand in it are flat-sided, dark at the root and bright at the tip
 * - (the picture fades every slab to dark at its edge, split or not: that is divided out again, or it reads as mortar)
 * - the haze of the day does not hang in the dark: far rock down there fades to black, not to the colour of the sky
 * - hewn faces: the distance to a crack climbs evenly to a ridge, so its slope is a flat plane that turns sharply at each ridge, as rock broken by a pick does; read a little way up the wall, large and small, always on one side (a blend of sides has no slope), for the screen's own slopes come in blocks of four pixels and draw stairs; some of the wall stays calm
 * - a pixel is worked out as earth or as rock, both only along the join (what takes a derivative stays outside the two)
 * - earth: dark loam, ochre and pale silt, with stones lying in the stonier beds
 * - soft clods, broken strokes where the spade came down, and grit
 * - stones, large and small, are rounded by the same light from above, which also lays their shade on the earth beneath; the small ones shrink to nothing where the view changes from one side to another, or a corner cuts them in half
 * - each slab leans its own way too, less at arm's length, so lamplight finds broken faces far down a tunnel; quiet near soil, gone before a far face could flicker
 * - rock: beds of cool and warm stone, split in some places and whole in others; some cracks gape and run on; of the lesser ones that meet at a corner, one or two die out, so no slab is ringed
 * - each rock breaks its own way: granite in heavy blocks flecked with crystal, slate in thin broken plates, basalt in upright posts snapped at different heights; posts stand in sheaves that differ from storey to storey and from one wall to the other, so a long tunnel shows no ribs; each post ends and snaps at its own height, pale where it broke, with loose lengths beyond and shade beneath, and up close it is struck with small chips and its light and dark are spread further apart, which fades before the far wall; underfoot and overhead slate breaks in rough uneven steps, each split into sheets of their own tone, and basalt shows the ends of its posts
 * - thin leaves of the bed, broken and wandering, carry the stone where nothing has split it
 * - stepped ledges: a worn lip that takes the light and shade beneath it, broken from slab to slab (no pebbled picture here, or it punches holes)
 * - cracks close toward earth, and their edges are chipped, which only the near layers are fine enough to show
 * - a slab is shaded into its crack: all round on floors and roofs, which are rubble except where slate or basalt breaks its own way, but on walls only where the crack lives
 * - lamplight on the worn lip beside each crack, and shade that deepens toward its floor
 * - chips the pick has struck off: short scattered strokes, for a whole net of them turns rock into paving
 * - light painted on the hewn faces, from above on walls and from one side on floors and roofs: the lamp is at the eye, and shows no shape on a wall straight ahead
 * - a boulder came from elsewhere: it has its own colour, not that of the blocks behind it
 * - loose earth is greyer than its block's own colour, so that lamplight does not turn it orange
 * - the deepest rock is nearly black: give it enough of its own to be read by
 * - the dark is violet, never black; flame is amber
 */
export function digMaterial(lamp: { value: THREE.Vector4 }, day = { value: 1 }, warm = { value: LAMPLIGHT }) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.name = "dug-ground";
  const cut = cutTexture(); // painted while the world loads, not at the first blow of the pick
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDigSoil: { value: groundTexture("soil") }, uDigCut: { value: cut }, uDigLamp: lamp, uDigDay: day, uDigWarm: warm });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 dig;\nattribute vec3 own;\nattribute vec3 at;\nattribute vec4 kind; attribute vec4 vein;\nvarying vec4 vDig;\nvarying vec3 vDigOwn;\nvarying vec3 vDigAt;\nvarying vec4 vDigKind; varying vec4 vDigVein;\nvarying vec3 vDigW;\nvarying vec3 vDigN;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvDig = dig;\nvDigOwn = own;\nvDigAt = at;\nvDigKind = kind;\nvDigVein = vein;\nvDigW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDigN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uDigSoil; uniform sampler2D uDigCut; uniform vec4 uDigLamp; uniform float uDigDay; uniform vec3 uDigWarm;
      varying vec4 vDig; varying vec3 vDigOwn; varying vec3 vDigAt; varying vec4 vDigKind; varying vec4 vDigVein; varying vec3 vDigW; varying vec3 vDigN;
      vec3 digBump = vec3(0.0); vec3 digMetal = vec3(0.0);
      float digHash(float n) { return fract(sin(mod(n, 97.0) * 12.9898 + 4.1) * 437.585); }
      float crackLip(float d, float p) { return smoothstep(0.0, p + 0.008, d) * (1.0 - smoothstep(0.012, 0.05 + p, d)); }
      vec2 digPlane(vec3 p, vec3 w) { return w.y > max(w.x, w.z) ? p.xz : w.x > w.z ? p.zy : p.xy; }
      vec4 digSides(sampler2D t, vec3 w, vec3 p, vec2 wall, vec2 lie) {
        return texture2D(t, p.zy * wall) * w.x + texture2D(t, p.xz * lie) * w.y + texture2D(t, p.xy * wall) * w.z;
      }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 px3 = dFdx(vDigW), py3 = dFdy(vDigW), lies = abs(cross(px3, py3)), mid = min(vDigAt, 1.0 - vDigAt);
        vec3 w = (abs(vDigN) / max(length(vDigN), 0.001) + 6.0 * min(mid.yzx, mid.zxy) + 0.01) * smoothstep(0.05, 0.2, lies / max(length(lies), 1e-20));
        w *= w; w *= w; w *= w;
        w /= max(w.x + w.y + w.z, 1e-20);
        vec3 bent = (vDigW + 0.07 * sin(vDigW.yzx * 3.1) + 0.025 * sin(vDigW.zxy * 9.7)) * 0.4;
        vec4 e = digSides(uDigSoil, w, vDigW * 0.45, vec2(1.0), vec2(1.0));
        vec4 k = digSides(uDigCut, w, bent, vec2(1.33, 0.96), vec2(1.25, 0.9));
        vec2 near = digPlane(vDigW, w) * vec2(1.7, 1.2) + 0.19, dx = digPlane(px3, w) * 1.3, dy = digPlane(py3, w) * 1.3;
        float spread = max(length(dx), length(dy));
        float foot = max(length(dx * vec2(1.31, 0.92)), length(dy * vec2(1.31, 0.92)));
        vec4 f = vec4(0.5), crumb = vec4(0.5);
        if (spread < 0.014) {
          f = textureLod(uDigCut, near, log2(max(foot * 512.0, 1.0)));
          crumb = textureLod(uDigSoil, near * 2.6, log2(max(foot * 2.6 * float(textureSize(uDigSoil, 0).x), 1.0)));
        }
        float grain = min(crumb.r, 0.54);
        float close = 1.0 - smoothstep(0.004, 0.014, spread), fp = max(spread * 1.6, 0.012);
        float roll = sin(vDigW.x * 0.31 + sin(vDigW.z * 0.23) * 1.7) * 0.3 + sin(vDigW.z * 0.53 + vDigW.x * 0.17) * 0.2;
        float bed = (vDigW.y + roll) * 2.5 + (e.a - 0.4) * 0.42 + sin((vDigW.x + vDigW.z) * 2.3) * 0.07;
        float n = floor(bed), in01 = bed - n, soft = clamp(fwidth(bed), 0.015, 0.5);
        float split = 0.25 + 0.5 * digHash(n + 31.0);
        float over = smoothstep(split - soft, split + soft, in01);
        float tone = mix(digHash(n), digHash(n + 1.0), over), stony = mix(digHash(n + 57.0), digHash(n + 58.0), over);
        float seam = 1.0 - smoothstep(0.0, 0.05 + soft, abs(in01 - split));
        float whole = vDigKind.x + vDigKind.z, bank = 2.3 * smoothstep(-0.2, 0.2, vDigN.x + vDigN.z), wander = bank * (1.0 - w.y);
        float upright = 1.0 - w.y, bold = 0.0, th = 0.0, h = 0.0, across = 0.0, joint = 0.0, broke = 0.0, ledge = 0.0;
        float stands = sin(vDigW.x * 1.9 + vDigW.z * 1.6 + wander + 1.3 * sin(vDigW.y * 1.9 + wander)) + 0.8 * sin(vDigW.y * 2.6 - vDigW.x * 0.9 + vDigW.z * 1.1 + wander) + (e.a - 0.4) * 0.3;
        if (vDigKind.z * upright > 0.0) {
          float walk = vDigW.x + vDigW.z + 2.3 * step(0.0, vDigN.x + vDigN.z), sheaf = walk * 0.9 + 0.35 * sin(walk * 1.3) + 0.1 * sin(vDigW.y * 2.3), stand = floor(sheaf), sh = digHash(stand + 23.0);
          float storey = vDigW.y * (0.8 + 0.6 * sh) + sh * 9.0 + (e.a - 0.4) * 0.1 + 0.5 * digHash(floor(walk * 3.6 + 0.12 * sin(vDigW.y * 3.1)) + 71.0), tier = floor(storey);
          th = digHash(stand * 7.0 + tier * 3.0);
          bold = 0.35 + 0.65 * smoothstep(0.35, 0.75, digHash(stand * 3.0 + tier * 5.0 + 9.0));
          float post = walk * (3.0 + 2.2 * th) + th * 7.0 + vDigW.y * (th - 0.5) * 0.9;
          across = fract(post);
          h = digHash(floor(post) + stand * 5.0 + tier * 11.0);
          float drum = vDigW.y * (0.9 + 0.9 * h) + h * 7.0 + across * 0.1 + (e.a - 0.4) * 0.12;
          joint = fract(drum);
          broke = digHash(floor(drum) * 5.0 + floor(post) * 11.0 + tier);
          ledge = min(min(fract(sheaf), 1.0 - fract(sheaf)) * 1.1, fract(storey) * 1.4);
          float flank = min(across, 1.0 - across) + (e.a - 0.4) * 0.5 + (min(f.b, 0.2) - 0.16) * 1.2 * close;
          stands += upright * (1.0 - smoothstep(0.06, 0.2, spread)) * ((h - 0.5) * 0.7 + 0.2 * step(0.7, broke) - 0.4 * (1.0 - smoothstep(0.0, 0.3, flank)) + (min(f.b, 0.2) - 0.16) * 1.1 * close);
          bold = mix(1.0, bold, smoothstep(0.25, 0.7, stands));
        }
        float snap = mix(0.05 + spread * 3.0, 0.17, w.y), posts = smoothstep(-snap, snap, stands);
        float hews = 1.0 - vDigKind.y * mix(0.88, 0.8, w.y) - vDigKind.z * 0.97 * posts;
        vec3 rim = smoothstep(0.0, 0.34, mid * (1.0 + (e.a - 0.4) * 1.6));
        float itself = 0.75 * (rim.x * rim.y + rim.y * rim.z + rim.z * rim.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vDigOwn, itself);
        float yields = 0.5 * smoothstep(0.38, 0.62, vDig.x);
        float deep = k.r - (0.63 - 0.13 * smoothstep(0.35, 0.9, stony)) + (e.r - 0.5) * 0.05 - yields, px = max(fwidth(k.r), 0.006);
        float facing = smoothstep(0.5, 0.8, max(w.x, max(w.y, w.z)));
        float bite = f.r - (0.61 - 0.07 * stony) - yields - 0.35 * (1.0 - facing);
        float held = max(smoothstep(-0.06, 0.02, deep), smoothstep(-0.05, 0.0, bite) * close), slab = clamp(0.16 + (k.a - 0.16) / clamp(k.b * 5.0, 0.2, 1.0), 0.44, 0.76);
        float edge = mix(mix(vDig.x, vDig.w, itself) + (e.a - 0.4) * 0.12 + (grain - 0.47) * 0.1 * close + sin(vDigW.x * 6.1 + vDigW.y * 7.9 + vDigW.z * 5.3 + 2.0 * sin(vDigW.y * 4.3 - vDigW.x * 2.7 + vDigW.z * 3.7)) * 0.06, 0.0, held) - 0.5, ep = max(fwidth(edge), 0.006);
        float rock = smoothstep(-ep, ep, edge);
        float stone = smoothstep(-px, px, deep), along = vDigW.x + vDigW.z, calm = sin(along * 1.7 - vDigW.y * 2.9);
        float shelf = (vDigW.y + roll * 0.8 + sin(along * 2.1) * 0.06) * 3.1 + sin(along * 7.3 + vDigW.y * 3.0) * 0.07 + (slab - 0.6) * 0.9 + calm * 0.3, sp = clamp(fwidth(shelf), 0.02, 0.5);
        float cleft = k.b + ((f.a - 0.48) * 0.05 + (grain - 0.47) * 0.14) * close + (e.a - 0.4) * 0.05, cp = max(fwidth(cleft) * 0.7, 0.003);
        float solid = smoothstep(0.7, 1.0, vDig.x) * (1.0 - 0.15 * close) * hews;
        vec3 cut = vec3(0.0);
        float seen = 1.0 - smoothstep(0.014, 0.035, spread);
        vec2 here = digPlane(bent, w) * (w.y > max(w.x, w.z) ? vec2(1.25, 0.9) : vec2(1.33, 0.96));
        float level = log2(max(spread * 200.0, 1.0));
        if (rock * seen * facing * smoothstep(0.03, 0.2, hews) > 0.0) {
          float climb = (textureLod(uDigCut, here + vec2(0.002, 0.006), level).b - textureLod(uDigCut, here, level).b);
          climb *= -10.0;
          if (close * (1.0 - vDigKind.x) > 0.02) climb -= (1.0 - vDigKind.x) * (textureLod(uDigCut, near + vec2(0.002, 0.006), log2(max(foot * 512.0, 1.0))).b - f.b) * 7.0 * close;
          climb *= hews * rock * seen * facing * (0.4 + 0.6 * smoothstep(0.5, 1.0, vDig.x)) * (0.35 + 0.65 * smoothstep(-0.8, 0.4, calm)) / (1.0 + abs(climb));
          cut = w.y > max(w.x, w.z) ? vec3(0.3, 0.0, 0.9) * climb : vec3(0.3 * (1.0 - w.x), 0.9, 0.3 * w.x) * climb;
        }
        vec2 tilt = vec2(0.0);
        vec3 earth = vec3(0.0), cliff = vec3(0.0);
        if (rock < 1.0) {
          earth = mix(mix(vec3(0.94, 0.95, 1.16), vec3(1.25, 1.2, 1.1), smoothstep(0.15, 0.4, tone)), vec3(1.85, 1.86, 1.84), smoothstep(0.62, 0.85, tone));
          earth *= (0.6 + 0.8 * e.r) * (1.0 - seam * 0.35);
          float grit1 = smoothstep(-fp, fp, bite) * close;
          float stroke = sin(vDigW.y * 74.0 + along * 9.0 + e.a * 16.0 + sin(along * 5.0) * 2.0);
          stroke = smoothstep(0.25, 0.85, stroke) * smoothstep(0.42, 0.62, e.a + (e.r - 0.5) * 0.6);
          float press = smoothstep(-0.07, 0.0, bite) * (1.0 - smoothstep(-fp, fp, bite));
          earth *= 1.0 + ((e.a - 0.4) * 0.3 + (crumb.r - 0.5) * 1.5 - stroke * 0.24 - press * 0.2) * close;
          earth = mix(earth, mix(vec3(0.7, 0.74, 0.95), vec3(2.0, 1.95, 1.9), f.g), grit1);
          if (close * smoothstep(-0.1, 0.0, bite) > 0.0)
            earth *= 1.0 + clamp((f.r - textureLod(uDigCut, near + vec2(0.002, 0.006), log2(max(foot * 512.0, 1.0))).r) * 6.0, -0.5, 0.4) * smoothstep(-0.1, 0.0, bite) * close;
          float under = smoothstep(-0.08, 0.0, deep) * (1.0 - stone);
          vec3 pebble = mix(vec3(0.62, 0.68, 0.98), vec3(2.4, 2.4, 2.45), k.g) * (0.66 + 0.4 * smoothstep(0.0, 0.1, deep)) * (1.0 + (grain - 0.47) * 2.6 * close);
          earth = mix(earth * (1.0 - under * 0.32) * (1.0 - 0.25 * smoothstep(-0.05, 0.0, edge) * (1.0 - grit1)), pebble, stone);
          earth *= 1.0 + ((e.b - 0.5) * 0.7 * (1.0 - stone) + (crumb.b - 0.5) * 0.9 * close) * seen;
          float buried = smoothstep(-0.14, 0.0, deep) * seen * facing;
          if (buried > 0.0) {
            float swell = textureLod(uDigCut, here, level).r - textureLod(uDigCut, here + vec2(0.002, 0.006), level).r;
            earth *= 1.0 + clamp(swell * 6.0, -0.55, 0.45) * buried;
          }
        }
        if (rock > 0.0) {
          float lean = slab * 15.0;
          tilt = vec2(sin(lean), cos(lean)) * 0.45 * (1.0 - 0.6 * close) * smoothstep(0.02, 0.13, k.b) * (1.0 - smoothstep(0.05, 0.12, spread)) * solid;
          float strain = e.a + 0.35 * sin(vDigW.x * 1.9 + vDigW.y * 2.7 + vDigW.z * 2.3), torn = smoothstep(0.5, 0.78, strain + 0.3 * sin(vDigW.x * 5.3 - vDigW.y * 6.1 + vDigW.z * 4.7) + (f.a - 0.48) * 0.5 * close);
          float wide = smoothstep(0.5, 0.85, strain), arm = smoothstep(0.0, 0.9, sin(vDigW.x * 12.1 + vDigW.y * 5.3 - vDigW.z * 3.1) + sin(vDigW.z * 11.3 - vDigW.y * 13.7 + vDigW.x * 2.9));
          arm = max(arm, smoothstep(0.7, 1.0, wide));
          torn *= arm * hews;
          wide *= arm * hews;
          cliff = mix(vec3(0.7, 0.78, 0.98), vec3(1.2, 1.2, 1.14), mix(tone, 0.5, whole * 0.8)) * (0.4 + 1.2 * mix(0.5, mix(0.6, slab, hews), 0.32 + 0.28 * torn));
          float leaf = (vDigW.y + roll * 0.6 + sin(along * 1.3) * 0.05) * 21.0 + e.a * 2.5 + f.a * 1.2 * close;
          cliff *= (0.77 + 0.62 * min(e.r, 0.43)) * (1.0 - 0.3 * smoothstep(-0.2, 1.0, sin(leaf)) * (1.0 - smoothstep(0.008, 0.035, spread)) * (1.0 - w.y) * (1.2 - torn));
          float step01 = fract(shelf);
          float jut = solid * smoothstep(-0.5, 0.7, calm) * (1.0 - w.y) * (1.0 - smoothstep(0.2, 0.5, sp));
          cliff *= 1.0 + jut * (smoothstep(0.55, 0.95, step01) * (1.0 - smoothstep(1.0 - sp, 1.0, step01)) * 0.3 - (1.0 - step01) * (1.0 - step01) * smoothstep(0.0, sp, step01) * 0.5);
          float gape = (0.026 * torn + 0.055 * wide) * (1.0 + (f.a - 0.48) * 1.6 * close) * smoothstep(0.0, 0.3, edge);
          float crack = 1.0 - smoothstep(gape - cp, gape + cp, cleft);
          cliff *= (1.0 - seam * 0.35 * (1.0 - whole)) * (1.0 - 0.38 * solid * mix(0.25, 1.0, max(arm, w.y)) * (1.0 - smoothstep(0.02, 0.16, k.b)));
          cliff *= 1.0 + (0.15 * torn + 0.25 * wide) * crackLip(cleft - gape, cp);
          cliff *= 1.0 + ((max(f.a, 0.46) - 0.53) * (0.4 + 0.7 * torn) * hews + (min(grain, 0.49) - 0.46) * 2.4) * close;
          cliff *= 1.0 - (1.0 - smoothstep(0.05, 0.06 + fp * 2.0, f.b)) * 0.4 * close * arm * hews;
          if (vDigKind.y * upright > 0.0) {
            float thin = (vDigW.y + roll * 0.6 + sin(along * 1.3) * 0.05 + (e.a - 0.4) * 0.07 + (f.a - 0.48) * 0.02 * close) * 7.0, h = digHash(floor(thin) + 13.0), leaves = 1.0 + floor(h * 3.99);
            thin = floor(thin) * 4.0 + fract(thin) * leaves;
            float up = fract(thin), tw = clamp(spread * 5.0 * leaves, 0.05, 0.5);
            float plate = along * (0.9 + h) + digHash(floor(thin) + 3.0) * 7.0 + (e.a - 0.4) * 0.3, end = fract(plate), ew = clamp(spread * 1.5, 0.008, 0.3), out1 = digHash(floor(plate) * 3.0 + floor(thin) * 7.0);
            float ply = vDigKind.y * upright * (1.0 - smoothstep(0.2, 0.5, tw));
            cliff *= 1.0 + ply * (out1 * 0.5 - 0.25 + smoothstep(0.6, 0.9, up) * (1.0 - smoothstep(1.0 - tw, 1.0, up)) * 0.35 * out1
              - (1.0 - smoothstep(0.0, 0.3 + tw, up)) * smoothstep(0.0, tw, up) * (0.35 + 0.35 * out1));
            cliff *= 1.0 - ply * 0.45 * (1.0 - smoothstep(0.0, 0.012 + ew, min(end, 1.0 - end)));
            cut.y += ply * (up - 0.45) * 0.45 * seen;
            cliff *= 1.0 + ply * close * ((f.a - 0.48) * 0.5 + (crumb.b - 0.5) * 0.4);
          }
          if (vDigKind.z * upright > 0.0) {
            float cw = clamp(spread * 4.4, 0.015, 0.3), chip = ((f.a - 0.48) * 0.35 + (crumb.r - 0.47) * 0.25) * close * smoothstep(0.35, 0.6, e.b + (h - 0.5) * 0.4);
            float turn = smoothstep(-cw, cw, across + chip * 0.5 - 0.3 - 0.4 * h), pillar = vDigKind.z * upright * posts * (1.0 - 0.8 * smoothstep(0.008, 0.03, spread)) * (1.0 - smoothstep(0.06, 0.2, spread));
            float face = mix(1.0, mix(1.35, 0.78, turn), bold) * (0.7 + 0.35 * broke + 0.35 * th) * mix(0.45, 1.0, smoothstep(0.0, 0.07 + spread * 2.0, ledge)) * (1.0 + ((e.a - 0.4) * 0.7 + (e.b - 0.5) * 0.6) * (1.0 - 0.6 * close) + (crumb.b - 0.5) * 0.2 * close);
            face *= mix(1.0 - 0.58 * bold, 1.0, smoothstep(0.0, 0.05 + cw, min(across, 1.0 - across) + min(chip, 0.0))) * mix(0.6, 1.0, smoothstep(0.0, 0.025 + cw, min(joint, 1.0 - joint)));
            float fresh = smoothstep(0.0, 0.08, stands) * (1.0 - smoothstep(0.08, 0.22, stands)), below = smoothstep(-snap - 0.15, -snap, stands) * (1.0 - posts) * mix(0.35, 0.9, (1.0 - smoothstep(0.01, 0.07, f.b)) * close);
            face = mix(1.0, face, 0.35 + 0.65 * smoothstep(0.1, 0.6, stands)) * (1.0 + 0.14 * fresh);
            cliff *= mix(1.0, face, pillar) * (1.0 - below * vDigKind.z * upright * (1.0 - smoothstep(0.03, 0.12, spread)));
            cut += vec3(w.z, 0.0, w.x) * (0.5 - turn) * bold * pillar * seen;
          }
          if (vDigKind.z * w.y > 0.01) {
            vec2 q = vDigW.xz * 3.1 + 0.3 * sin(vDigW.zx * 2.7) + 0.11 * sin(vDigW.zx * 8.1 + 1.0) + (e.gb - 0.5) * 0.12, cell = vec2(1.0, 1.7320508);
            vec2 g1 = mod(q, cell) - cell * 0.5, g2 = mod(q - cell * 0.5, cell) - cell * 0.5, g = dot(g1, g1) < dot(g2, g2) ? g1 : g2;
            vec2 id = floor((q - g) * vec2(2.0, 1.1547005) + 0.5), ag = abs(g);
            float side = 0.5 - max(dot(ag, vec2(0.5, 0.8660254)), ag.x), top1 = digHash(id.x * 7.0 + id.y * 13.0), top2 = digHash(id.x * 3.0 + id.y * 17.0 + 5.0), hw = clamp(spread * 3.0, 0.012, 0.3);
            float ends = vDigKind.z * w.y * posts * (1.0 - smoothstep(0.08, 0.25, spread));
            float face = (0.6 + 0.75 * top1) * mix(0.3 + 0.55 * smoothstep(0.35, 0.65, e.a + 0.25 * top2), 1.0, smoothstep(0.0, 0.02 + 0.05 * top2 + hw, side)) * (1.0 + 0.25 * smoothstep(0.03, 0.06, side) * (1.0 - smoothstep(0.06, 0.12 + hw, side)) + (e.a - 0.4) * 0.6 + (e.b - 0.5) * 0.5);
            cliff *= mix(1.0, face, ends);
            cut += vec3(top1 - 0.5, 0.0, top2 - 0.5) * 0.6 * ends * seen;
          }
          if (vDigKind.z * close > 0.0) {
            float hair = (1.0 - smoothstep(0.008, 0.022 + fp, f.b)) * smoothstep(0.38, 0.55, e.a + 0.3 * (e.b - 0.5)), worn = smoothstep(0.42, 0.6, e.a + (e.r - 0.5) * 0.4);
            vec4 flake = textureLod(uDigCut, near * 2.7 + 0.31, log2(max(foot * 2.7 * 512.0, 1.0)));
            float struck = smoothstep(0.34, 0.54, e.a + 0.5 * (f.a - 0.48));
            cliff *= 1.0 + vDigKind.z * close * mix(0.35, 1.0, posts) * struck * facing * ((flake.a - 0.55) * 1.0 - 0.26 * (1.0 - smoothstep(0.01, 0.04 + fp * 2.7, flake.b)) + 0.1 * crackLip(flake.b - 0.03, fp * 2.7));
            cliff *= 1.0 + vDigKind.z * close * posts * ((f.a - 0.48) * 1.3 * smoothstep(0.02, 0.1, f.b) * (0.35 + 0.65 * worn) - 0.55 * hair + (min(grain, 0.49) - 0.46) * 2.4 + (crumb.b - 0.5) * 0.3);
          }
          if (vDigKind.y * w.y > 0.01) {
            float dip = vDigW.x * 0.8 + vDigW.z * 0.6, run = vDigW.z * 0.8 - vDigW.x * 0.6;
            float jog = digHash(floor(run * 1.3 + 0.6 * sin(dip * 2.1) + (e.a - 0.4) * 0.25) + 17.0);
            float lie = dip * 2.1 + 0.9 * sin(run * 1.3 + 0.8 * sin(dip * 0.9)) + 0.5 * sin(dip * 1.9 + run * 0.7) + 0.6 * jog + 0.75 * abs(fract(dip * 0.8 + run * 0.9) - 0.5) + 0.6 * abs(fract(run * 1.9 - dip * 0.5) - 0.5) + (e.a - 0.4) * 0.3 + (min(f.b, 0.2) - 0.16) * 0.22 * close;
            float up = fract(lie), tread = floor(lie), lw = clamp(spread * 4.0, 0.03, 0.5), sheet = run * (0.7 + 0.8 * digHash(tread + 29.0)) + digHash(tread + 3.0) * 7.0 + 0.25 * sin(dip * 3.7) + (e.a - 0.4) * 0.25, side = fract(sheet);
            float h = digHash(tread * 5.0 + floor(sheet) * 11.0 + 41.0), high = 0.3 + 0.7 * digHash(tread * 3.0 + floor(sheet) * 7.0 + 5.0);
            float ply = vDigKind.y * w.y * (1.0 - smoothstep(0.25, 0.5, lw));
            cliff *= 1.0 + ply * (h * 0.6 - 0.3 + 0.45 * high * smoothstep(0.0, lw, up) * (1.0 - smoothstep(lw, lw + 0.12, up)) - 0.6 * high * smoothstep(0.7, 1.0 - lw * 0.5, up) * (1.0 - smoothstep(1.0 - lw, 1.0, up)));
            cliff *= 1.0 - ply * 0.5 * high * (1.0 - smoothstep(0.0, 0.02 + lw * 0.5, min(side, 1.0 - side)));
            cliff *= 1.0 + ply * close * ((f.a - 0.48) * 0.55 - 0.45 * (1.0 - smoothstep(0.008, 0.022 + fp, f.b)) * smoothstep(0.36, 0.5, e.a) + (crumb.b - 0.5) * 0.5);
            cut += vec3(0.8, 0.0, 0.6) * (h - 0.5) * 0.7 * ply * seen;
          }
          if (vDigKind.x * close > 0.0) {
            vec4 fleck = textureLod(uDigSoil, near * 9.0, log2(max(foot * 9.0 * float(textureSize(uDigSoil, 0).x), 1.0)));
            cliff *= 1.0 + vDigKind.x * close * (0.45 * smoothstep(0.5, 0.62, fleck.r) - 0.45 * smoothstep(0.52, 0.66, fleck.a) + (fleck.b - 0.5) * 0.7);
          }
          float reach = vDigKind.z * (1.0 - smoothstep(0.01, 0.03, spread));
          cliff *= 1.0 + reach * posts * (slab - 0.6) * 0.6;
          cliff *= mix(1.0, clamp(pow(max(dot(cliff, vec3(0.34)), 0.05) / 0.62, mix(0.4, -0.25, posts * upright)), 0.72, 1.22), reach);
          cliff *= 1.0 + 0.45 * vDigKind.y + 0.8 * vDigKind.z;
          cliff *= 1.0 + dot(cut, vec3(0.25, 0.75, 0.6 * w.y));
          cliff *= mix(vec3(1.0), mix(vec3(0.2, 0.17, 0.27), vec3(0.45, 0.41, 0.52), smoothstep(gape * 0.3, gape + 0.001, cleft)), crack * torn * (0.35 + 0.65 * wide));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.145, 0.108, 0.08), stone * (1.0 - rock));
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, mix(0.5, 0.7, rock));
        diffuseColor.rgb = (diffuseColor.rgb + vec3(0.035, 0.032, 0.05) * rock) * mix(earth, cliff, rock);
        float rich = mix(vDigVein.w, max(vDigKind.w, 0.0), itself) * rock;
        if (rich > 0.02) {
          float flow = dot(vDigW, vec3(0.9, 1.5, 0.7)) + 0.55 * sin(dot(vDigW, vec3(1.7, -1.3, 2.1))) + 0.2 * sin(dot(vDigW, vec3(-4.1, 3.3, 4.7))) + (e.a - 0.4) * 0.5;
          float cross1 = dot(vDigW, vec3(-1.3, 0.8, 1.6)) + 0.4 * sin(dot(vDigW, vec3(2.3, 2.9, -1.9))) + (e.a - 0.4) * 0.6;
          float swell = 0.5 + 0.5 * sin(dot(vDigW, vec3(3.1, -2.3, 2.7)) + 2.0 * sin(cross1 * 2.0)), ragged = (slab - 0.5) * 0.1 + ((f.a - 0.48) * 0.22 + (grain - 0.47) * 0.3) * close;
          float d1 = abs(fract(flow * 1.15) - 0.5) + ragged, d2 = abs(fract(cross1 * 1.3) - 0.5) + ragged, vp = clamp(spread * 1.6, 0.025, 0.2);
          float w1 = (0.04 + 0.12 * smoothstep(0.2, 0.95, swell) + 0.1 * itself * vDigKind.w) * smoothstep(0.1, 0.75, rich), w2 = (0.085 * smoothstep(0.35, 1.0, 1.0 - swell) - 0.01) * smoothstep(0.35, 0.9, rich);
          float ore = max(1.0 - smoothstep(w1 - vp, w1 + vp, d1), 1.0 - smoothstep(w2 - vp, w2 + vp, d2)) * smoothstep(0.05, 0.25, rich);
          float near1 = 1.0 - smoothstep(w1, w1 + 0.2, d1);
          ore = max(ore * (0.72 + 0.28 * smoothstep(0.3, 0.5, f.a)), near1 * close * smoothstep(0.6, 0.68, grain) * smoothstep(0.2, 0.5, rich) * 0.8);
          float shade = max(1.0 - smoothstep(w1, w1 + 0.07, d1), 1.0 - smoothstep(w2, w2 + 0.05, d2)) * smoothstep(0.1, 0.4, rich);
          vec3 metal = vDigVein.rgb / max(vDigVein.w, 0.001);
          float body = clamp(dot(diffuseColor.rgb, vec3(0.34)) / max(dot(vDigOwn, vec3(0.34)), 0.02), 0.25, 1.7);
          float facet = body * (0.62 + 0.3 * smoothstep(0.35, 0.65, mix(slab, f.a + 0.06, close)) + (crumb.b - 0.5) * 0.7 * close);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + mix(0.6, -0.4, smoothstep(0.08, 0.16, dot(metal, vec3(0.34)))) * shade), mix(vec3(dot(metal, vec3(0.34))), metal, 0.82) * facet, ore * 0.93);
          digMetal = (metal * 0.7 + 0.3) * ore * facet;
        }
        if (vDigKind.w < -0.5) {
          float pocket = smoothstep(0.3, 0.7, itself + (slab - 0.5) * 0.35 + (f.a - 0.48) * 0.5 * close) * rock;
          float druse = pocket * smoothstep(0.5, 0.66, mix(slab, crumb.b * 0.6 + f.a * 0.45, close));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vDigVein.rgb * 0.05 + 0.3, pocket), vDigVein.rgb * (0.08 + 0.22 * slab), druse * 0.15);
          digMetal = vDigVein.rgb * druse * 0.6;
        }
        vec2 b = (e.gb - 0.5) * 2.0 * mix(0.6 - stone * 0.45, 0.16, rock)
          + (crumb.gb - 0.5) * close * mix(1.2 * (1.0 - stone), 0.12, rock);
        b += tilt * rock;
        digBump = vec3(0.0, b.y, b.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(b.x, b.y, 0.0) * w.z + cut;
        if (vDigKind.w > 2.5) {
          float ring = sin(vDigW.y * 23.0 + 1.6 * sin(vDigW.y * 7.3 + vDigW.x * 5.0) + e.a * 5.0), run = sin(atan(vDigN.z, vDigN.x) * 4.0 + sin(vDigW.y * 1.7) + (e.a - 0.4) * 5.0);
          diffuseColor.rgb = vDigOwn * (0.95 + 0.07 * ring + 0.06 * run + (e.a - 0.4) * 0.6 + (f.a - 0.48) * 0.3 * close) * mix(vec3(0.84, 0.8, 0.96), vec3(1.08, 1.03, 0.96), smoothstep(-0.8, 0.8, run + e.a - 0.4));
          digBump = vec3(0.0);
          digMetal = vDigVein.rgb * (0.35 + 0.65 * vDigVein.w);
        } else if (vDigKind.w > 1.5) {
          vec3 see = normalize(cameraPosition - vDigW);
          float edge = 1.0 - abs(dot(see, vDigN));
          diffuseColor.rgb = vDigOwn * max(0.3 + 0.95 * vDigVein.w + k.r * 0.4 + ((f.a - 0.48) * 0.8 + (crumb.b - 0.5) * 0.7) * close, 0.18) + (vDigVein.rgb * 0.45 + 0.03) * edge * edge * edge;
          digBump = vec3(0.0);
          digMetal = vDigVein.rgb * 0.9 + 0.35;
        }
      }`)
      .replace("#include <emissivemap_fragment>", weathered("vDig.y"))
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal += (viewMatrix * vec4(digBump, 0.0)).xyz * 0.9;\nnormal = dot(normal, normal) > 0.0001 ? normalize(normal) : vec3(0.0, 0.0, 1.0);")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      {
        float sky = max(vDig.y, 0.0);
        reflectedLight.directDiffuse *= smoothstep(0.35, 1.0, sky);
        reflectedLight.indirectDiffuse *= (0.05 + 0.95 * pow(sky, 1.4)) * mix(vec3(0.94, 0.96, 1.2), vec3(1.0), sky);
        vec3 toLamp = uDigLamp.xyz - vDigW;
        float far = length(toLamp);
        vec3 nw = vDigN + digBump * 0.9;
        nw /= max(length(nw), 0.001);
        float carried = uDigLamp.w * (1.0 - sky * uDigDay * 0.75) * (0.35 + 0.65 * max(0.0, dot(nw, toLamp / max(far, 0.01)))) * pow(max(0.0, 1.0 - far / (vDigKind.w > 2.5 ? 13.0 : 11.0)), 2.0);
        vec3 lit = vec3(0.045, 0.038, 0.075) * (1.0 - sky) + uDigWarm * (carried + vec3(1.0, 0.8, 0.59) * vDig.z * vDig.z);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lit;
        if (digMetal.r + digMetal.g + digMetal.b > 0.0) {
          vec3 half1 = normalize(toLamp / max(far, 0.01) + normalize(cameraPosition - vDigW));
          reflectedLight.indirectDiffuse += digMetal * uDigWarm * vec3(1.0, 1.1, 1.29) * carried * pow(max(0.0, dot(nw, half1)), 14.0) * 0.8;
        }
      }`)
      .replace("#include <fog_fragment>", "vec3 digClear = gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb = mix(digClear, gl_FragColor.rgb, smoothstep(0.0, 0.5, vDig.y));");
  };
  mat.customProgramCacheKey = () => "dug-ground-116";
  return mat;
}

type Rect = [x0: number, y0: number, x1: number, y1: number];
export type Sight = {
  /** Where on the screen daylight comes in, in clip space, or null where every line of sight ends in rock. */
  mouth: Rect | null;
  /** The open blocks in sight, as a box, and the pieces whose skin lines them. */
  from: [number, number, number];
  to: [number, number, number];
  pieces: Set<string>;
};
/** More open blocks in sight than this is not worth working out. */
const SIGHT_MOST = 4000;
/** Worn edges let a line of sight pass this far outside the blocks. */
const WORN = 0.8;
/** In front of the eye by at least this. */
const NEAR = 0.001;
/**
 * What an eye below ground can see, or null where that cannot be told. Sight is followed from block to open block, the
 * part of the screen each is seen through narrowing at every face. A straight line never turns back, so the blocks are
 * taken in order of their distance and each is done with before the next ones ask for it.
 */
export function sightFrom(f: DigField, eye: { x: number; y: number; z: number }, clip: THREE.Matrix4): Sight | null {
  const o = [Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)], at = [eye.x, eye.y, eye.z], m = clip.elements;
  if (!f.below(eye.x, eye.y, eye.z) || f.solid(o[0], o[1], o[2])) return null;
  const s: Sight = { mouth: null, from: [o[0], o[1], o[2]], to: [o[0] + 1, o[1] + 1, o[2] + 1], pieces: new Set() };
  let ring = new Map<number, { c: number[]; r: Rect }>([[cellKey(o[0], o[1], o[2]), { c: o, r: [-1, -1, 1, 1] }]]), seen = 0;
  const p = [0, 0, 0];
  while (ring.size) {
    const next: typeof ring = new Map();
    for (const { c, r } of ring.values()) {
      if (++seen > SIGHT_MOST) return null;
      for (let a = 0; a < 3; a++) { s.from[a] = Math.min(s.from[a], c[a]); s.to[a] = Math.max(s.to[a], c[a] + 1); }
      // only a block at the edge of its piece can have its walls in another
      if (c === o || c.some((v) => ((v + 1) & (PIECE - 1)) < 2)) for (let n = 0; n < 8; n++) s.pieces.add(pid(pieceOf([c[0] + (n & 1 ? 1 : -1), c[1] + (n & 2 ? 1 : -1), c[2] + (n & 4 ? 1 : -1)])));
      // and stone may hang or stand in it whose root is in the piece above or below
      for (const d of [-HANG_BLOCKS, HANG_BLOCKS]) if (Math.floor((c[1] + d) / PIECE) !== Math.floor(c[1] / PIECE)) s.pieces.add(pid(pieceOf([c[0], c[1] + d, c[2]])));
      for (let a = 0; a < 3; a++) for (const way of [-1, 1]) {
        if ((c[a] - o[a]) * way < 0) continue;
        const to = [c[0], c[1], c[2]];
        to[a] += way;
        // the grid of keys ends well outside the land
        if (to[1] < -63) continue;
        // the top block at a rim is only partly ground: over a pit's edge one looks out across its grass
        const rim = f.solid(to[0], to[1], to[2]);
        if (rim && (a === 1 || f.change(to[0], to[1], to[2]) !== undefined || f.depth(to[0], to[1], to[2]) >= 1)) continue;
        const b = (a + 1) % 3, d = (a + 2) % 3;
        // the face as the screen has it, cut off where it passes the eye
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, bx = 0, by = 0, bw = 0;
        for (let n = 0; n < 5; n++) {
          p[a] = c[a] + (way > 0 ? 1 : 0);
          p[b] = c[b] + (n === 1 || n === 2 ? 1 + WORN : -WORN);
          p[d] = c[d] + (n === 2 || n === 3 ? 1 + WORN : -WORN);
          const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
          const add = (u: number, v: number) => { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); };
          if (n && (w < NEAR) !== (bw < NEAR)) { const t = (NEAR - bw) / (w - bw); add((bx + (x - bx) * t) / NEAR, (by + (y - by) * t) / NEAR); }
          if (w >= NEAR) add(x / w, y / w);
          bx = x; by = y; bw = w;
        }
        // a face the eye is all but touching fills the screen, whichever way it looks
        const close = c === o && Math.abs(c[a] + (way > 0 ? 1 : 0) - at[a]) < 0.1;
        const q: Rect = close ? [r[0], r[1], r[2], r[3]] : [Math.max(r[0], x0), Math.max(r[1], y0), Math.min(r[2], x1), Math.min(r[3], y1)];
        if (q[0] >= q[2] || q[1] >= q[3]) continue;
        const join = (t: Rect) => { t[0] = Math.min(t[0], q[0]); t[1] = Math.min(t[1], q[1]); t[2] = Math.max(t[2], q[2]); t[3] = Math.max(t[3], q[3]); };
        if (rim || f.depth(to[0], to[1], to[2]) <= 0) { if (s.mouth) join(s.mouth); else s.mouth = q; continue; }
        const k = cellKey(to[0], to[1], to[2]), had = next.get(k);
        if (had) join(had.r); else next.set(k, { c: to, r: q });
      }
    }
    ring = next;
  }
  return s;
}

/** A lump of ore knocked out of the rock: it tumbles, lies a moment, and is gathered in. */
type Loose = { from: string; at: THREE.Vector3; way: THREE.Vector3; axis: THREE.Vector3; turn: number; spin: number; age: number; rest: number; size: number; color: number; lit: Lit; /** not taken up: it goes where it lies */ stays?: boolean };
const SPOT = new THREE.Vector3(), SIZE = new THREE.Vector3(), POSE = new THREE.Matrix4(), TURN = new THREE.Quaternion(), TINT = new THREE.Color(), VIEW = new THREE.Frustum(), BALL = new THREE.Sphere();
/** Ore still in the ground is duller than what a pick has just laid open: rock clings to it, to some pieces more than to others. */
const CRUST = new THREE.Color(0x6a6157), raw = (m: Matter, crust: number, key: number) => TINT.set(MATTER[m].color).lerp(CRUST, key < 0.35 ? crust + 0.4 : crust);
/** How many pieces of loose ore lie together in the grass. */
const STREWN = 6;
const LUMPS = 5, MOST_LOOSE = 30, GATHER = 0.34;

/**
 * Pieces of ore are broken rock with the metal running through it in soft streaks, which far off melt into one dull tone.
 * The rock between is a plain warm brown whatever the ore, so coal is seen by it too, and a facet turned to the light has a
 * cool sheen, black coal most of all. Sun, sky, the miner's lamp and hung lamps come to them as to the wall they stand in,
 * but in half shade they keep more of the sky, to be found by; where no light comes they are as dark as the rock.
 */
function lumpMaterial(lamp: { value: THREE.Vector4 }, day: { value: number }, warm: { value: THREE.Vector3 }) {
  const mat = new THREE.MeshLambertMaterial();
  mat.name = "dug-ore";
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDigLamp: lamp, uDigDay: day, uDigWarm: warm });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 lit; varying vec2 vLit; varying vec3 vLump; varying vec3 vLumpW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvLit = lit;\nvLump = position * 26.0;\nvLumpW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 uDigLamp; uniform float uDigDay; uniform vec3 uDigWarm; varying vec2 vLit; varying vec3 vLump; varying vec3 vLumpW;")
      .replace("#include <color_fragment>", `#include <color_fragment>
      float run = sin(vLump.x + 1.9 * sin(vLump.y * 0.8 + 0.6) + 1.4 * sin(vLump.z * 0.9)) + 0.35 * sin(vLump.z * 3.1 + vLump.y * 2.3), wide = fwidth(run);
      vec3 host = vec3(1.3, 0.9, 0.66) * clamp(dot(diffuseColor.rgb, vec3(0.17)), 0.06, 0.15);
      diffuseColor.rgb = mix(host, diffuseColor.rgb, mix(smoothstep(-0.55 - wide, 0.45 + wide, run), 0.5, smoothstep(0.8, 2.5, wide)));`)
      .replace("#include <emissivemap_fragment>", weathered("vLit.x"))
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      reflectedLight.directDiffuse *= smoothstep(0.35, 1.0, vLit.x);
      reflectedLight.indirectDiffuse *= 0.05 + (0.2 + 0.75 * pow(vLit.x, 1.4)) * smoothstep(0.0, 0.35, vLit.x);
      vec3 toLamp = (viewMatrix * vec4(uDigLamp.xyz - vLumpW, 0.0)).xyz;
      float far = length(toLamp), carried = uDigLamp.w * (1.0 - vLit.x * uDigDay * 0.75) * (0.35 + 0.65 * max(0.0, dot(normal, toLamp / max(far, 0.01)))) * pow(max(0.0, 1.0 - far / 11.0), 2.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * (vec3(0.045, 0.038, 0.075) * (1.0 - vLit.x) + uDigWarm * (carried + vec3(1.0, 0.8, 0.59) * vLit.y * vLit.y));
      vec3 falls = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.02));
      reflectedLight.indirectDiffuse += falls * vec3(0.09, 0.1, 0.14) * pow(max(0.0, dot(normal, normalize(normalize(vViewPosition) + vec3(0.3, 0.8, 0.1)))), 10.0);`);
  };
  return mat;
}

type Slot = { at: Piece; rock?: THREE.Mesh; lawn?: THREE.Mesh; built?: Pick<Built, "ore" | "bare">; changed: boolean;
  /** How much of the rock there is to draw for someone up on the grass: stone in the dark is for those below. */
  above?: number };
const pid = ([a, b, c]: Piece) => a + "," + b + "," + c;

export class DigView {
  readonly group = new THREE.Group();
  /** xyz and strength of the light the player carries. */
  readonly lamp = { value: new THREE.Vector4(0, 0, 0, 0) };
  /** 1 while the sun outshines a lamp in any open hole, 0 at night. */
  readonly day = { value: 1 };
  /** Colour and strength of lamplight on rock. */
  readonly warm = { value: LAMPLIGHT.clone() };
  readonly rockMaterial = digMaterial(this.lamp, this.day, this.warm);
  private slots = new Map<string, Slot>();
  private queue = new Map<string, Piece>();
  /** Pieces too far off to be drawn: neither built nor kept, only remembered, until somebody comes near them again. */
  private readonly parked = new Map<string, Piece>();
  /** 2 m squares the digging has opened, and those whose terrain is hidden just now. */
  private open = new Map<string, readonly [number, number]>();
  private hidden = new Set<string>();
  private lumps: THREE.InstancedMesh | null = null;
  private lumpsStale = false;
  private readonly lumpMaterial = lumpMaterial(this.lamp, this.day, this.warm);
  private loose: Loose[] = [];
  private looseMesh: THREE.InstancedMesh | null = null;
  private clock = 0;
  private readonly miner = new THREE.Vector3();
  rebuildMs = 0;
  private readonly field: DigField;
  private readonly opts: { lawnMaterial: THREE.Material; lawnAt: (x: number, z: number) => Lawn; hide: (a: number, b: number, gone: boolean) => void; lump: THREE.BufferGeometry; maxLumps: number; coarse?: boolean };

  /** The scene whose drawing this has a say in, and what was asked of it before. */
  private scene: { of: THREE.Scene; before: THREE.Scene["onBeforeRender"]; after: THREE.Scene["onAfterRender"]; mine: THREE.Scene["onBeforeRender"] } | null = null;
  private readonly unseen: { o: THREE.Object3D; mask: number }[] = [];
  private readonly bounds = new WeakMap<THREE.Object3D, { of: THREE.BufferGeometry; version: number; count: number; box: THREE.Box3 }>();
  private readonly clip = new THREE.Matrix4();
  private readonly crop = new THREE.Matrix4();
  private readonly mouth = new THREE.Frustum();
  private readonly eye = new THREE.Vector3();
  private readonly room = new THREE.Box3();
  private readonly box = new THREE.Box3();

  constructor(field: DigField, opts: DigView["opts"]) {
    this.field = field;
    this.opts = opts;
    this.group.name = "dug-ground";
    this.group.visible = false;
  }
  /** The model of exposed ore, once it has loaded. */
  setLump(g: THREE.BufferGeometry) {
    this.opts.lump.dispose();
    this.opts.lump = g;
    for (const m of [this.lumps, this.looseMesh]) if (m) {
      const old = m.geometry;
      m.geometry = g.clone().setAttribute("lit", old.getAttribute("lit"));
      old.dispose();
    }
  }
  /** Up to `most` pieces of ore drawn in one go, each in its own light. While none of them is in view the draw is left out. */
  private pieces(name: string, most: number) {
    const m = new THREE.InstancedMesh(this.opts.lump.clone().setAttribute("lit", new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2)), this.lumpMaterial, most);
    m.name = name;
    // they lie all round the player: one ball about the lot would nearly always be in view
    m.frustumCulled = false;
    let all = 0;
    m.onBeforeRender = (_renderer, _scene, camera) => {
      all = m.count;
      VIEW.setFromProjectionMatrix(POSE.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      let n = 0;
      while (n < all && !VIEW.intersectsSphere(BALL.set(SPOT.fromArray(m.instanceMatrix.array, n * 16 + 12), 1))) n++;
      if (n === all) m.count = 0;
    };
    m.onAfterRender = () => { m.count = all; };
    this.group.add(m);
    return m;
  }
  get pending() { return this.queue.size; }
  private signs: readonly Sign[] = [];
  /** Loose ore to lay in the grass, over the veins it came from. */
  strew(signs: readonly Sign[]) {
    if (!signs.length && !this.signs.length) return;
    this.signs = signs;
    this.lumpsStale = this.group.visible = true;
  }
  stats() {
    let triangles = 0, meshes = 0;
    for (const s of this.slots.values()) for (const m of [s.rock, s.lawn]) if (m) { meshes++; triangles += m.geometry.index!.count / 3; }
    return { meshes, triangles, lumps: this.lumps?.count ?? 0, rebuildMs: this.rebuildMs, pending: this.queue.size };
  }

  /** Marks what one changed block alters. Light carries further than shape, so its pieces follow behind. */
  touch(c: Cell) {
    const f = this.field, a0 = Math.floor(c[0] / 2), b0 = Math.floor(c[2] / 2);
    for (let a = a0 - 1; a <= a0 + 1; a++) for (let b = b0 - 1; b <= b0 + 1; b++) this.square(a, b);
    this.spill(c);
    const first = new Map<string, Piece>();
    for (const r of [3, LIGHT_REACH]) for (const i of [-r, 0, r]) for (const j of [-r, 0, r]) for (const l of [-r, 0, r]) {
      const p = pieceOf([c[0] + i, c[1] + j, c[2] + l]), id = pid(p);
      if (r === 3 || this.slots.has(id)) first.set(id, p);
    }
    for (const id of first.keys()) this.parked.delete(id);
    // nearest first: the block just struck should never wait on a far piece
    this.queue = new Map([...first, ...[...this.queue].filter(([id]) => !first.has(id))]);
    this.group.visible = true;
  }
  refresh() {
    this.reset();
    const seen = new Set<string>();
    for (const [k] of this.field.cells()) {
      const c = this.field.cellOf(k), id = c.map((v) => Math.floor(v / 2)).join();
      if (seen.has(id)) continue;
      seen.add(id);
      this.touch(c);
    }
    // two blocks share a square of touches; make sure the odd one out still hides its grass
    for (const [k] of this.field.cells()) { const [i, , l] = this.field.cellOf(k); this.square(Math.floor(i / 2), Math.floor(l / 2)); }
  }
  /** Is this block not yet paid for? Its lumps lie where they fell until it is. */
  held: (cell: string) => boolean = () => false;
  /** There was no room for what this block gave: its lumps stay and make way for the heap that lies there instead. */
  leave(c: Cell) {
    const from = c.join();
    for (const o of this.loose) if (o.from === from) o.stays = true;
  }
  /** Ore struck out of the rock falls from it as lumps. A block that is put back takes its lumps with it. */
  private spill(c: Cell) {
    const from = c.join();
    if (this.field.change(...c) !== 0) { this.loose = this.loose.filter((o) => o.from !== from); return; }
    let ore: { m: Matter; lit: Lit } | undefined;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const l of [-1, 0, 1]) {
      const bare = this.slots.get(pid(pieceOf([c[0] + i, c[1] + j, c[2] + l])))?.built?.bare;
      ore = bare?.get(from) ?? ore;
      bare?.delete(from);
    }
    if (!ore) return;
    const dx = this.miner.x - c[0] - 0.5, dz = this.miner.z - c[2] - 0.5, far = Math.hypot(dx, dz) || 1;
    for (let n = 0; n < LUMPS; n++) {
      const h = (k: number) => hash3(c[0] * 7 + n, c[1] * 5 + k, c[2] * 3, 311);
      // out toward whoever struck it, and a little to either side
      const side = (n / (LUMPS - 1) - 0.5) * 2, out = 0.9 + h(1) * 0.8;
      this.loose.push({ from, at: new THREE.Vector3(c[0] + 0.3 + h(2) * 0.4, c[1] + 0.35 + h(3) * 0.4, c[2] + 0.3 + h(4) * 0.4),
        way: new THREE.Vector3(dx / far * out - dz / far * side, 1.2 + h(5) * 1.3, dz / far * out + dx / far * side),
        axis: new THREE.Vector3(h(6) - 0.5, h(7) - 0.5, h(8) - 0.5).normalize(), turn: h(9) * 6, spin: 5 + h(10) * 8, age: 0, rest: 0.75 + n * 0.07, size: 0.42 + h(11) * 0.26, color: MATTER[ore.m].color, lit: ore.lit });
    }
    if (this.loose.length > MOST_LOOSE) this.loose.splice(0, this.loose.length - MOST_LOOSE);
  }
  private tumble() {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - this.clock), f = this.field;
    this.clock = now;
    if (!this.loose.length) { if (this.looseMesh) this.looseMesh.visible = false; return; }
    const mesh = this.looseMesh ??= this.pieces("dug-loose", MOST_LOOSE), lit = mesh.geometry.getAttribute("lit");
    let n = 0;
    for (const o of this.loose) {
      o.age += dt;
      if (o.age > o.rest && this.held(o.from)) o.rest = o.age;
      const t = (o.age - o.rest) / GATHER, r = o.size * 0.2;
      if (t >= 1) continue;
      if (t < 0) for (let left = dt; left > 0; left -= 0.02) {
        const h = Math.min(left, 0.02), { at, way } = o;
        way.y -= 11 * h;
        for (const k of ["x", "z"] as const) {
          const was = at[k];
          at[k] += way[k] * h;
          const edge = at[k] + Math.sign(way[k]) * r;
          if (f.solid(Math.floor(k === "x" ? edge : at.x), Math.floor(at.y), Math.floor(k === "z" ? edge : at.z))) { at[k] = was; way[k] *= -0.3; }
        }
        at.y += way.y * h;
        const ground = f.floor(at.x, at.y, at.z) + r;
        if (at.y < ground) { at.y = ground; way.y = way.y < -1 ? way.y * -0.35 : 0; way.x *= 0.6; way.z *= 0.6; o.spin *= 0.6; }
        else if (way.y > 0 && f.solid(Math.floor(at.x), Math.floor(at.y + r), Math.floor(at.z))) way.y = 0;
        o.turn += o.spin * h;
      }
      const pull = Math.max(0, t) ** 2;
      SPOT.copy(this.miner).setY(this.miner.y + 0.95).sub(o.at).multiplyScalar(o.stays ? 0 : pull).add(o.at);
      mesh.setMatrixAt(n, POSE.compose(SPOT, TURN.setFromAxisAngle(o.axis, o.turn + (o.stays ? 0 : pull * 4)), SIZE.setScalar(o.size * (1 - pull * (o.stays ? 1 : 0.6)))));
      mesh.setColorAt(n, TINT.set(o.color));
      lit.setXY(n, ...o.lit);
      this.loose[n++] = o;
    }
    this.loose.length = n;
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = lit.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  private square(a: number, b: number) {
    const key = a + "," + b;
    if (squareOpen(this.field, a, b)) {
      this.open.set(key, [a, b]);
      // on a hillside the grass of an opened square can lie in a piece well above what was dug
      for (let n = 0; n < 12; n++) {
        const i = a * 2 + (n & 1), l = b * 2 + ((n >> 1) & 1), p = pieceOf([i, Math.floor(this.field.height(i + 0.5, l + 0.5) - 0.5) + (n >> 2) - 1, l]), id = pid(p);
        if (!this.slots.has(id) && !this.queue.has(id) && !this.parked.has(id)) this.queue.set(id, p);
      }
    } else {
      this.open.delete(key);
      if (this.hidden.delete(key)) this.opts.hide(a, b, false);
    }
  }
  /** Hides terrain only where the skin that replaces it is built and near enough to be drawn. */
  private settle(far: (i: number, l: number) => boolean) {
    const waiting = new Set([...this.queue.values()].map(([i, , l]) => i + "," + l));
    for (const [key, [a, b]] of this.open) {
      const i = Math.floor(a * 2 / PIECE), l = Math.floor(b * 2 / PIECE), away = far(i, l);
      if (away ? this.hidden.delete(key) : !waiting.has(i + "," + l) && !this.hidden.has(key) && !!this.hidden.add(key)) this.opts.hide(a, b, !away);
    }
  }
  /** Drops everything drawn and gives the grass back. */
  reset() {
    for (const s of this.slots.values()) this.free(s);
    this.slots.clear();
    this.queue.clear();
    this.parked.clear();
    this.open.clear();
    this.hidden.clear();
    this.opts.hide(NaN, NaN, false);
    if (this.lumps) this.lumps.count = 0;
    this.signs = [];
    this.lumpsStale = true;
    this.loose.length = 0;
    if (this.looseMesh) this.looseMesh.visible = false;
    this.group.visible = false;
  }
  private free(s: Slot) {
    for (const m of [s.rock, s.lawn]) if (m) { m.removeFromParent(); m.geometry.dispose(); }
    s.rock = s.lawn = undefined;
  }

  /** Lets a piece go that is too far off to be seen. */
  private drop(id: string, p: Piece) {
    const s = this.slots.get(id);
    if (s) { this.free(s); this.slots.delete(id); this.lumpsStale = true; }
    // an old hollow is asked for again when somebody below sees it; what was dug has to be there for those above
    if (!s || s.changed) this.parked.set(id, p);
  }

  private build(p: Piece) {
    const id = pid(p), slot: Slot = this.slots.get(id) ?? { at: p, changed: false };
    this.free(slot);
    const b = buildPiece(this.field, p, this.opts.lawnAt, !this.opts.coarse);
    slot.built = { ore: b.ore, bare: b.bare };
    slot.changed = this.field.near((p[0] + 0.5) * PIECE, (p[2] + 0.5) * PIECE, PIECE / 2 + 2);
    this.slots.set(id, slot);
    const mesh = (g: { position: number[]; normal: number[]; color: number[]; index: number[] }, extra: [string, number[], number][], mat: THREE.Material) => {
      if (!g.index.length) return undefined;
      const geo = new THREE.BufferGeometry();
      for (const [name, list, size] of [["position", g.position, 3], ["normal", g.normal, 3], ["color", g.color, 3], ...extra] as [string, number[], number][])
        geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      geo.setIndex(g.index);
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      m.name = "dug-" + id;
      tag(m, "terrain");
      this.group.add(m);
      return m;
    };
    // crystals and dripstone join the rock they stand on: one mesh, so they cost no draw of their own
    const first = b.rock.position.length / 3, then = first + b.gem.position.length / 3, all = <K extends keyof Skin>(k: K) => b.rock[k].concat(b.gem[k], b.drip[k]);
    const rock = b.gem.index.length + b.drip.index.length ? { position: all("position"), normal: all("normal"), color: all("color"), own: all("own"), dig: all("dig"), at: all("at"), kind: all("kind"), vein: all("vein"), index: b.rock.index.concat(b.gem.index.map((i) => i + first), b.drip.index.map((i) => i + then)) } : b.rock;
    slot.rock = mesh(rock, [["dig", rock.dig, 4], ["own", rock.own, 3], ["at", rock.at, 3], ["kind", rock.kind, 4], ["vein", rock.vein, 4]], this.rockMaterial);
    slot.above = b.drip.dig.some((v, n) => (n % 4 === 1 || n % 4 === 2) && v > 0) ? Infinity : rock.index.length - b.drip.index.length;
    slot.lawn = mesh(b.lawn, [["splat", b.lawn.splat, 3]], this.opts.lawnMaterial);
    this.lumpsStale = true;
  }

  /** One frame's work: at most `most` pieces, plus the hollows around a player who is underground. */
  update(x: number, y: number, z: number, most = 2, reach = 96) {
    if (!this.field.size && !this.slots.size) { if (this.lumpsStale) this.setLumps(x, y, z); return; }
    this.watch();
    this.miner.set(x, y, z);
    this.tumble();
    const under = this.field.below(x, y, z);
    if (under && this.queue.size < 2) {
      const [a, b, c] = pieceOf([Math.floor(x), Math.floor(y), Math.floor(z)]);
      seek: for (const r of [0, 1]) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let l = -r; l <= r; l++) {
        const p: Piece = [a + i, b + j, c + l], id = pid(p);
        if (!this.slots.has(id) && !this.queue.has(id)) { this.queue.set(id, p); if (this.queue.size >= 2) break seek; }
      }
    }
    const far = (i: number, l: number, by = 0) => Math.hypot((i + 0.5) * PIECE - x, (l + 0.5) * PIECE - z) > reach + by;
    for (const [id, p] of this.parked) if (!far(p[0], p[2]) && this.parked.delete(id)) this.queue.set(id, p);
    const start = performance.now();
    let done = 0;
    for (const [id, p] of this.queue) {
      if (done >= most) break;
      this.queue.delete(id);
      if (far(p[0], p[2])) { this.drop(id, p); continue; }
      this.build(p);
      done++;
    }
    if (done) this.rebuildMs = performance.now() - start;
    for (const [id, s] of this.slots) {
      const [i, , l] = s.at, near = !far(i, l);
      // a piece's width past where it is last drawn, so that nobody walking to and fro has it built each time
      if (far(i, l, PIECE)) { this.drop(id, s.at); continue; }
      if (s.rock) { s.rock.visible = near && (under || s.changed); s.rock.geometry.setDrawRange(0, under ? Infinity : s.above ?? Infinity); }
      if (s.lawn) s.lawn.visible = near;
    }
    this.settle(far);
    if (this.lumpsStale && !this.queue.size) this.setLumps(x, y, z);
  }

  /** Asks to be told of every drawing of the scene: only then is it known where the camera ended up. */
  private watch() {
    let top: THREE.Object3D = this.group;
    while (top.parent) top = top.parent;
    const of = top as THREE.Scene;
    if (this.scene || !of.isScene) return;
    const before = of.onBeforeRender, after = of.onAfterRender;
    const mine: typeof before = (...a) => { before.apply(of, a); this.hideUnseen(a[0], a[2]); };
    of.onBeforeRender = mine;
    of.onAfterRender = (...a) => { this.showAll(); after.apply(of, a); };
    this.scene = { of, before, after, mine };
  }
  /** Puts back what was left out. What someone else decided about a thing while it was being drawn (far-small.ts) stands. */
  private showAll() {
    for (const { o, mask } of this.unseen) if (o.layers.mask === 0) o.layers.mask = mask;
    this.unseen.length = 0;
  }
  /**
   * Down a hole, everything on the surface is behind rock. For this one drawing, leaves out whatever is neither in the
   * open blocks in sight nor to be seen through the way out. Nobody else's `visible` is touched.
   */
  private hideUnseen(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    this.showAll();
    if (!this.field.size) return;
    // in another zone the whole of this land is put away
    for (let o: THREE.Object3D | null = this.group; o; o = o.parent) if (!o.visible) return;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const sight = sightFrom(this.field, this.eye, this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!sight) return;
    const { mouth, from, to } = sight;
    // across a wide cavern there is rock in sight that nobody has come near: until it is built one looks through it into nothing
    for (const id of sight.pieces) {
      if (this.queue.size) break; // one a frame, nearest first: a wide view must not cost a stutter
      if (!this.slots.has(id) && !this.queue.has(id) && !this.parked.has(id)) this.queue.set(id, id.split(",").map(Number) as unknown as Piece);
    }
    this.room.min.set(...from).subScalar(1);
    this.room.max.set(...to).addScalar(1);
    if (mouth) {
      const [x0, y0, x1, y1] = mouth, w = x1 - x0, h = y1 - y0;
      this.crop.set(2 / w, 0, 0, -(x0 + x1) / w, 0, 2 / h, 0, -(y0 + y1) / h, 0, 0, 1, 0, 0, 0, 0, 1).multiply(this.clip);
      this.mouth.setFromProjectionMatrix(this.crop, camera.coordinateSystem, camera.reversedDepth);
    }
    // a shadow map drawn now may be kept for later, so nothing that casts may be missing from it
    const casting = renderer.shadowMap.enabled && (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate);
    const look = (o: THREE.Object3D) => {
      if (!o.visible) return;
      const m = o as THREE.Mesh;
      if ((m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) && !(casting && o.castShadow) && !this.inSight(m, sight)) {
        this.unseen.push({ o, mask: o.layers.mask });
        o.layers.mask = 0;
      }
      for (const c of o.children) look(c);
    };
    look(this.scene!.of);
  }
  private inSight(m: THREE.Mesh, { mouth, pieces }: Sight) {
    if (m.parent === this.group && m.name.startsWith("dug-") && pieces.has(m.name.slice(4))) return true;
    const mat = m.material as THREE.Material;
    // marks that are drawn over everything are meant to be seen through rock
    if (Array.isArray(mat) || !mat.depthTest) return true;
    if (mat === this.opts.lawnMaterial && m.parent !== this.group) return !!mouth;
    // things that look alike and are drawn as one (together.ts) stand anywhere: each is looked for by itself
    const joined = (m as unknown as { members?: readonly { mesh: THREE.Mesh }[] }).members;
    if (joined) return joined.some((q) => this.near(q.mesh, !!mouth));
    // the sky, a whole wood, a field of grass: drawn wherever the camera is, but all of it is up there
    if (!m.frustumCulled) return !!mouth || !/^(sky|foliage)$/.test(tagOf(m).cat ?? "");
    return this.near(m, !!mouth);
  }
  private near(m: THREE.Mesh, mouth: boolean) {
    const box = this.boxOf(m);
    return box.intersectsBox(this.room) && m.parent !== this.group || (mouth && this.mouth.intersectsBox(box));
  }
  /** Bounds in the world. A crowd of copies is measured again only when copies have been moved or their number has changed. */
  private boxOf(m: THREE.Mesh) {
    const g = m.geometry, copies = m as unknown as THREE.InstancedMesh, posed = m as unknown as THREE.SkinnedMesh;
    if (posed.isSkinnedMesh) {
      if (!posed.boundingSphere) posed.computeBoundingSphere();
      return posed.boundingSphere!.getBoundingBox(this.box).applyMatrix4(m.matrixWorld);
    }
    const batch = m as unknown as THREE.BatchedMesh;
    if (batch.isBatchedMesh) {
      if (!batch.boundingBox) batch.computeBoundingBox();
      return this.box.copy(batch.boundingBox!).applyMatrix4(m.matrixWorld).expandByScalar(0.5);
    }
    if (!g.boundingBox) g.computeBoundingBox();
    if (!copies.isInstancedMesh) return this.box.copy(g.boundingBox!).applyMatrix4(m.matrixWorld).expandByScalar(0.5);
    let b = this.bounds.get(m);
    if (!b || b.of !== g || b.version !== copies.instanceMatrix.version || b.count !== copies.count) {
      const box = new THREE.Box3(), at = new THREE.Matrix4(), one = new THREE.Box3();
      for (let n = 0; n < copies.count; n++) { copies.getMatrixAt(n, at); box.union(one.copy(g.boundingBox!).applyMatrix4(at)); }
      this.bounds.set(m, b = { of: g, version: copies.instanceMatrix.version, count: copies.count, box });
    }
    return this.box.copy(b.box).applyMatrix4(m.matrixWorld).expandByScalar(0.5);
  }

  private setLumps(x: number, y: number, z: number) {
    this.lumpsStale = false;
    const all: (Built["ore"][number] & { size?: number })[] = [...this.slots.values()].flatMap((s) => s.built?.ore ?? []);
    // the largest piece in the middle, the rest strewn round it
    for (const { ore, at: [i, , l] } of this.signs) for (let n = 0; n < STREWN; n++) {
      const h = (k: number) => hash3(i, n * 9 + k, l, 321), a = n * 2.4 + h(0), out = n ? 0.3 + n * 0.17 * (0.7 + 0.6 * h(1)) : 0, u = i + 0.5 + Math.cos(a) * out, v = l + 0.5 + Math.sin(a) * out, size = (n ? 1.15 - n * 0.11 : 1.7) * (0.85 + 0.3 * h(2));
      all.push({ x: u, y: this.field.height(u, v) - 0.02 * size, z: v, nx: h(3) - 0.5, ny: 1.1, nz: h(4) - 0.5, matter: ore, lit: [0.8, 0], key: h(5), size });
    }
    if (!all.length) { if (this.lumps) this.lumps.count = 0; return; }
    this.lumps ??= this.pieces("dug-ore", this.opts.maxLumps);
    all.sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2));
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), spin = new THREE.Quaternion();
    const count = Math.min(all.length, this.opts.maxLumps), lit = this.lumps.geometry.getAttribute("lit");
    for (let k = 0; k < count; k++) {
      const e = all[k];
      n.set(e.nx, e.ny, e.nz).normalize();
      o.position.set(e.x, e.y, e.z);
      o.quaternion.setFromUnitVectors(up, n).multiply(spin.setFromAxisAngle(up, e.key * Math.PI * 2));
      o.scale.setScalar(e.size ?? 0.85 + e.key * 0.4);
      o.updateMatrix();
      this.lumps.setMatrixAt(k, o.matrix);
      this.lumps.setColorAt(k, raw(e.matter, 0.4, e.key));
      lit.setXY(k, ...e.lit);
    }
    this.lumps.count = count;
    this.lumps.instanceMatrix.needsUpdate = lit.needsUpdate = true;
    if (this.lumps.instanceColor) this.lumps.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.reset();
    this.showAll();
    if (this.scene?.of.onBeforeRender === this.scene?.mine && this.scene) { this.scene.of.onBeforeRender = this.scene.before; this.scene.of.onAfterRender = this.scene.after; }
    this.scene = null;
    for (const m of [this.lumps, this.looseMesh]) { m?.geometry.dispose(); m?.dispose(); }
    this.opts.lump.dispose();
    this.lumpMaterial.dispose();
    this.rockMaterial.dispose();
  }
}
