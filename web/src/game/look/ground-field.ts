import * as THREE from "three";

/**
 * What the photographed ground needs to know about one zone beyond its mesh: which scans it is made of, and two small maps
 * read with a ragged offset, so that no path, bank or wood edge follows the 2 to 3 m grid of the mesh. Built from the arrays
 * the terrain already has; nothing here moves a vertex.
 */

/** The layers of the texture arrays, in file order: tools/asset-pipeline/specs/ground-layers.json. */
export const LAYER = { grass: 0, litter: 1, dirt: 2, mud: 3, cobble: 4, rock: 5, ash: 6, moss: 7, cracked: 8 } as const;
type Layer = (typeof LAYER)[keyof typeof LAYER];

/**
 * Each class of ground is one or two scans mixed in drifts, and `damp` is how wet its hollows are in dry weather. With `crag`
 * only a real crag is bare rock: the paint also calls every slope over 29 degrees rock, and every pale yard.
 */
export type GroundSet = { turf: [Layer, Layer]; soil: [Layer, Layer]; track: Layer; rock: Layer; stone: Layer; damp: number; crag?: number };
export const GROUND_SETS = {
  /** meadow and wood: litter and bare earth under the trees, stones trodden into the way */
  over: { turf: [LAYER.grass, LAYER.moss], soil: [LAYER.litter, LAYER.dirt], track: LAYER.dirt, rock: LAYER.rock, stone: LAYER.cobble, damp: 0.12, crag: 1 },
  hunt: { turf: [LAYER.moss, LAYER.grass], soil: [LAYER.litter, LAYER.litter], track: LAYER.mud, rock: LAYER.rock, stone: LAYER.cobble, damp: 0.2, crag: 1 },
  kingdom: { turf: [LAYER.grass, LAYER.grass], soil: [LAYER.dirt, LAYER.dirt], track: LAYER.dirt, rock: LAYER.rock, stone: LAYER.cobble, damp: 0.08 },
  mire: { turf: [LAYER.moss, LAYER.mud], soil: [LAYER.mud, LAYER.moss], track: LAYER.mud, rock: LAYER.rock, stone: LAYER.cobble, damp: 0.6 },
  waste: { turf: [LAYER.ash, LAYER.ash], soil: [LAYER.ash, LAYER.cracked], track: LAYER.dirt, rock: LAYER.cracked, stone: LAYER.cobble, damp: 0 },
  cave: { turf: [LAYER.moss, LAYER.moss], soil: [LAYER.dirt, LAYER.dirt], track: LAYER.dirt, rock: LAYER.rock, stone: LAYER.cobble, damp: 0.15 },
} satisfies Record<string, GroundSet>;

/** A way across the zone: its centre line in local metres, and half its width. */
export type Track = { line: readonly (readonly [number, number])[]; half: number };
export type GroundField = {
  set: GroundSet;
  /** world x of local 0, the local corner of the grid, its step and its size */
  ox: number; minX: number; minZ: number; step: number; nx: number; nz: number;
  /** per vertex: linear colour, splat weights, and how much water or paving is there (0..1) */
  color: Float32Array; splat: Float32Array; water: Float32Array; paved?: Float32Array;
  tracks?: Track[];
  /** cart ruts and a grassy crown along the tracks, 0..1 */
  ruts?: number;
};

const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * Three layers of sRGB colour with a weight in alpha: turf, soil, rock. A vertex on the border of road and meadow is painted
 * half of each; here it gives each class the colour its own neighbours have, so the border can be cut sharp without a brown
 * fringe on the grass. The third alpha is water under 0.5 and paving over it (rock is what turf and soil leave).
 */
