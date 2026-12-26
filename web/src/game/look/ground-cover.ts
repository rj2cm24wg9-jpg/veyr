import type * as THREE from "three";
import { clamp, fbm, noise2, smoothstep } from "../engine/noise.ts";
import { VILLAGE } from "../world/layout.ts";
import { BUILD, piecePoint, type Piece } from "../systems/homestead.ts";

/**
 * Where grass and small plants may grow, how tall and of what sort: a window of half-metre squares that travels with the
 * camera, worked out a tile at a time from the painted ground, the colliders, the floors that lie on the ground, what the
 * player has built and what has been dug. No three.js objects are made here: engine code turns the bytes into a texture.
 */

/** Metres to a square, squares to a tile's side, metres to a tile's side. */
export const SQUARE = 0.5;
export const TILE = 16;
export const TILE_METRES = SQUARE * TILE;

/** A terrain mesh read back as the regular grid it was built on (engine/terrain.ts), whatever the zone and step. */
export type Lawn = { x0: number; z0: number; step: number; nx: number; nz: number; pos: Float32Array; nor: Float32Array; col: Float32Array; splat: Float32Array };

export function readLawn(geo: THREE.BufferGeometry): Lawn | null {
  const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), c = geo.getAttribute("color"), s = geo.getAttribute("splat");
  if (!p || !n || !c || !s || s.itemSize !== 3) return null;
  const pos = p.array as Float32Array, step = pos[3] - pos[0];
  let nx = 1;
  while (nx < p.count && pos[nx * 3 + 2] === pos[2]) nx++;
  // digging appends its own faces after the grid, so rows are counted only while they keep to it
  let nz = 1;
  while ((nz + 1) * nx <= p.count && Math.abs(pos[nz * nx * 3 + 2] - pos[2] - nz * step) < 1e-3 && Math.abs(pos[nz * nx * 3] - pos[0]) < 1e-3) nz++;
  if (!(step > 0) || nx < 2 || nz < 2) return null;
  return { x0: pos[0], z0: pos[2], step, nx, nz, pos, nor: n.array as Float32Array, col: c.array as Float32Array, splat: s.array as Float32Array };
}

