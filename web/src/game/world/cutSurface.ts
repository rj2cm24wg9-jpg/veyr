import { type Block, BLOCK_WIDTH, type Excavation, type Vec } from "./excavation.ts";
import { OUTCROPS, type Rock, rockAt } from "./geology.ts";

/**
 * The opened ground of the Old Cut as raw vertex data, appended to the overworld's one terrain mesh: walls that go from
 * soil to rock as they deepen, and lumps of ore standing out of any face whose rock holds some. No mesh, material or
 * draw call of its own, on any tier.
 */
export type Surface = { position: number[]; normal: number[]; color: number[]; splat: number[]; uv: number[]; index: number[] };

const GRID = 2;
const LUMPS = 5;
type Rgb = [number, number, number];
/** sRGB hex to the linear floats vertex colours are stored in. */
const rgb = (hex: number): Rgb => [16, 8, 0].map((s) => {
  const c = ((hex >> s) & 255) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const SOIL = rgb(0x745a3e), STONE = rgb(0x8a8074), DEEP = rgb(0x6d6877);
const STAIN: Record<Exclude<Rock, "stone">, { tint: Rgb; amount: number; lumps: Rgb[] }> = {
  copper: { tint: rgb(0x4f8f76), amount: 0.5, lumps: [rgb(0xd07a3c), rgb(0x62c79f), rgb(0xe08e4c)] },
  tin: { tint: rgb(0x9aa3ab), amount: 0.45, lumps: [rgb(0xe4e9ee), rgb(0xb4bcc6)] },
  coal: { tint: rgb(0x1d1b22), amount: 0.8, lumps: [rgb(0x2b2933), rgb(0x16151b), rgb(0x454250)] },
};

/** A repeatable 0..1 from a place: the same ground looks the same on every load and rebuild. */
function hash(a: number, b: number, c: number, seed: number) {
  let h = Math.imul(Math.round(a * 100), 374761393) ^ Math.imul(Math.round(b * 100), 668265263) ^ Math.imul(Math.round(c * 100), 2147483647) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const along = (p: Vec, d: Vec, t: number): Vec => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];

/** `first` is the index the first new vertex will have in the mesh this is appended to. */
export function cutSurface(field: Excavation, first: number): Surface {
  const out: Surface = { position: [], normal: [], color: [], splat: [], uv: [], index: [] };
  const vertex = (p: Vec, n: Vec, c: Rgb, soil: number) => {
    out.position.push(...p);
    out.normal.push(...n);
    out.color.push(...c);
    out.splat.push(-1, soil, 1 - soil);
    out.uv.push(p[0] / 6, p[2] / 6);
    return first + out.position.length / 3 - 1;
  };

  /** One faceted lump: a lopsided five-sided cap, its foot sunk in the face. */
  const lump = (at: Vec, n: Vec, t: Vec, b: Vec, r: number, rise: number, c: Rgb, seed: number) => {
    const ring = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + seed;
      const w = r * (0.75 + hash(at[0], at[1], at[2], seed * 7 + i) * 0.5);
      return along(along(along(at, t, Math.cos(a) * w), b, Math.sin(a) * w), n, -0.05);
    });
    const tip = along(along(at, n, rise), t, (hash(at[0], at[1], at[2], seed + 50) - 0.5) * r * 0.8);
    for (let i = 0; i < 5; i++) {
      const p = ring[i], q = ring[(i + 1) % 5];
      const fn = unit(cross(sub(q, p), sub(tip, p)));
      const shade = 0.8 + hash(at[0], at[1], at[2], seed * 3 + i) * 0.45;
      const tone: Rgb = [c[0] * shade, c[1] * shade, c[2] * shade];
      out.index.push(vertex(p, fn, tone, 0.1), vertex(q, fn, tone, 0.1), vertex(tip, fn, tone, 0.1));
    }
  };

  field.faces(({ host, corners }) => {
    const rock = rockAt(host);
    const stain = rock === "stone" ? null : STAIN[rock];
    const depths = corners.map(([x, y, z]) => field.height(x, z) - y);
    const grid: Vec[] = [];
    const deep: number[] = [];
    for (let v = 0; v <= GRID; v++) for (let u = 0; u <= GRID; u++) {
      const s = u / GRID, t = v / GRID;
      const at = (f: (i: number) => number) => (f(0) * (1 - s) + f(1) * s) * (1 - t) + (f(2) * (1 - s) + f(3) * s) * t;
      const x = at((i) => corners[i][0]), z = at((i) => corners[i][2]), d = at((i) => depths[i]);
      // the rim stays exactly on the untouched terrain; below it, a point moves the same way in every face that shares it
      const k = d > 1e-6 ? 1 : 0;
      grid.push([x + (hash(x, d, z, 1) - 0.5) * 0.22 * k, field.height(x, z) - d + (hash(x, d, z, 2) - 0.5) * 0.12 * k, z + (hash(x, d, z, 3) - 0.5) * 0.22 * k]);
      deep.push(d);
    }
    const side = GRID + 1;
    const normals: Vec[] = grid.map(() => [0, 0, 0]);
    const tris: [number, number, number][] = [];
    for (let v = 0; v < GRID; v++) for (let u = 0; u < GRID; u++) {
      const a = v * side + u, b = a + 1, c = a + side, d = c + 1;
      tris.push([a, b, c], [c, b, d]);
    }
    for (const [a, b, c] of tris) {
      const n = cross(sub(grid[b], grid[a]), sub(grid[c], grid[a]));
      for (const i of [a, b, c]) normals[i] = along(normals[i], n, 1);
    }
    const ids = grid.map((p, i) => {
      const d = deep[i];
      const soil = Math.max(0, 1 - d / 0.8);
      let c = mix(mix(STONE, DEEP, Math.min(1, d / 3)), SOIL, soil);
      if (stain) c = mix(c, stain.tint, stain.amount);
      const tone = (0.86 - Math.min(0.24, d * 0.08)) * (0.86 + hash(p[0], d, p[2], 4) * 0.28);
      return vertex(p, unit(normals[i]), [c[0] * tone, c[1] * tone, c[2] * tone], 0.15 + soil * 0.6);
    });
    for (const t of tris) out.index.push(ids[t[0]], ids[t[1]], ids[t[2]]);
    if (!stain) return;
    const n = unit(normals[4]), t = unit(sub(corners[1], corners[0])), b = cross(n, t);
    for (let i = 0; i < LUMPS; i++) {
      const s = 0.14 + hash(host[0], host[1], host[2], i + 10 + n[0] * 3 + n[2]) * 0.72, w = 0.16 + ((i + hash(host[0], host[1], host[2], i + 30)) / LUMPS) * 0.68;
      const at: Vec = [0, 1, 2].map((a) => (corners[0][a] * (1 - s) + corners[1][a] * s) * (1 - w) + (corners[2][a] * (1 - s) + corners[3][a] * s) * w) as Vec;
      const r = 0.1 + hash(at[0], at[1], at[2], i) * 0.13;
      lump(at, n, t, b, r, r * 0.85, stain.lumps[i % stain.lumps.length], i);
    }
  });

  for (const { block, rock } of OUTCROPS) {
    if (rock === "stone" || field.removed(block)) continue;
    const { lumps } = STAIN[rock];
    const [i, j]: Block = block;
    for (let k = 0; k < 9; k++) {
      const x = (i + 0.12 + hash(i, j, k, 5) * 0.76) * BLOCK_WIDTH, z = (j + 0.12 + hash(i, j, k, 6) * 0.76) * BLOCK_WIDTH;
      const ore = k % 3 !== 0;
      const r = ore ? 0.16 + hash(i, j, k, 7) * 0.16 : 0.34 + hash(i, j, k, 7) * 0.22;
      lump([x, field.height(x, z), z], [0, 1, 0], [0, 0, 1], [1, 0, 0], r, r * (ore ? 1.1 : 0.8), ore ? lumps[k % lumps.length] : STONE, k);
    }
  }
  return out;
}
