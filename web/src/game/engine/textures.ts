import { paintLeaves, type LeafKind } from "../look/leaves.ts";
import * as THREE from "three";
import { lowTier } from "./lowTier.ts";
import { rng, type Rand } from "./noise.ts";

/**
 * Every texture is painted on a canvas at load. No downloads, no licences, and each one
 * stays inside the art bible's palette: bone stone, soot timber, moss, copper, wool, and
 * one nursery red that belongs to Cookie.
 */

type Paint = (g: CanvasRenderingContext2D, w: number, h: number, r: Rand) => void;

const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, w: number, h: number, paint: Paint, opts: { repeat?: boolean; color?: boolean; mips?: boolean } = {}) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  paint(g, w, h, rng(key.length * 7919 + key.charCodeAt(0) * 31));
  const t = new THREE.CanvasTexture(c);
  if (opts.color !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (opts.mips === false) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  cache.set(key, t);
  return t;
}

/** How a painted texture becomes relief. `depth` is the strength; `darkProud` for paint where the dark parts stand out (beams). */
export type ReliefOptions = { depth: number; darkProud?: boolean; wear?: number };

/** RGBA pixels (canvas order) to a relief map in texture order: tangent-space normal in RGB, a roughness multiplier in A. */
export function reliefPixels(src: ArrayLike<number>, w: number, h: number, o: ReliefOptions) {
  const n = w * h;
  const raw = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const l = (src[i * 4] * 0.2126 + src[i * 4 + 1] * 0.7152 + src[i * 4 + 2] * 0.0722) / 255;
    raw[i] = o.darkProud ? 1 - l : l;
    mean += raw[i];
  }
  mean /= n;
  // soften single-pixel speckle, which is paint rather than shape
  const hgt = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const u = ((y + h - 1) % h) * w, c = y * w, d = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const l = (x + w - 1) % w, r = (x + 1) % w;
      hgt[c + x] = raw[c + x] * 0.36 + (raw[c + l] + raw[c + r] + raw[u + x] + raw[d + x]) * 0.16;
    }
  }
  const out = new Uint8Array(n * 4);
  const wear = o.wear ?? 0.5;
  for (let y = 0; y < h; y++) {
    const u = ((y + h - 1) % h) * w, c = y * w, d = ((y + 1) % h) * w;
    const row = (h - 1 - y) * w; // a canvas starts at the top, a texture at the bottom
    for (let x = 0; x < w; x++) {
      const nx = (hgt[c + ((x + w - 1) % w)] - hgt[c + ((x + 1) % w)]) * o.depth;
      const ny = (hgt[d + x] - hgt[u + x]) * o.depth;
      const len = Math.hypot(nx, ny, 1);
      const i = (row + x) * 4;
      out[i] = (nx / len * 0.5 + 0.5) * 255;
      out[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      out[i + 2] = (0.5 / len + 0.5) * 255;
      // raised parts are rubbed smooth, joints and hollows stay rough
      out[i + 3] = Math.min(1, Math.max(0.55, 0.9 - (hgt[c + x] - mean) * wear)) * 255;
    }
  }
  return out;
}

const reliefCache = new Map<THREE.Texture, THREE.DataTexture | null>();
/** The relief map for one of this file's painted textures; null where the canvas cannot be read. */
export function reliefTex(map: THREE.Texture, o: ReliefOptions): THREE.DataTexture | null {
  const hit = reliefCache.get(map);
  if (hit !== undefined) return hit;
  const c = map.image as HTMLCanvasElement;
  const src = c.getContext("2d")?.getImageData(0, 0, c.width, c.height)?.data;
  let t: THREE.DataTexture | null = null;
  if (src) {
    t = new THREE.DataTexture(reliefPixels(src, c.width, c.height, o), c.width, c.height);
    t.wrapS = map.wrapS;
    t.wrapT = map.wrapT;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = map.anisotropy;
    t.userData.owner = "shared";
    t.needsUpdate = true;
  }
  reliefCache.set(map, t);
  return t;
}

const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function speckle(g: CanvasRenderingContext2D, w: number, h: number, r: Rand, n: number, lo: number, hi: number, size: number, alpha = 1) {
  for (let i = 0; i < n; i++) {
    const v = lo + (hi - lo) * r();
    g.fillStyle = rgb(v, v, v, alpha);
    const s = size * (0.5 + r());
    g.fillRect(r() * w, r() * h, s, s * (0.6 + r() * 0.8));
  }
}