/** What the ground is at one point, blended over the very triangle that is drawn there. */
export type Ground = { y: number; up: number; turf: number; r: number; g: number; b: number };
export function groundOf(l: Lawn, x: number, z: number, out: Ground): Ground {
  const fx = clamp((x - l.x0) / l.step, 0, l.nx - 1.0001), fz = clamp((z - l.z0) / l.step, 0, l.nz - 1.0001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const low = u + v <= 1, k = j * l.nx + i, a = low ? k : k + l.nx + 1, b = k + 1, d = k + l.nx;
  const wa = low ? 1 - u - v : u + v - 1, wb = low ? u : 1 - v, wd = low ? v : 1 - u;
  const mix = (arr: Float32Array, m: number) => arr[a * 3 + m] * wa + arr[b * 3 + m] * wb + arr[d * 3 + m] * wd;
  out.y = mix(l.pos, 1);
  out.up = mix(l.nor, 1);
  out.turf = mix(l.splat, 0);
  out.r = mix(l.col, 0);
  out.g = mix(l.col, 1);
  out.b = mix(l.col, 2);
  return out;
}

/** What grows on one square. All 0..1 but `tall`, which is in metres. */
export type Growth = {
  /** share of the square's blades that stand */
  cover: number;
  tall: number;
  /** broad leaves (clover, dock, plantain) among the blades */
  broad: number;
  /** flowers and seed heads */
  wild: number;
};
type Blocks = { hit: (x: number, z: number, pad?: number) => boolean };
/** What the land's builder knows that its mesh does not say. All of it optional. */
export type Lore = {
  path?: (x: number, z: number) => number;
  water?: (x: number, z: number) => number;
  /** places a builder keeps clear: paving, market pitches */
  bare?: (x: number, z: number) => boolean;
  /** a dug 2 m square, by its column and row */
  dug?: (i: number, j: number) => boolean;
  pieces?: () => readonly Piece[];
  /** things to gather or find, which the grass must not hide */
  keepLow?: readonly { x: number; z: number }[];
};
export type Land = { id: string; lawn: Lawn; blocks: Blocks; lore: Lore; floors: Floors | null };

/** Floors, flags, steps and slabs that lie on the ground, read from the finished meshes at 25 cm so that nothing grows up through them. */
export type Floors = { x0: number; z0: number; nx: number; nz: number; on: Uint8Array };
const FINE = 0.25;
export function emptyFloors(l: Lawn): Floors {
  const nx = Math.ceil(((l.nx - 1) * l.step) / FINE), nz = Math.ceil(((l.nz - 1) * l.step) / FINE);
  return { x0: l.x0, z0: l.z0, nx, nz, on: new Uint8Array(nx * nz) };
}
const under: Ground = { y: 0, up: 1, turf: 0, r: 0, g: 0, b: 0 };
/** Marks one triangle if it faces up and lies within a step of the ground. */
export function layFloor(f: Floors, l: Lawn, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.hypot(nx, ny, nz);
  if (ny < area * 0.8 || area < 0.004) return;
  const steps = Math.ceil(Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz), Math.hypot(cx - bx, cz - bz)) / (FINE * 0.8));
  if (steps > 200) return;
  if (ay - groundOf(l, ax, az, under).y > 6) return; // a roof
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
    const s = i / steps, t = j / steps, x = ax + ux * s + vx * t, z = az + uz * s + vz * t;
    const h = ay + uy * s + vy * t - groundOf(l, x, z, under).y;
    if (h < 0.015 || h > 0.6) continue;
    const c = Math.floor((x - f.x0) / FINE), r = Math.floor((z - f.z0) / FINE);
    if (c >= 0 && r >= 0 && c < f.nx && r < f.nz) f.on[r * f.nx + c] = 1;
  }
}
/** How much of the half-metre square whose corner is (x, z) is floor, 0..1. */
function floored(f: Floors, x: number, z: number) {
  const c = Math.round((x - f.x0) / FINE), r = Math.round((z - f.z0) / FINE);
  if (c < 0 || r < 0 || c + 1 >= f.nx || r + 1 >= f.nz) return 0;
  const k = r * f.nx + c;
  return (f.on[k] + f.on[k + 1] + f.on[k + f.nx] + f.on[k + f.nx + 1]) / 4;
}

/** True where a piece the player has set down lies on the ground: its whole square for a floor, its foot for a thing that stands. */
export function builtOn(pieces: readonly Piece[], x: number, z: number) {
  for (const p of pieces) {
    const kind = BUILD[p.kind]?.footprint;
    if (!kind || kind === "edge") continue; // a wall is thinner than a tuft, and its collider keeps blades out of it
    const at = piecePoint(p), half = kind === "prop" ? 0.6 : 1; // nor does anything grow under a roof
    if (Math.abs(x - at.x) < half + 0.01 && Math.abs(z - at.z) < half + 0.01) return true;
  }
  return false;
}

type Sow = (x: number, z: number, g: Ground, lore: Lore, out: Growth) => void;
/** Fine and broad noise every land shares, so that no edge is a ruled line and no meadow one height. */
const ragged = (x: number, z: number) => noise2(x * 1.7 + 31, z * 1.7 - 12) * 0.6 + noise2(x * 0.55 - 7, z * 0.55 + 23) * 0.4 - 0.5;
const drifts = (x: number, z: number) => fbm(x * 0.06 + 3, z * 0.06 - 8, 2);