export function groundControl(f: Pick<GroundField, "nx" | "nz" | "color" | "splat" | "water" | "paved">): Uint8Array {
  const { nx, nz, color, splat } = f, n = nx * nz, out = new Uint8Array(n * 12);
  for (let c = 0; c < 3; c++) {
    let sum = new Float32Array(n * 3), got = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const w = splat[i * 3 + c] ** 3;
      got[i] = w;
      for (let k = 0; k < 3; k++) sum[i * 3 + k] = color[i * 3 + k] * w;
    }
    for (let pass = 0; pass < 3; pass++) {
      const s2 = sum.slice(), g2 = got.slice();
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const at = j * nx + i;
        if (got[at] > 0.6) continue;
        for (const by of [i > 0 ? at - 1 : -1, i < nx - 1 ? at + 1 : -1, j > 0 ? at - nx : -1, j < nz - 1 ? at + nx : -1]) {
          if (by < 0) continue;
          g2[at] += got[by] * 0.25;
          for (let k = 0; k < 3; k++) s2[at * 3 + k] += sum[by * 3 + k] * 0.25;
        }
      }
      sum = s2; got = g2;
    }
    for (let i = 0; i < n; i++) {
      const to = (c * n + i) * 4, w = got[i];
      for (let k = 0; k < 3; k++) out[to + k] = byte(srgb(w > 1e-4 ? sum[i * 3 + k] / w : color[i * 3 + k]));
      const paved = f.paved?.[i] ?? 0;
      out[to + 3] = byte(c < 2 ? splat[i * 3 + c] : paved > 0 ? 0.5 + paved * 0.5 : 0.5 - f.water[i] * 0.5);
    }
  }
  return out;
}

/** metres a byte of the track map spans, and metres between its texels */
export const TRACK_REACH = 6, TRACK_STEP = 0.5;
/** Metres past the edge of the nearest track (negative on it), stored as (distance + half of TRACK_REACH) / TRACK_REACH. */
export function trackMap(tracks: Track[], minX: number, minZ: number, w: number, d: number): Uint8Array {
  const f = new Float32Array(w * d).fill(TRACK_REACH / 2);
  for (const { line, half } of tracks) for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s], [bx, bz] = line[s + 1], dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz || 1, r = half + TRACK_REACH / 2;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - minX) / TRACK_STEP)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + r - minX) / TRACK_STEP));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - minZ) / TRACK_STEP)), j1 = Math.min(d - 1, Math.ceil((Math.max(az, bz) + r - minZ) / TRACK_STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = minX + i * TRACK_STEP - ax, z = minZ + j * TRACK_STEP - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / len));
      f[j * w + i] = Math.min(f[j * w + i], Math.hypot(x - dx * t, z - dz * t) - half);
    }
  }
  return Uint8Array.from(f, (v) => byte(v / TRACK_REACH + 0.5));
}

export type FieldMaps = { control: THREE.DataArrayTexture; track: THREE.DataTexture | null; place: THREE.Vector4; trackPlace: THREE.Vector4 };
/** The two maps on the GPU's terms; `place` turns a world x, z into their uv (offset in xy, scale in zw). */
export function fieldMaps(f: GroundField): FieldMaps {
  const control = new THREE.DataArrayTexture(groundControl(f), f.nx, f.nz, 3);
  control.colorSpace = THREE.SRGBColorSpace;
  control.magFilter = control.minFilter = THREE.LinearFilter;
  control.needsUpdate = true;
  const at = (step: number, w: number, d: number) => new THREE.Vector4(f.ox + f.minX - step / 2, f.minZ - step / 2, 1 / (w * step), 1 / (d * step));
  let track: THREE.DataTexture | null = null, trackPlace = new THREE.Vector4();
  if (f.tracks?.length) {
    const w = Math.ceil(((f.nx - 1) * f.step) / TRACK_STEP) + 1, d = Math.ceil(((f.nz - 1) * f.step) / TRACK_STEP) + 1;
    track = new THREE.DataTexture(trackMap(f.tracks, f.minX, f.minZ, w, d), w, d, THREE.RedFormat);
    track.magFilter = track.minFilter = THREE.LinearFilter;
    track.needsUpdate = true;
    trackPlace = at(TRACK_STEP, w, d);
  }
  return { control, track, place: at(f.step, f.nx, f.nz), trackPlace };
}