/** Near-white grain multiplied over terrain vertex colour. */
export const detailTex = () =>
  make("detail", 512, 512, (g, w, h, r) => {
    g.fillStyle = rgb(228, 228, 226);
    g.fillRect(0, 0, w, h);
    // broad soft washes, like a brush dragged through wet paint
    for (let i = 0; i < 70; i++) {
      const v = r() < 0.5 ? 150 : 255;
      g.fillStyle = rgb(v, v, v - 8, 0.05);
      g.beginPath();
      g.ellipse(r() * w, r() * h, 30 + r() * 90, 12 + r() * 40, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    speckle(g, w, h, r, 9000, 196, 250, 1.6, 0.4);
    // scattered grit and small stones, each with a lit edge
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * h, s = 1.5 + r() * 3.5;
      g.fillStyle = rgb(150, 146, 138, 0.5);
      g.beginPath();
      g.ellipse(x, y, s, s * 0.7, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rgb(250, 248, 240, 0.45);
      g.beginPath();
      g.ellipse(x - s * 0.25, y - s * 0.3, s * 0.5, s * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 700; i++) {
      g.strokeStyle = rgb(170 + r() * 50, 180 + r() * 50, 150 + r() * 40, 0.3);
      g.lineWidth = 1;
      const x = r() * w;
      const y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 6);
      g.stroke();
    }
  });

/** Lime plaster with dark timber framing; one tile is 4 m wide and 3 m tall. */
export const plasterTex = () =>
  make("plaster", 512, 384, (g, w, h, r) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#ddd1bd");
    grad.addColorStop(0.75, "#d3c5ad");
    grad.addColorStop(1, "#a79a82");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 1600, 150, 235, 3, 0.25);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = rgb(120, 110, 90, 0.06);
      g.beginPath();
      g.ellipse(r() * w, r() * h, 20 + r() * 50, 10 + r() * 30, 0, 0, Math.PI * 2);
      g.fill();
    }
    const beam = (x0: number, y0: number, x1: number, y1: number, wd: number) => {
      g.strokeStyle = "#3c342c";
      g.lineWidth = wd;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.strokeStyle = "rgba(255,240,220,0.08)";
      g.lineWidth = 2;
      g.stroke();
    };
    beam(0, 6, w, 6, 14);
    beam(0, h * 0.52, w, h * 0.52, 12);
    beam(0, h - 8, w, h - 8, 16);
    for (const x of [6, w / 3, (2 * w) / 3]) beam(x, 0, x, h, 13);
    beam(6, h * 0.52, w / 3, h - 8, 10);
    beam((2 * w) / 3, h * 0.52, w / 3 + 20, h - 8, 10);
    beam(w / 3, 6, (2 * w) / 3, h * 0.52, 9);
  });

/** Bone-stone blocks with mortar. */
export const stoneTex = (tint: "bone" | "grey" | "dark" = "bone") =>
  make("stone_" + tint, 512, 512, (g, w, h, r) => {
    const base = tint === "bone" ? [200, 190, 172] : tint === "grey" ? [150, 148, 140] : [92, 86, 80];
    g.fillStyle = rgb(base[0] * 0.55, base[1] * 0.55, base[2] * 0.55);
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -30 : 0;
      while (x < w) {
        const bw = 50 + r() * 70;
        const v = 0.82 + r() * 0.3;
        g.fillStyle = rgb(base[0] * v, base[1] * v, base[2] * v * 0.98);
        const inset = 3;
        g.beginPath();
        g.roundRect(x + inset, row * rh + inset, bw - inset * 2, rh - inset * 2, 6);
        g.fill();
        g.fillStyle = rgb(255, 250, 240, 0.08);
        g.fillRect(x + inset, row * rh + inset, bw - inset * 2, 5);
        g.fillStyle = rgb(0, 0, 0, 0.12);
        g.fillRect(x + inset, row * rh + rh - inset - 6, bw - inset * 2, 6);
        x += bw;
      }
    }
    speckle(g, w, h, r, 3000, 60, 230, 2, 0.18);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = rgb(80, 100, 60, 0.18);
      g.beginPath();
      g.ellipse(r() * w, h - r() * 90, 30 + r() * 60, 8 + r() * 18, 0, 0, Math.PI * 2);
      g.fill();
    }
  });

export const thatchTex = () =>
  make("thatch", 256, 256, (g, w, h, r) => {
    g.fillStyle = "#7a6440";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = r() * w;
      const y = r() * h;
      const v = 0.7 + r() * 0.5;
      g.strokeStyle = rgb(170 * v, 140 * v, 88 * v, 0.8);
      g.lineWidth = 1 + r();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 4, y + 10 + r() * 16);
      g.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = "rgba(40,30,20,0.25)";
      g.fillRect(0, y + 28, w, 4);
    }
  });