const sowHearthfen: Sow = (x, z, g, lore, out) => {
  const rag = ragged(x, z), drift = drifts(x, z), way = lore.path?.(x, z) ?? 0, wet = lore.water?.(x, z) ?? 0;
  const village = 1 - smoothstep(VILLAGE.r - 6, VILLAGE.r + 4, Math.hypot(x - VILLAGE.x, z - VILLAGE.z));
  const turf = smoothstep(0.1, 0.6, g.turf + rag * 0.35);
  // leaf litter under the trees: thin drifts of shade grass, thicker where the light gets in
  const shade = (1 - village) * smoothstep(0.42, 0.62, drift + rag * 0.3) * 0.6;
  out.cover = Math.max(turf * (0.82 + 0.18 * smoothstep(-0.3, 0.2, rag)), shade) * (1 - smoothstep(0.02, 0.4, way + rag * 0.3)) * (1 - smoothstep(0.14, 0.4, wet + rag * 0.12));
  const meadow = smoothstep(0.45, 0.68, drift) * (1 - village) * turf;
  const bank = smoothstep(0.004, 0.09, wet);
  out.tall = Math.min(0.5, 0.17 + 0.1 * rag + 0.26 * meadow - 0.06 * village - 0.09 * smoothstep(0, 0.2, way)) + 0.42 * bank; // past 0.56 m reeds stand in it
  out.broad = smoothstep(0.55, 0.75, noise2(x * 0.21 + 60, z * 0.21 - 40)) * (0.35 + 0.35 * (1 - turf) + 0.2 * village);
  out.wild = clamp(meadow * 0.9 + turf * 0.3 * smoothstep(0.55, 0.7, noise2(x * 0.09, z * 0.09 + 77)), 0, 1) * (1 - 0.5 * village);
};
const sowKingdom: Sow = (x, z, g, _lore, out) => {
  const rag = ragged(x, z), drift = drifts(x, z), turf = smoothstep(0.12, 0.6, g.turf + rag * 0.35);
  const meadow = smoothstep(0.4, 0.65, drift) * turf;
  out.cover = turf * (0.8 + 0.2 * smoothstep(-0.3, 0.2, rag));
  out.tall = Math.min(0.5, 0.15 + 0.1 * rag + 0.28 * meadow);
  out.broad = smoothstep(0.58, 0.78, noise2(x * 0.21 + 60, z * 0.21 - 40)) * 0.5;
  out.wild = clamp(meadow * 1.1, 0, 1);
};
const sowHunt: Sow = (x, z, g, _lore, out) => {
  const rag = ragged(x, z), drift = drifts(x, z), turf = smoothstep(0.12, 0.6, g.turf + rag * 0.4);
  out.cover = Math.max(turf * 0.95, smoothstep(0.45, 0.65, drift + rag * 0.3) * 0.45 * smoothstep(-0.02, 0.03, g.turf));
  out.tall = Math.min(0.5, 0.2 + 0.12 * rag + 0.22 * smoothstep(0.45, 0.7, drift) * turf);
  out.broad = smoothstep(0.5, 0.75, noise2(x * 0.21 + 60, z * 0.21 - 40)) * 0.6;
  out.wild = 0.35 * turf * smoothstep(0.5, 0.7, drift);
};
/** The lands with grass to speak of. The rest keep the few tufts their builders placed. */
export const SOWN: Partial<Record<string, Sow>> = { over: sowHearthfen, kingdom: sowKingdom, hunt: sowHunt };

