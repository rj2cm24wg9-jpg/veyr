import * as THREE from "three";
import { lowTier } from "../engine/lowTier.ts";

/**
 * Pictures the water is made from, worked out in code: nothing to download. Each tiles, is built once on first use and is
 * kept for good. Low never asks for the chop or the pebbles.
 */

const h01 = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Short wind chop: many small waves, none longer than a fifth of the tile. Normal in rg, as in textures.ts. */
export function chopPixels(n = 256, waves = 36): Uint8Array<ArrayBuffer> {
  const hgt = new Float32Array(n * n), sin = Float32Array.from({ length: n }, (_, i) => Math.sin((i / n) * Math.PI * 2));
  for (let w = 0; w < waves; w++) {
    const long = 5 + Math.floor(h01(w) ** 1.6 * 22), turn = (h01(w + 90) - 0.5) * 2.4;
    const fx = Math.round(Math.sin(turn) * long), fy = Math.round(Math.cos(turn) * long), at = Math.floor(h01(w + 200) * n);
    const amp = 1 / (4 + long * 1.1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] += sin[(((x * fx + y * fy + at) % n) + n) % n] * amp;
  }
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nx = hgt[y * n + ((x + n - 1) % n)] - hgt[y * n + ((x + 1) % n)], ny = hgt[((y + n - 1) % n) * n + x] - hgt[((y + 1) % n) * n + x];
    const l = Math.hypot(nx * 1.5, ny * 1.5, 1), i = (y * n + x) * 4;
    px[i] = ((nx * 1.5) / l) * 127.5 + 127.5;
    px[i + 1] = ((ny * 1.5) / l) * 127.5 + 127.5;
    px[i + 2] = 255 / l;
    px[i + 3] = 255;
  }
  return px;
}

/** river stones, in linear light: soot, slate, umber, bone, a few of copper and moss */
const STONES = [[0.045, 0.042, 0.04], [0.085, 0.085, 0.085], [0.13, 0.105, 0.075], [0.17, 0.145, 0.105], [0.27, 0.235, 0.175], [0.13, 0.075, 0.045], [0.075, 0.085, 0.05]] as const;

/** A bed of pebbles seen from above: colour in rgb, and in alpha how high the stone stands (0 in the gaps between). */
export function pebblePixels(n = 512, cells = 26): Uint8Array<ArrayBuffer> {
  const px = new Uint8Array(n * n * 4), size = n / cells;
  const cx = new Float32Array(cells * cells), cy = new Float32Array(cells * cells), big = new Float32Array(cells * cells), kind = new Uint8Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) {
    cx[i] = h01(i * 3 + 1) * 0.8 + 0.1;
    cy[i] = h01(i * 3 + 2) * 0.8 + 0.1;
    big[i] = 0.4 + h01(i * 7 + 5) ** 1.5 * 0.95;
    kind[i] = Math.floor(h01(i * 5 + 3) ** 1.25 * STONES.length);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gx = Math.floor(x / size), gy = Math.floor(y / size);
    let near = 9, next = 9, own = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((gy + j + cells) % cells) * cells + ((gx + i + cells) % cells);
      const d = Math.hypot(x / size - gx - i - cx[k], y / size - gy - j - cy[k]) / big[k];
      if (d < near) { next = near; near = d; own = k; } else if (d < next) next = d;
    }
    const rim = Math.min(1, (next - near) * 2.4), high = rim * rim * (3 - 2 * rim) * Math.sqrt(Math.max(0.15, 1 - near * near * 0.8));
    const s = STONES[kind[own]], tone = (0.35 + 0.75 * high) * (0.75 + h01(own * 11 + 9) * 0.5), i = (y * n + x) * 4;
    for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.sqrt(s[c] * tone) * 255); // square root: kept as sRGB is, near enough
    px[i + 3] = high * 255;
  }
  return px;
}

function tile(px: Uint8Array<ArrayBuffer>, n: number, colour: boolean) {
  const t = new THREE.DataTexture(px, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.userData.owner = "shared";
  t.needsUpdate = true;
  return t;
}
let chop: THREE.DataTexture | undefined, pebbles: THREE.DataTexture | undefined;
export const chopTex = () => (chop ??= tile(chopPixels(), 256, false));
export const pebbleTex = () => (pebbles ??= tile(pebblePixels(), 512, true));

/** How deep still water stands over a stretch of land. `at` is (x, z) of its corner and one over its size, for the shader. */
export type DepthMap = { map: THREE.DataTexture; at: THREE.Vector4 };
/** Something stands in the water here: floating weed gathers round it. Kept in the map's second channel; Low has none. */
export function snagWeed({ map, at }: DepthMap, x: number, z: number, reach: number) {
  const { data, width: n } = map.image as unknown as { data: Uint8Array; width: number };
  if (map.format !== THREE.RGFormat) return;
  const u = (x - at.x) * at.z * n - 0.5, v = (z - at.y) * at.w * n - 0.5, ru = reach * at.z * n, rv = reach * at.w * n;
  for (let j = Math.max(0, Math.ceil(v - rv)); j <= Math.min(n - 1, v + rv); j++) for (let i = Math.max(0, Math.ceil(u - ru)); i <= Math.min(n - 1, u + ru); i++) {
    const k = (j * n + i) * 2 + 1;
    data[k] = Math.min(255, data[k] + 200 * Math.max(0, 1 - Math.hypot((i - u) / ru, (j - v) / rv)));
  }
  map.needsUpdate = true;
}
/** What the map can hold: from 1 m of dry ground above the water to 3 m of water. */
export const DEPTHS = { dry: 1, span: 4 } as const;

export function depthMap(box: { x: number; z: number; w: number; d: number }, level: number, heightAt: (x: number, z: number) => number, n = 256): DepthMap {
  const fine = !lowTier(), per = fine ? 2 : 1, px = new Uint8Array(n * n * per);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const deep = level - heightAt(box.x + ((i + 0.5) / n) * box.w, box.z + ((j + 0.5) / n) * box.d);
    px[(j * n + i) * per] = Math.min(255, Math.max(0, ((deep + DEPTHS.dry) / DEPTHS.span) * 255));
  }
  const map = new THREE.DataTexture(px, n, n, fine ? THREE.RGFormat : THREE.RedFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return { map, at: new THREE.Vector4(box.x, box.z, 1 / box.w, 1 / box.d) };
}