export const shingleTex = () =>
  make("shingle", 256, 256, (g, w, h, r) => {
    g.fillStyle = "#2c2620";
    g.fillRect(0, 0, w, h);
    const rowH = 24;
    for (let row = 0; row * rowH < h; row++) {
      let x = row % 2 ? -14 : 0;
      while (x < w) {
        const sw = 22 + r() * 14;
        const v = 0.75 + r() * 0.45;
        g.fillStyle = rgb(74 * v, 64 * v, 54 * v);
        g.fillRect(x + 1, row * rowH, sw - 2, rowH - 2);
        g.fillStyle = "rgba(0,0,0,0.35)";
        g.fillRect(x + 1, row * rowH + rowH - 5, sw - 2, 3);
        if (r() < 0.25) {
          g.fillStyle = rgb(80, 96, 58, 0.5);
          g.fillRect(x + 2, row * rowH + 2, sw * 0.6, rowH * 0.5);
        }
        x += sw;
      }
    }
  });

export const planksTex = (tone: "dark" | "warm" = "warm") =>
  make("planks_" + tone, 256, 256, (g, w, h, r) => {
    const base = tone === "dark" ? [70, 58, 46] : [118, 92, 64];
    g.fillStyle = rgb(base[0] * 0.6, base[1] * 0.6, base[2] * 0.6);
    g.fillRect(0, 0, w, h);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const v = 0.8 + r() * 0.35;
      g.fillStyle = rgb(base[0] * v, base[1] * v, base[2] * v);
      g.fillRect(i * (w / n) + 2, 0, w / n - 4, h);
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = rgb(base[0] * 0.55, base[1] * 0.55, base[2] * 0.55, 0.5);
        g.lineWidth = 1;
        const x = i * (w / n) + 4 + r() * (w / n - 8);
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + 3, h * 0.3, x - 3, h * 0.6, x + 2, h);
        g.stroke();
      }
      g.fillStyle = "#2a2420";
      g.beginPath();
      g.arc(i * (w / n) + w / n / 2, 14, 2.5, 0, Math.PI * 2);
      g.arc(i * (w / n) + w / n / 2, h - 14, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  });

export const barkTex = (pale = false) =>
  make(pale ? "bark_pale" : "bark", 128, 256, (g, w, h, r) => {
    const base = pale ? [196, 188, 172] : [112, 96, 78];
    g.fillStyle = rgb(base[0], base[1], base[2]);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const v = 0.55 + r() * 0.7;
      g.strokeStyle = rgb(base[0] * v, base[1] * v, base[2] * v, 0.8);
      g.lineWidth = 1 + r() * 3;
      const x = r() * w;
      g.beginPath();
      g.moveTo(x, r() * h);
      g.lineTo(x + (r() - 0.5) * 6, r() * h);
      g.stroke();
    }
    if (pale)
      for (let i = 0; i < 40; i++) {
        g.fillStyle = "rgba(40,36,30,0.7)";
        g.fillRect(r() * w, r() * h, 6 + r() * 14, 2 + r() * 2);
      }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = rgb(86, 104, 60, 0.35);
      g.beginPath();
      g.ellipse(r() * w, h * 0.7 + r() * h * 0.3, 8 + r() * 16, 6 + r() * 20, 0, 0, Math.PI * 2);
      g.fill();
    }
  });

/** A cluster of leaves on transparent ground, for alpha-tested foliage cards. */
export const leafTex = (kind: "oak" | "beech" | "pine" | "bush" = "oak") =>
  make("leaf_" + kind, 256, 256, (g, _w, _h, r) => paintLeaves(g, r, kind), { repeat: false });

/** Below this alpha a leaf texel is cut away; the same number as `alphaTest` on the foliage material. */
export const FOLIAGE_CUTOFF = 0.45;

const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4));
/** Linear 0..1 to an sRGB byte; indexed by the square root so the dark end keeps its steps. */
const SRGB = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = (i / 4096) ** 2;
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
});
const toByte = (v: number) => SRGB[Math.round(Math.sqrt(Math.min(1, v)) * 4096)];

/** Passes of a small blur per mip level: the near levels stay crisp, the far ones become soft clumps several pixels wide. */
const FAR_BLUR = [0, 1, 4, 6, 4];
/** How far each level's leaf colour moves to that of the level two smaller, so a far crown is masses of tone and not single leaves. */
const FAR_CALM = [0, 0.15, 0.55, 0.8, 0.8];
/** Above Low the picture is antialiased and the sprays are painted open, so the gaps between their twigs are kept as far as they go. */
const FINE_BLUR = [0], FINE_CALM = [0, 0, 0.12, 0.3, 0.5];