const soil: Ground = { y: 0, up: 1, turf: 0, r: 0, g: 0, b: 0 };
/** What grows on the half-metre square whose corner is (x, z). `pieces` is the list for this tile only. */
export function growthAt(land: Land, sow: Sow, x: number, z: number, pieces: readonly Piece[], out: Growth): Growth {
  out.cover = out.tall = out.broad = out.wild = 0;
  const cx = x + SQUARE / 2, cz = z + SQUARE / 2, { lore, lawn, blocks } = land;
  if (cx < lawn.x0 || cz < lawn.z0 || cx > lawn.x0 + (lawn.nx - 1) * lawn.step || cz > lawn.z0 + (lawn.nz - 1) * lawn.step) return out;
  if (lore.dug?.(Math.floor(cx / 2), Math.floor(cz / 2)) || lore.bare?.(cx, cz) || builtOn(pieces, cx, cz)) return out;
  const floor = land.floors ? floored(land.floors, x, z) : 0;
  if (floor > 0.6 || blocks.hit(cx, cz, -0.12)) return out;
  groundOf(lawn, cx, cz, soil);
  const flat = smoothstep(0.7, 0.84, soil.up);
  if (flat <= 0) return out;
  sow(cx, cz, soil, lore, out);
  // feet and scythes never reach the foot of a wall, a post or a rock: it is where the ground is greenest
  const way = lore.path?.(cx, cz) ?? 0, near = blocks.hit(cx, cz, 0.45) || floor > 0 ? 1 : 0;
  if (near && way < 0.3 && (lore.water?.(cx, cz) ?? 0) < 0.3) {
    const some = smoothstep(-0.35, 0.05, ragged(cx, cz));
    out.cover = Math.max(out.cover, 0.8 * some);
    out.tall = Math.max(out.tall, 0.2 + 0.16 * some);
    out.broad = Math.max(out.broad, 0.5 * some);
  }
  out.cover = clamp(out.cover * flat * (1 - floor), 0, 1);
  if (out.cover < 0.03) out.cover = 0;
  out.tall = clamp(out.tall, 0.06, 0.95);
  for (const n of lore.keepLow ?? []) if (Math.abs(n.x - cx) < 1.1 && Math.abs(n.z - cz) < 1.1) out.tall = Math.min(out.tall, 0.1);
  return out;
}