/**
 * The mip chain for cut-out leaves, built by hand because the GPU's own chain turns distant crowns to grain:
 * it averages in the black behind the leaves, thins them out until single pixels survive, and leaves
 * pixel-sized holes that nothing smooths on Low (no antialiasing there).
 * Each level here averages leaf colour only, softens with distance, and keeps the share of texels that pass
 * the alpha test equal to the full-size painting, separately for each of the `tiles` x `tiles` leaf kinds.
 * Input is canvas RGBA (top row first); output is texture order (bottom row first). No shader or draw cost.
 */
export function foliageMips(src: ArrayLike<number>, size: number, tiles: number, cutoff = FOLIAGE_CUTOFF, blurs = FAR_BLUR, calms = FAR_CALM) {
  // premultiplied linear colour, so empty texels carry no weight
  const pyramid: { n: number; px: Float32Array }[] = [];
  const base = new Float32Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4;
      const a = src[i + 3] / 255;
      for (let c = 0; c < 3; c++) base[o + c] = toLinear[src[i + c]] * a;
      base[o + 3] = a;
    }
  }
  pyramid.push({ n: size, px: base });
  while (pyramid[pyramid.length - 1].n > 1) {
    const { n: m, px: from } = pyramid[pyramid.length - 1];
    const n = m / 2, px = new Float32Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
      const i = (y * 2 * m + x * 2) * 4 + c;
      px[(y * n + x) * 4 + c] = (from[i] + from[i + 4] + from[i + m * 4] + from[i + m * 4 + 4]) / 4;
    }
    pyramid.push({ n, px });
  }
  // colour behind the leaves: from the next smaller level, so the edge of a leaf fades into leaf and never into black
  const colour: Float32Array[] = [];
  for (let l = pyramid.length - 1; l >= 0; l--) {
    const { n, px } = pyramid[l], up = n > tiles ? colour[l + 1] : undefined, out = new Float32Array(n * n * 3);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, a = px[i * 4 + 3], p = ((y >> 1) * (n >> 1) + (x >> 1)) * 3;
      for (let c = 0; c < 3; c++) out[i * 3 + c] = up ? px[i * 4 + c] + (1 - a) * up[p + c] : px[i * 4 + c] / (a || 1);
    }
    colour[l] = out;
  }
  const calm = (level: number, x: number, y: number, c: number) => {
    const { n } = pyramid[level], own = colour[level][(y * n + x) * 3 + c], amount = calms[Math.min(level, calms.length - 1)];
    if (!amount) return own;
    const far = Math.min(level + 2, pyramid.length - 1 - Math.log2(tiles)); // never past one texel per tile
    if (far <= level) return own;
    // bilinear, held inside the tile
    const f = pyramid[far].n, step = n / f, per = f / tiles, tx = Math.floor((x * tiles) / n) * per, ty = Math.floor((y * tiles) / n) * per;
    const u = Math.min(tx + per - 1, Math.max(tx, (x + 0.5) / step - 0.5)), v = Math.min(ty + per - 1, Math.max(ty, (y + 0.5) / step - 0.5));
    const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(tx + per - 1, x0 + 1), y1 = Math.min(ty + per - 1, y0 + 1);
    const at = (px: number, py: number) => colour[far][(py * f + px) * 3 + c];
    const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * (u - x0), low = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * (u - x0);
    return own + (top + (low - top) * (v - y0) - own) * amount;
  };
  const want: number[] = [];
  return pyramid.map(({ n, px }, level) => {
    const data = new Uint8Array(n * n * 4);
    const t = Math.max(1, Math.floor(n / tiles)), across = Math.floor(n / t);
    for (let tile = 0; tile < across * across; tile++) {
      const x0 = (tile % across) * t, y0 = Math.floor(tile / across) * t;
      let alpha = new Float32Array(t * t);
      for (let i = 0; i < t * t; i++) alpha[i] = px[((y0 + Math.floor(i / t)) * n + x0 + (i % t)) * 4 + 3];
      for (let k = blurs[Math.min(level, blurs.length - 1)]; k > 0; k--) alpha = blur(alpha, t);
      if (level === 0) want[tile] = alpha.reduce((s, a) => s + (a > cutoff ? 1 : 0), 0) / (t * t);
      else if (across === tiles) {
        // put the cut at the level that keeps `want`, with the full 0..1 range either side of it so rounding to a byte loses nothing
        const sorted = Float32Array.from(alpha).sort(), last = t * t - 1;
        const cut = sorted[Math.min(last, Math.round((1 - want[tile]) * t * t))], span = sorted[last] - sorted[0];
        if (span > 0) for (let i = 0; i <= last; i++) alpha[i] = cutoff + 0.004 + (alpha[i] - cut) / span;
      }
      for (let i = 0; i < t * t; i++) {
        const o = (y0 + Math.floor(i / t)) * n + x0 + (i % t);
        for (let c = 0; c < 3; c++) data[o * 4 + c] = toByte(calm(level, x0 + (i % t), y0 + Math.floor(i / t), c));
        data[o * 4 + 3] = Math.max(0, Math.min(255, Math.round(alpha[i] * 255)));
      }
    }
    return { data, width: n, height: n };
  });
}

/** One 1-2-1 pass each way, held inside the tile so one leaf kind never bleeds into the next. */
function blur(a: Float32Array, t: number) {
  const mid = new Float32Array(t * t), out = new Float32Array(t * t);
  const lo = (i: number) => Math.max(0, i - 1), hi = (i: number) => Math.min(t - 1, i + 1);
  for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) mid[y * t + x] = (a[y * t + lo(x)] + 2 * a[y * t + x] + a[y * t + hi(x)]) / 4;
  for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) out[y * t + x] = (mid[lo(y) * t + x] + 2 * mid[y * t + x] + mid[hi(y) * t + x]) / 4;
  return out;
}

/** All foliage in one texture: oak, beech, pine, bush quadrants, plus a solid patch that trunks sample. */
const foliagePaint = (size = lowTier() ? 512 : 1024) =>
  make("foliage", size, size, (g, w, h, r) => {
    g.clearRect(0, 0, w, h);
    const half = w / 2, patch = (w * 12) / 512;
    const quads: [LeafKind, number, number][] = [["oak", 0, half], ["beech", half, half], ["pine", 0, 0], ["bush", half, 0]];
    for (const [k, x, y] of quads) {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, half, half);
      g.clip();
      g.scale(half / 256, half / 256);
      paintLeaves(g, r, k, !lowTier());
      g.restore();
    }
    g.fillStyle = "rgb(214,206,194)";
    g.fillRect(0, h - patch, patch, patch);
  }, { repeat: false });

let foliageMap: THREE.Texture | undefined;
/** The painted foliage with its own mip chain (see foliageMips). */
export const foliageTex = (): THREE.Texture => (foliageMap ??= foliageFrom(foliagePaint()));

/** `painted` with hand-built mips, or `painted` itself where its pixels cannot be read or cannot be trusted. */
export function foliageFrom(painted: THREE.Texture): THREE.Texture {
  const c = painted.image as HTMLCanvasElement;
  const src = c.getContext("2d")?.getImageData(0, 0, c.width, c.height)?.data;
  // a browser guarding against fingerprinting hands back made-up pixels: trust the read only if the trunk patch and an empty corner are right
  const px = (x: number, y: number, channel: number) => src![(y * c.width + x) * 4 + channel];
  const near = (v: number, want: number) => Math.abs(v - want) < 12;
  if (!src || ![214, 206, 194, 255].every((v, i) => near(px(6, c.height - 6, i), v)) || !near(px(c.width - 1, 0, 3), 0)) return painted;
  const mips = lowTier() ? foliageMips(src, c.width, 2) : foliageMips(src, c.width, 2, FOLIAGE_CUTOFF, FINE_BLUR, FINE_CALM);
  const t = new THREE.DataTexture(mips[0].data, c.width, c.height);
  t.mipmaps = mips;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = painted.anisotropy;
  t.needsUpdate = true;
  return t;
}

export const fernTex = () =>
  make("fern", 128, 256, (g, w, h, r) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2;
    g.strokeStyle = "#4b5a32";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, h);
    g.quadraticCurveTo(cx + 6, h / 2, cx - 4, 6);
    g.stroke();
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const y = h - t * (h - 10);
      const x = cx + Math.sin(t * 2) * 4;
      const len = (1 - t) * 44 + 8;
      const v = 0.8 + r() * 0.4;
      g.fillStyle = rgb(84 * v, 108 * v, 52 * v);
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + side * len * 0.6, y - 10, x + side * len, y - 4 - t * 6);
        g.quadraticCurveTo(x + side * len * 0.5, y + 2, x, y + 4);
        g.fill();
      }
    }
  }, { repeat: false });