/** The travelling window. `bytes` is cover, height, broad leaves and flowers for each square, wrapped at its edges. */
export class CoverWindow {
  readonly size: number;
  readonly bytes: Uint8Array;
  /** the most cover on any square of each 1, 2, 4 and 8 m cell, wrapped the same way: an empty cell is never drawn */
  readonly most: Uint8Array[];
  /** lowest and highest ground on each tile */
  readonly span: Float32Array;
  /** row ranges (first square, count) written since the last `take` */
  private wrote: number[] = [];
  private held: Int32Array;
  private readonly tiles: number;
  private readonly order: [number, number][] = [];
  private land: Land | null = null;
  private settledAt = "";
  constructor(size: number) {
    this.size = size;
    this.bytes = new Uint8Array(size * size * 4);
    this.tiles = size / TILE;
    this.most = [2, 4, 8, 16].map((k) => new Uint8Array((size / k) ** 2));
    this.span = new Float32Array(this.tiles ** 2 * 2);
    this.held = new Int32Array(this.tiles ** 2 * 2).fill(-1e9);
    const half = this.tiles / 2 - 1;
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) this.order.push([i, j]);
    this.order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  }
  /** Start over in another land, or in this one after a change nobody can place. */
  enter(land: Land | null) {
    this.land = land;
    this.held.fill(-1e9);
    this.settledAt = "";
  }
  private slot(tx: number, tz: number) {
    const m = this.tiles - 1;
    return (tz & m) * this.tiles + (tx & m);
  }
  has(tx: number, tz: number) {
    const s = this.slot(tx, tz) * 2;
    return this.held[s] === tx && this.held[s + 1] === tz;
  }
  /** Forget the tiles a change touches, so that they are the next to be worked out. */
  forget(minX: number, minZ: number, maxX: number, maxZ: number) {
    for (let tz = Math.floor((minZ - 1) / TILE_METRES); tz <= Math.floor((maxZ + 1) / TILE_METRES); tz++)
      for (let tx = Math.floor((minX - 1) / TILE_METRES); tx <= Math.floor((maxX + 1) / TILE_METRES); tx++) {
        if (tx * tx + tz * tz > 1e10 || !this.has(tx, tz)) continue;
        this.held[this.slot(tx, tz) * 2] = -1e9;
        this.settledAt = "";
      }
  }
  /** Work out missing tiles, nearest first: every one within `now` metres, then `more` further ones. Returns how many. */
  step(x: number, z: number, now: number, more: number): number {
    if (!this.land) return 0;
    const cx = Math.floor(x / TILE_METRES), cz = Math.floor(z / TILE_METRES), here = cx + "," + cz;
    if (this.settledAt === here) return 0;
    let made = 0;
    for (const [i, j] of this.order) {
      const tx = cx + i, tz = cz + j;
      if (this.has(tx, tz)) continue;
      if (Math.hypot(Math.max(0, Math.abs((tx + 0.5) * TILE_METRES - x) - TILE_METRES / 2), Math.max(0, Math.abs((tz + 0.5) * TILE_METRES - z) - TILE_METRES / 2)) > now && more-- <= 0) return made;
      this.fill(tx, tz);
      made++;
    }
    this.settledAt = here;
    return made;
  }
  private readonly grown: Growth = { cover: 0, tall: 0, broad: 0, wild: 0 };
  private fill(tx: number, tz: number) {
    const { size, bytes, grown } = this, land = this.land!, sow = SOWN[land.id]!, x0 = tx * TILE_METRES, z0 = tz * TILE_METRES, m = size - 1;
    const pieces = (land.lore.pieces?.() ?? []).filter((p) => {
      const at = piecePoint(p);
      return at.x > x0 - 2 && at.x < x0 + TILE_METRES + 2 && at.z > z0 - 2 && at.z < z0 + TILE_METRES + 2;
    });
    let lo = Infinity, hi = -Infinity;
    for (const [k, cells] of this.most.entries()) for (let j = 0; j < TILE; j += 2 << k) for (let i = 0; i < TILE; i += 2 << k) cells[this.cell(k, tx * TILE + i, tz * TILE + j)] = 0;
    for (let j = 0; j < TILE; j++) {
      const row = ((tz * TILE + j) & m) * size;
      for (let i = 0; i < TILE; i++) {
        const sx = tx * TILE + i, at = (row + (sx & m)) * 4;
        growthAt(land, sow, x0 + i * SQUARE, z0 + j * SQUARE, pieces, grown);
        const cover = Math.round(grown.cover * 255);
        bytes[at] = cover;
        bytes[at + 1] = Math.round(grown.tall * 255);
        bytes[at + 2] = Math.round(clamp(grown.broad, 0, 1) * 255);
        bytes[at + 3] = Math.round(clamp(grown.wild, 0, 1) * 255);
        if (cover) for (let k = 0; k < 4; k++) {
          const c = this.cell(k, sx, tz * TILE + j);
          if (cover > this.most[k][c]) this.most[k][c] = cover;
        }
        if (!(i & 3) && !(j & 3)) {
          const y = groundOf(land.lawn, x0 + i * SQUARE, z0 + j * SQUARE, soil).y;
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      }
      this.wrote.push((row + ((tx * TILE) & m)) * 4, TILE * 4);
    }
    const s = this.slot(tx, tz) * 2;
    this.held[s] = tx;
    this.held[s + 1] = tz;
    this.span[s] = lo - 0.5;
    this.span[s + 1] = hi + 1;
  }
  /** Which cell of `most[k]` (1 << k metres) holds the square (sx, sz). */
  cell(k: number, sx: number, sz: number) {
    const m = this.size - 1;
    return ((sz & m) >> (k + 1)) * (this.size >> (k + 1)) + ((sx & m) >> (k + 1));
  }
  /** Hands over what was written since the last call as [start, count] pairs of bytes. */
  take(each: (start: number, count: number) => void) {
    for (let i = 0; i < this.wrote.length; i += 2) each(this.wrote[i], this.wrote[i + 1]);
    this.wrote.length = 0;
  }
}