/** Ripe wheat, under 3 mm a pixel: ears of paired grains with whiskers, nodding on thin stalks among dry blades. */
export const wheatTex = () =>
  make("wheat", 512, 512, (g, w, h, r) => {
    g.clearRect(0, 0, w, h);
    // too faint to be drawn close by (the material's alphaTest); far off, where a stalk is thinner than a pixel, it keeps the field standing
    g.fillStyle = "rgba(174,152,102,0.2)";
    g.fillRect(0, 120, w, h - 120);
    g.lineCap = "round";
    for (let i = 0; i < 46; i++) {
      const v = 0.62 + (i / 46) * 0.36 + r() * 0.12, x = 16 + r() * (w - 32), lean = (r() - 0.5) * 44, top = 78 + r() * 84;
      g.strokeStyle = rgb(176 * v, 156 * v, 106 * v);
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x, (top + h) / 2, x + lean, top);
      g.stroke();
      if (r() < 0.7) {
        const y = h * (0.45 + r() * 0.45), out = (r() < 0.5 ? -1 : 1) * (34 + r() * 40), up = 30 + r() * 50;
        g.fillStyle = rgb(160 * v, 146 * v, 100 * v);
        g.beginPath();
        g.moveTo(x - 2, y);
        g.quadraticCurveTo(x + out * 0.4, y - up, x + out, y - up * 0.35);
        g.quadraticCurveTo(x + out * 0.45, y - up + 9, x + 2, y + 9);
        g.fill();
      }
      // the ear: grains in pairs up a stem that nods over
      let a = Math.atan2(top - (top + h) / 2, lean), px = x + lean, py = top;
      const nod = (lean < 0 ? -1 : 1) * (0.02 + r() * 0.11);
      for (let k = 0; k < 9; k++, a += nod) {
        const fat = k < 1 || k > 7 ? 0.75 : 1;
        for (const side of [-1, 1]) {
          const gx = px - Math.sin(a) * 2.9 * side, gy = py + Math.cos(a) * 2.9 * side, t = v * (side * nod > 0 ? 0.84 : 1.06);
          g.strokeStyle = rgb(204 * v, 180 * v, 126 * v);
          g.lineWidth = 1.1;
          g.beginPath();
          g.moveTo(gx, gy);
          g.lineTo(gx + Math.cos(a + side * 0.34) * 23, gy + Math.sin(a + side * 0.34) * 23);
          g.stroke();
          g.fillStyle = rgb(214 * t, 182 * t, 118 * t);
          g.beginPath();
          g.ellipse(gx, gy, 5.2 * fat, 2.9 * fat, a + side * 0.42, 0, Math.PI * 2);
          g.fill();
        }
        px += Math.cos(a) * 5.4;
        py += Math.sin(a) * 5.4;
      }
    }
  }, { repeat: false });

export const wallpaperTex = () =>
  make("wallpaper", 256, 256, (g, w, h, r) => {
    g.fillStyle = "#cdbca2";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = "rgba(142,47,47,0.55)";
      g.fillRect(x + 4, 0, 14, h);
      g.fillStyle = "rgba(184,115,51,0.45)";
      g.fillRect(x + 22, 0, 4, h);
    }
    for (let i = 0; i < 10; i++) {
      const x = 38 + (i % 4) * 64;
      const y = 30 + Math.floor(i / 4) * 90 + (i % 2) * 40;
      g.fillStyle = "rgba(60,52,44,0.35)";
      g.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
        const b = a + Math.PI / 5;
        g.lineTo(x + Math.cos(b) * 4, y + Math.sin(b) * 4);
      }
      g.fill();
    }
    speckle(g, w, h, r, 900, 80, 200, 3, 0.2);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(40,30,20,0)");
    grad.addColorStop(1, "rgba(40,30,20,0.35)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = "rgba(30,24,18,0.25)";
      g.fillRect(r() * w, r() * h, 2 + r() * 3, 30 + r() * 80);
    }
  });

/** Painted nursery planking for the castle outside: cream and red, faded. */
export const nurseryPaintTex = () =>
  make("nurserypaint", 256, 256, (g, w, h, r) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "#cbbba0" : "#8a3a33";
      g.fillRect(i * 32, 0, 32, h);
    }
    speckle(g, w, h, r, 2000, 60, 240, 3, 0.25);
    for (let i = 0; i < 50; i++) {
      g.fillStyle = "rgba(220,205,180,0.55)";
      g.fillRect(r() * w, r() * h, 4 + r() * 18, 2 + r() * 5);
    }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(i * 32, 0, 2, h);
    }
  });

export const flagstoneTex = () =>
  make("flagstone", 512, 512, (g, w, h, r) => {
    g.fillStyle = "#4a443d";
    g.fillRect(0, 0, w, h);
    const cells = 5;
    const s = w / cells;
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < cells; j++) {
        const v = 0.75 + r() * 0.35;
        g.fillStyle = rgb(150 * v, 140 * v, 124 * v);
        g.beginPath();
        g.roundRect(i * s + 4 + r() * 4, j * s + 4 + r() * 4, s - 10 - r() * 6, s - 10 - r() * 6, 8);
        g.fill();
      }
    speckle(g, w, h, r, 4000, 50, 200, 2, 0.2);
  });

export const blockTex = (letter: string, color: string) =>
  make("block_" + letter + color, 128, 128, (g, w, h, r) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#e4d7c3";
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = "#e4d7c3";
    g.font = "bold 76px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(letter, w / 2, h / 2 + 4);
    speckle(g, w, h, r, 500, 40, 230, 3, 0.25);
  });

export const waterNormalTex = () =>
  make("waternormal", 256, 256, (g, w, h, r) => {
    const img = g.createImageData(w, h);
    const hgt = new Float32Array(w * h);
    for (let k = 0; k < 40; k++) {
      const fx = 1 + Math.floor(r() * 6);
      const fy = 1 + Math.floor(r() * 6);
      const ph = r() * Math.PI * 2;
      const amp = 1 / (fx + fy);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) hgt[y * w + x] += Math.sin(((x * fx + y * fy) / w) * Math.PI * 2 + ph) * amp;
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const l = hgt[y * w + ((x - 1 + w) % w)];
        const rr = hgt[y * w + ((x + 1) % w)];
        const u = hgt[((y - 1 + h) % h) * w + x];
        const d = hgt[((y + 1) % h) * w + x];
        let nx = (l - rr) * 2;
        let ny = (u - d) * 2;
        const len = Math.hypot(nx, ny, 1);
        nx /= len;
        ny /= len;
        const i = (y * w + x) * 4;
        img.data[i] = (nx * 0.5 + 0.5) * 255;
        img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
        img.data[i + 2] = (1 / len) * 255;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, { color: false });

export const glowTex = () =>
  make("glow", 64, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, { repeat: false });

/** Vertical fade for honey light shafts. */
export const shaftTex = () =>
  make("shaft", 64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.2, "rgba(255,255,255,0.8)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const side = g.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, "rgba(0,0,0,1)");
    side.addColorStop(0.3, "rgba(0,0,0,0)");
    side.addColorStop(0.7, "rgba(0,0,0,0)");
    side.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = side;
    g.fillRect(0, 0, w, h);
  }, { repeat: false });

export const bannerTex = () =>
  make("banner", 128, 256, (g, w, h) => {
    g.fillStyle = "#2f3a4a";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#d7a441";
    g.beginPath();
    g.arc(w / 2, h * 0.4, 30, Math.PI, 0);
    g.fill();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      g.fillRect(w / 2 + Math.cos(a) * 36 - 2, h * 0.4 + Math.sin(a) * 36 - 6, 4, 12);
    }
    g.fillRect(w / 2 - 34, h * 0.4 + 6, 68, 4);
    g.fillStyle = "#1c1916";
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(w / 2, h - 40);
    g.lineTo(w, h);
    g.fill();
  }, { repeat: false });

/** FIGURES-01: the Standard Bearer's sheet (play/standard.ts): a dead kingdom's red with its crown split, gone to rags; on the right a strip of wood over one of iron. */
export const deadStandardTex = () =>
  make("dead_standard", 256, 256, (g, w, h, r) => {
    const c = w * 0.875, brush = (n: number, colours: string[], thick: number, long: number) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = colours[(r() * colours.length) | 0];
        g.globalAlpha = 0.1 + r() * 0.25;
        g.fillRect(r() * c, r() * h, 1 + r() * thick, long * (0.3 + r()));
      }
      g.globalAlpha = 1;
    };
    const ground = g.createLinearGradient(0, 0, 0, h);
    for (const [k, col] of [[0, "#6e2322"], [0.55, "#56191c"], [1, "#33161a"]] as const) ground.addColorStop(k, col);
    g.fillStyle = ground;
    g.fillRect(0, 0, c, h);
    brush(260, ["#8a3329", "#3d1216", "#7a2a24", "#2a1216"], 4, 44);
    // a tarnished hem down both sides
    g.fillStyle = "#8f7440";
    for (const x of [7, c - 13]) g.fillRect(x, 0, 6, h);
    g.fillStyle = "#5c4826";
    for (let y = 0; y < h; y += 9) for (const x of [7, c - 13]) g.fillRect(x, y, 6, 2);
    // the crown, split from its middle point to the band, one half slipped
    for (const s of [-1, 1]) {
      g.save();
      g.translate(c / 2 + s * 4, h * 0.4 + (s > 0 ? 9 : 0));
      g.rotate(s * 0.09);
      g.beginPath();
      for (const [x, y] of [[0, 26], [s * 50, 26], [s * 58, -26], [s * 36, -2], [s * 24, -36], [s * 11, -4], [0, -20]]) g.lineTo(x, y);
      g.closePath();
      g.lineWidth = 5;
      g.strokeStyle = "#241012";
      g.stroke();
      g.fillStyle = "#a98a4a";
      g.fill();
      g.fillStyle = "#6f5628";
      g.fillRect(s > 0 ? 0 : -50, 13, 50, 7);
      g.fillStyle = "#c9ab66";
      g.fillRect(s > 0 ? 2 : -48, 22, 46, 2);
      g.restore();
    }
    brush(90, ["#2a1216", "#54201f", "#7c5a3a"], 2, 30);
    // moth, blade and weather: a torn foot, holes, slits up from the hem
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= c; x += 7) g.lineTo(x, h - 8 - r() * 46 * (0.5 + 0.5 * Math.sin(x * 0.11 + 1)));
    g.lineTo(c, h);
    g.fill();
    for (let i = 0; i < 5; i++) {
      const x = 20 + r() * (c - 40);
      g.beginPath();
      g.moveTo(x - 4 - r() * 5, h);
      g.lineTo(x + (r() - 0.5) * 8, h - 50 - r() * 60);
      g.lineTo(x + 4 + r() * 5, h);
      g.fill();
    }
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(16 + r() * (c - 32), h * (0.55 + r() * 0.35), 2 + r() * 5, 3 + r() * 9, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
    for (const [y, a, b] of [[0, "#4a3521", "#2f2115"], [h / 2, "#55534f", "#383633"]] as const) {
      g.fillStyle = a;
      g.fillRect(c, y, w - c, h / 2);
      g.fillStyle = b;
      for (let i = 0; i < 26; i++) g.fillRect(c + r() * (w - c), y + r() * h * 0.4, 1 + r() * 2, 6 + r() * 26);
    }
  }, { repeat: false });

export const signTex = (mark: "anvil" | "bench" | "hive" | "bed" | "east" | "north" | "trade") =>
  make("sign_" + mark, 128, 64, (g, w, h, r) => {
    g.fillStyle = "#6e5436";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = "rgba(40,30,20,0.4)";
      g.beginPath();
      const y = r() * h;
      g.moveTo(0, y);
      g.lineTo(w, y + (r() - 0.5) * 6);
      g.stroke();
    }
    g.fillStyle = "#2a2018";
    g.strokeStyle = "#2a2018";
    g.lineWidth = 5;
    g.lineCap = "round";
    const cx = w / 2;
    const cy = h / 2;
    g.beginPath();
    if (mark === "anvil") {
      g.moveTo(cx - 26, cy - 8); g.lineTo(cx + 26, cy - 8); g.lineTo(cx + 14, cy + 2); g.lineTo(cx + 8, cy + 14);
      g.lineTo(cx - 8, cy + 14); g.lineTo(cx - 12, cy + 2); g.closePath(); g.fill();
    } else if (mark === "bench") {
      g.moveTo(cx - 28, cy - 4); g.lineTo(cx + 28, cy - 4); g.moveTo(cx - 20, cy - 4); g.lineTo(cx - 24, cy + 16);
      g.moveTo(cx + 20, cy - 4); g.lineTo(cx + 24, cy + 16); g.moveTo(cx - 6, cy - 14); g.lineTo(cx + 10, cy - 14); g.stroke();
    } else if (mark === "hive") {
      for (let i = 0; i < 4; i++) { g.moveTo(cx - 18 + i * 3, cy + 14 - i * 8); g.lineTo(cx + 18 - i * 3, cy + 14 - i * 8); }
      g.stroke();
    } else if (mark === "bed") {
      g.moveTo(cx - 26, cy + 10); g.lineTo(cx + 26, cy + 10); g.moveTo(cx - 26, cy - 10); g.lineTo(cx - 26, cy + 16);
      g.moveTo(cx - 16, cy); g.lineTo(cx + 22, cy); g.stroke();
    } else if (mark === "trade") {
      g.arc(cx - 12, cy, 10, 0, Math.PI * 2); g.moveTo(cx + 22, cy); g.arc(cx + 12, cy, 10, 0, Math.PI * 2); g.stroke();
    } else {
      const dx = mark === "east" ? 1 : 0;
      const dy = mark === "north" ? -1 : 0;
      g.moveTo(cx - dx * 24, cy - dy * 18); g.lineTo(cx + dx * 24, cy + dy * 18);
      g.moveTo(cx + dx * 24 + dy * 0, cy + dy * 18); g.lineTo(cx + dx * 12 - dy * 10, cy + dy * 6 - dx * 10);
      g.moveTo(cx + dx * 24, cy + dy * 18); g.lineTo(cx + dx * 12 + dy * 10, cy + dy * 6 + dx * 10);
      g.stroke();
    }
  }, { repeat: false });

/** Soft round sprite used by the particle shader. */
export const dotTex = () =>
  make("dot", 32, 32, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.6)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, { repeat: false, color: false });
